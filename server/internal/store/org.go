package store

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

//go:embed sql/002_org.sql
var orgSchema string

const DemoAdminPassword = "Aurora-Admin-2026!"
const DemoViewerPassword = "Aurora-Viewer-2026!"

var (
	ErrDenied          = errors.New("当前账号的数据范围不允许此操作")
	ErrInvalid         = errors.New("字段或关联信息无效")
	ErrDepartmentCycle = errors.New("不能将部门移动到自身或下属部门")
	ErrDepartmentUsed  = errors.New("该部门仍有子部门、人员、项目或范围授权，无法删除")
	ErrRoleUsed        = errors.New("该角色已分配给用户，无法删除")
	ErrProtectedRole   = errors.New("系统角色不能修改或删除")
	ErrLastAdmin       = errors.New("至少保留一个已启用且可登录的系统管理员")
	ErrDuplicate       = errors.New("名称或账号已存在")
)

func applyOrg(ctx context.Context, tx pgx.Tx) error {
	if _, err := tx.Exec(ctx, orgSchema); err != nil {
		return err
	}
	for _, seed := range []struct{ username, name, role, password string }{
		{"admin", "演示管理员", "admin", DemoAdminPassword},
		{"viewer", "演示访客", "viewer", DemoViewerPassword},
	} {
		hash, err := bcrypt.GenerateFromPassword([]byte(seed.password), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		if _, err = tx.Exec(ctx, `WITH account AS (
			INSERT INTO users(username,name,department_id,password_hash,job_title)
			SELECT $1,$2,d.id,$3,'演示账号' FROM departments d WHERE d.parent_id IS NULL ORDER BY d.id LIMIT 1
			RETURNING id)
			INSERT INTO user_roles(user_id,role_id)
			SELECT account.id,r.id FROM account CROSS JOIN roles r WHERE r.system_key=$4`,
			seed.username, seed.name, string(hash), seed.role); err != nil {
			return err
		}
	}
	return nil
}

func (d *DB) Credentials(ctx context.Context, username string) (int64, int64, string, error) {
	var id, version int64
	var hash string
	err := d.pool.QueryRow(ctx, "SELECT id,session_version,password_hash FROM users WHERE username=$1 AND enabled AND password_hash IS NOT NULL", username).Scan(&id, &version, &hash)
	return id, version, hash, err
}

func (d *DB) Principal(ctx context.Context, id int64) (Principal, error) {
	p := Principal{Permissions: []string{}}
	err := d.pool.QueryRow(ctx, `SELECT u.id,u.name,u.username,u.session_version,u.avatar,u.notifications,
		EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.system_key='admin'),
		ARRAY(SELECT DISTINCT rp.permission_code FROM user_roles ur JOIN role_permissions rp ON rp.role_id=ur.role_id
			WHERE ur.user_id=u.id ORDER BY rp.permission_code)
		FROM users u WHERE u.id=$1 AND u.enabled AND u.password_hash IS NOT NULL`, id).
		Scan(&p.ID, &p.Name, &p.Username, &p.Version, &p.Avatar, &p.Notifications, &p.SecurityAdmin, &p.Permissions)
	return p, err
}

func collect[T any](ctx context.Context, tx interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}, sql string, scan func(pgx.CollectableRow) (T, error), args ...any) ([]T, error) {
	rows, err := tx.Query(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scan)
}

func (d *DB) Departments(ctx context.Context) ([]Department, error) {
	return collect(ctx, d.pool, `SELECT id,parent_id,name,position FROM departments ORDER BY position,id`, func(row pgx.CollectableRow) (Department, error) {
		var v Department
		err := row.Scan(&v.ID, &v.ParentID, &v.Name, &v.Position)
		return v, err
	})
}

// Serializing changes to the hierarchy and role assignments makes the cycle and last-admin checks atomic.
func (d *DB) orgChange(ctx context.Context, actor Principal, operation string, action func(pgx.Tx) error) error {
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, "SELECT pg_advisory_xact_lock(1529202602)"); err != nil {
		return err
	}
	var allowed bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users u
		JOIN user_roles ur ON ur.user_id=u.id
		JOIN roles r ON r.id=ur.role_id AND r.system_key='admin'
		JOIN role_permissions rp ON rp.role_id=r.id AND rp.permission_code=$3
		WHERE u.id=$1 AND u.session_version=$2 AND u.enabled AND u.password_hash IS NOT NULL)`,
		actor.ID, actor.Version, operation).Scan(&allowed); err != nil {
		return err
	}
	if !allowed {
		return ErrDenied
	}

	if err = action(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (d *DB) SaveDepartment(ctx context.Context, actor Principal, v Department) (Department, error) {
	operation := "update"
	if v.ID == 0 {
		operation = "create"
	}

	err := d.auditedOrgChange(ctx, actor, "departments", operation, &v.ID, func(tx pgx.Tx) error {
		if v.ID == 0 {
			return tx.QueryRow(ctx, `INSERT INTO departments(name,parent_id,position)
				VALUES($1,$2,$3) RETURNING id`, v.Name, v.ParentID, v.Position).Scan(&v.ID)
		}
		if v.ParentID != nil {
			var cycle bool
			if err := tx.QueryRow(ctx, "SELECT $2 IN (SELECT id FROM aurora_department_tree($1))", v.ID, *v.ParentID).Scan(&cycle); err != nil {
				return err
			}
			if cycle {
				return ErrDepartmentCycle
			}
		}
		return tx.QueryRow(ctx, "UPDATE departments SET name=$2,parent_id=$3,position=$4 WHERE id=$1 RETURNING id",
			v.ID, v.Name, v.ParentID, v.Position).Scan(&v.ID)
	})
	return v, err
}

func (d *DB) DeleteDepartment(ctx context.Context, actor Principal, id int64) error {
	return d.auditedOrgChange(ctx, actor, "departments", "delete", &id, func(tx pgx.Tx) error {
		var used bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM departments WHERE parent_id=$1)
			OR EXISTS(SELECT 1 FROM users WHERE department_id=$1)
			OR EXISTS(SELECT 1 FROM projects WHERE department_id=$1)
			OR EXISTS(SELECT 1 FROM role_permission_departments WHERE department_id=$1)`, id).Scan(&used); err != nil {
			return err
		}
		if used {
			return ErrDepartmentUsed
		}
		return tx.QueryRow(ctx, "DELETE FROM departments WHERE id=$1 RETURNING id", id).Scan(&id)
	})
}

func (d *DB) Permissions(ctx context.Context) ([]Permission, error) {
	return collect(ctx, d.pool, "SELECT code,title,category,scoped,admin_only FROM permissions ORDER BY category DESC,code", func(row pgx.CollectableRow) (Permission, error) {
		var p Permission
		err := row.Scan(&p.Code, &p.Title, &p.Category, &p.Scoped, &p.AdminOnly)
		return p, err
	})
}

func (d *DB) Roles(ctx context.Context) ([]Role, error) {
	return collect(ctx, d.pool, `SELECT r.id,r.name,r.note,r.system_key IS NOT NULL,
		COALESCE((SELECT jsonb_agg(jsonb_build_object('code',rp.permission_code,'scope',rp.scope,
			'departmentIds',ARRAY(SELECT rd.department_id FROM role_permission_departments rd
				WHERE rd.role_id=rp.role_id AND rd.permission_code=rp.permission_code ORDER BY rd.department_id))
			ORDER BY rp.permission_code) FROM role_permissions rp WHERE rp.role_id=r.id),'[]'::jsonb)
		FROM roles r ORDER BY r.id`, func(row pgx.CollectableRow) (Role, error) {
		var r Role
		var raw []byte
		if err := row.Scan(&r.ID, &r.Name, &r.Note, &r.Protected, &raw); err != nil {
			return r, err
		}
		err := json.Unmarshal(raw, &r.Grants)
		return r, err
	})
}

func (d *DB) SaveRole(ctx context.Context, actor Principal, r Role) (Role, error) {
	operation := "update"
	if r.ID == 0 {
		operation = "create"
	}

	err := d.auditedOrgChange(ctx, actor, "roles", operation, &r.ID, func(tx pgx.Tx) error {
		if r.ID == 0 {
			if err := tx.QueryRow(ctx, "INSERT INTO roles(name,note) VALUES($1,$2) RETURNING id", r.Name, r.Note).Scan(&r.ID); err != nil {
				return err
			}
		} else {
			var guarded bool
			if err := tx.QueryRow(ctx, "SELECT system_key IS NOT NULL FROM roles WHERE id=$1", r.ID).Scan(&guarded); err != nil {
				return err
			}
			if guarded {
				return ErrProtectedRole
			}
			if _, err := tx.Exec(ctx, "UPDATE roles SET name=$2,note=$3 WHERE id=$1", r.ID, r.Name, r.Note); err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, "DELETE FROM role_permissions WHERE role_id=$1", r.ID); err != nil {
				return err
			}
		}
		if len(r.Grants) > 100 {
			return ErrInvalid
		}
		for _, g := range r.Grants {
			var scoped, adminOnly bool
			if err := tx.QueryRow(ctx, "SELECT scoped,admin_only FROM permissions WHERE code=$1", g.Code).Scan(&scoped, &adminOnly); err != nil {
				if errors.Is(err, pgx.ErrNoRows) {
					return ErrInvalid
				}
				return err
			}
			if adminOnly || !scoped && g.Scope != "all" || len(g.DepartmentIDs) > 100 || (g.Scope == "custom") != (len(g.DepartmentIDs) > 0) {
				return ErrInvalid
			}
			switch g.Scope {
			case "all", "department", "department_tree", "own", "custom":
			default:
				return ErrInvalid
			}
			if _, err := tx.Exec(ctx, "INSERT INTO role_permissions(role_id,permission_code,scope) VALUES($1,$2,$3)", r.ID, g.Code, g.Scope); err != nil {
				return err
			}
			if len(g.DepartmentIDs) > 0 {
				if _, err := tx.Exec(ctx, `INSERT INTO role_permission_departments(role_id,permission_code,department_id)
					SELECT $1,$2,id FROM (SELECT DISTINCT unnest($3::bigint[]) AS id) ids`, r.ID, g.Code, g.DepartmentIDs); err != nil {
					return err
				}
			}
		}
		return nil
	})
	return r, err
}

func (d *DB) DeleteRole(ctx context.Context, actor Principal, id int64) error {
	return d.auditedOrgChange(ctx, actor, "roles", "delete", &id, func(tx pgx.Tx) error {
		var guarded, used bool
		if err := tx.QueryRow(ctx, `SELECT system_key IS NOT NULL,EXISTS(SELECT 1 FROM user_roles WHERE role_id=roles.id)
			FROM roles WHERE id=$1`, id).Scan(&guarded, &used); err != nil {
			return err
		}
		if guarded {
			return ErrProtectedRole
		}
		if used {
			return ErrRoleUsed
		}
		_, err := tx.Exec(ctx, "DELETE FROM roles WHERE id=$1", id)
		return err
	})
}

func (d *DB) Users(ctx context.Context) ([]User, error) {
	return collect(ctx, d.pool, `SELECT u.id,u.username,u.name,u.department_id,u.enabled,u.password_hash IS NOT NULL,
		ARRAY(SELECT role_id FROM user_roles WHERE user_id=u.id ORDER BY role_id)
		FROM users u ORDER BY u.id`, func(row pgx.CollectableRow) (User, error) {
		var u User
		err := row.Scan(&u.ID, &u.Username, &u.Name, &u.DepartmentID, &u.Enabled, &u.HasPassword, &u.RoleIDs)
		return u, err
	})
}

func (d *DB) SaveUser(ctx context.Context, actor Principal, id int64, in UserInput) (User, error) {
	operation := "update"
	if id == 0 {
		operation = "create"
	}

	var hash *string
	if in.Password != "" {
		value, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
		if err != nil {
			return User{}, err
		}
		s := string(value)
		hash = &s
	} else if id == 0 {
		return User{}, ErrInvalid
	}
	u := User{ID: id, Username: in.Username, Name: in.Name, DepartmentID: in.DepartmentID, Enabled: in.Enabled, RoleIDs: in.RoleIDs}
	err := d.auditedOrgChange(ctx, actor, "users", operation, &u.ID, func(tx pgx.Tx) error {
		if id == 0 {
			if err := tx.QueryRow(ctx, `INSERT INTO users(username,name,department_id,enabled,password_hash)
				VALUES($1,$2,$3,$4,$5) RETURNING id,password_hash IS NOT NULL`, u.Username, u.Name, u.DepartmentID, u.Enabled, hash).Scan(&u.ID, &u.HasPassword); err != nil {
				return err
			}
		} else {
			if err := tx.QueryRow(ctx, `UPDATE users SET username=$2,name=$3,department_id=$4,enabled=$5,
				password_hash=coalesce($6,password_hash),
				session_version=session_version+CASE WHEN $6::text IS NOT NULL OR enabled<>$5 THEN 1 ELSE 0 END
				WHERE id=$1 RETURNING password_hash IS NOT NULL`, id, u.Username, u.Name, u.DepartmentID, u.Enabled, hash).Scan(&u.HasPassword); err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, "DELETE FROM user_roles WHERE user_id=$1", u.ID); err != nil {
				return err
			}
		}
		if len(u.RoleIDs) > 0 {
			if _, err := tx.Exec(ctx, `INSERT INTO user_roles(user_id,role_id)
				SELECT $1,id FROM (SELECT DISTINCT unnest($2::bigint[]) AS id) ids`, u.ID, u.RoleIDs); err != nil {
				return err
			}
		}
		var hasAdmin bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users u JOIN user_roles ur ON ur.user_id=u.id
			JOIN roles r ON r.id=ur.role_id WHERE u.enabled AND u.password_hash IS NOT NULL AND r.system_key='admin')`).Scan(&hasAdmin); err != nil {
			return err
		}
		if !hasAdmin {
			return ErrLastAdmin
		}
		return nil
	})
	return u, err
}

func (d *DB) Options(ctx context.Context) (ProjectOptions, error) {
	departments, err := d.Departments(ctx)
	if err != nil {
		return ProjectOptions{}, err
	}
	members, err := d.listMembers(ctx, false)
	return ProjectOptions{Members: members, Departments: departments}, err
}

func (d *DB) listMembers(ctx context.Context, details bool) ([]Member, error) {
	return collect(ctx, d.pool, `SELECT u.id,u.name,d.id,d.name,u.color,CASE WHEN $1 THEN u.job_title ELSE '' END,
		CASE WHEN $1 THEN u.email ELSE '' END,CASE WHEN u.enabled THEN u.presence ELSE '停用' END
		FROM users u JOIN departments d ON d.id=u.department_id
		ORDER BY u.id`, func(row pgx.CollectableRow) (Member, error) {
		var m Member
		err := row.Scan(&m.ID, &m.Name, &m.DepartmentID, &m.Team, &m.Color, &m.Role, &m.Email, &m.Status)
		return m, err
	}, details)
}

func CanonicalUsername(value string) string { return strings.ToLower(strings.TrimSpace(value)) }
