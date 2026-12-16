package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

const projectColumns = "p.id, p.code, p.color, p.name, u.name, d.name, p.status, p.progress, to_char(p.deadline, 'YYYY-MM-DD'), p.owner_id, p.department_id"
const projectLabels = " JOIN users u ON u.id=p.owner_id JOIN departments d ON d.id=p.department_id "

func scanProject(row pgx.CollectableRow) (Project, error) {
	var p Project
	err := row.Scan(&p.ID, &p.Code, &p.Color, &p.Name, &p.Owner, &p.Team, &p.Status, &p.Progress, &p.Deadline, &p.OwnerID, &p.DepartmentID)
	return p, err
}

func (d *DB) Projects(ctx context.Context, actor int64, operation string, f ProjectQuery) ([]Project, error) {
	return collect(ctx, d.pool, "SELECT "+projectColumns+" FROM projects p "+projectLabels+`
		WHERE aurora_project_allowed($1,$2,p.owner_id,p.department_id)
		AND ($3::text = '' OR strpos(lower(p.name),lower($3))>0 OR strpos(lower(u.name),lower($3))>0
			OR strpos(lower(d.name),lower($3))>0 OR strpos(lower(p.code),lower($3))>0)
		AND ($4::text='' OR p.status=$4)
		AND ($5::bigint=0 OR p.department_id=$5) AND ($6::text='' OR d.name=$6)
		ORDER BY p.created_at DESC,p.id`,
		scanProject, actor, operation, f.Q, f.Status, f.DepartmentID, f.Team)
}

func (d *DB) Project(ctx context.Context, actor int64, id string) (Project, error) {
	rows, err := d.pool.Query(ctx, "SELECT "+projectColumns+" FROM projects p "+projectLabels+`
		WHERE p.id=$2 AND aurora_project_allowed($1,'projects.read',p.owner_id,p.department_id)`, actor, id)
	if err != nil {
		return Project{}, err
	}
	return pgx.CollectOneRow(rows, scanProject)
}

func logActivity(ctx context.Context, tx pgx.Tx, actor Principal, action string, p Project) error {
	_, err := tx.Exec(ctx, "INSERT INTO activity(name,action,color,owner_id,department_id) VALUES($1,$2,'#416bfa',$3,$4)",
		actor.Name, action+"「"+p.Name+"」", p.OwnerID, p.DepartmentID)
	return err
}

func projectAuditSnapshot(p Project) map[string]any {
	return map[string]any{
		"name": p.Name, "code": p.Code, "ownerId": p.OwnerID, "owner": p.Owner,
		"departmentId": p.DepartmentID, "team": p.Team, "status": p.Status,
		"progress": p.Progress, "deadline": p.Deadline,
	}
}

func lockAuditedProject(ctx context.Context, tx pgx.Tx, actor int64, operation, id string) (Project, error) {
	rows, err := tx.Query(ctx, "SELECT "+projectColumns+" FROM projects p "+projectLabels+`
		WHERE p.id=$1 AND aurora_project_allowed($2,$3,p.owner_id,p.department_id) FOR UPDATE OF p`,
		id, actor, operation)
	if err != nil {
		return Project{}, err
	}
	return pgx.CollectOneRow(rows, scanProject)
}

func (d *DB) Save(ctx context.Context, actor Principal, id string, input ProjectInput) (Project, error) {
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return Project{}, err
	}
	defer tx.Rollback(ctx)
	var rows pgx.Rows
	var action string
	var before any
	auditAction := "create"
	if id == "" {
		raw := make([]byte, 16)
		if _, err = rand.Read(raw); err != nil {
			return Project{}, err
		}
		id = hex.EncodeToString(raw)
		code := fmt.Sprintf("PRJ-%d-%s", time.Now().UTC().Year(), strings.ToUpper(id[:12]))
		rows, err = tx.Query(ctx, `WITH changed AS (
			INSERT INTO projects (id,code,color,name,owner_id,department_id,status,progress,deadline,completed_at)
			SELECT $1,$2,'#416bfa',$3,u.id,d.id,$6,$7,$8::text::date,CASE WHEN $6='已完成' THEN now() END
			FROM users u CROSS JOIN departments d
			WHERE u.id=$4 AND u.enabled AND d.id=$5 AND aurora_project_allowed($9,'projects.create',u.id,d.id)
			RETURNING *
		) SELECT `+projectColumns+" FROM changed p "+projectLabels,
			id, code, input.Name, input.OwnerID, input.DepartmentID, input.Status, input.Progress, input.Deadline, actor.ID)
		action = "新建了项目"
	} else {
		existing, readErr := lockAuditedProject(ctx, tx, actor.ID, "projects.update", id)
		if errors.Is(readErr, pgx.ErrNoRows) {
			return Project{}, ErrDenied
		}
		if readErr != nil {
			return Project{}, readErr
		}
		before = projectAuditSnapshot(existing)
		auditAction = "update"
		// Test both the old record and its destination with the same operation's grants.
		rows, err = tx.Query(ctx, `WITH changed AS (
			UPDATE projects p SET name=$1,owner_id=$2,department_id=$3,status=$4,progress=$5,deadline=$6::text::date,
				completed_at=CASE WHEN $4='已完成' THEN coalesce(p.completed_at,now()) END
			WHERE p.id=$7 AND aurora_project_allowed($8,'projects.update',p.owner_id,p.department_id)
			AND aurora_project_allowed($8,'projects.update',$2,$3)
			AND EXISTS(SELECT 1 FROM users u WHERE u.id=$2 AND (u.enabled OR u.id=p.owner_id))
			AND EXISTS(SELECT 1 FROM departments d WHERE d.id=$3)
			RETURNING p.*
		) SELECT `+projectColumns+" FROM changed p "+projectLabels,
			input.Name, input.OwnerID, input.DepartmentID, input.Status, input.Progress, input.Deadline, id, actor.ID)
		action = "更新了项目"
	}
	if err != nil {
		return Project{}, err
	}
	p, err := pgx.CollectOneRow(rows, scanProject)
	if errors.Is(err, pgx.ErrNoRows) {
		return Project{}, ErrDenied
	}
	if err != nil {
		return Project{}, err
	}
	if err = logActivity(ctx, tx, actor, action, p); err != nil {
		return Project{}, err
	}
	if err = recordAudit(ctx, tx, actor, "projects", auditAction, p.ID, p.Name, before, projectAuditSnapshot(p), false); err != nil {
		return Project{}, err
	}
	return p, tx.Commit(ctx)
}

func (d *DB) Delete(ctx context.Context, actor Principal, id string) error {
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	p, err := lockAuditedProject(ctx, tx, actor.ID, "projects.delete", id)
	if err != nil {
		return err
	}
	if err := tx.QueryRow(ctx, `DELETE FROM projects p WHERE p.id=$1
		AND aurora_project_allowed($2,'projects.delete',p.owner_id,p.department_id)
		RETURNING p.id`, id, actor.ID).Scan(&p.ID); err != nil {
		return err
	}
	if err := logActivity(ctx, tx, actor, "删除了项目", p); err != nil {
		return err
	}
	if err := recordAudit(ctx, tx, actor, "projects", "delete", p.ID, p.Name, projectAuditSnapshot(p), nil, false); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (d *DB) Members(ctx context.Context) ([]Member, error) {
	return d.listMembers(ctx, true)
}

func (d *DB) Activity(ctx context.Context, actor int64) ([]Activity, error) {
	return collect(ctx, d.pool, `SELECT a.name,a.action,a.color,to_char(a.occurred_at,'MM/DD HH24:MI')||' UTC'
		FROM activity a WHERE aurora_project_allowed($1,'projects.read',a.owner_id,a.department_id)
		ORDER BY a.occurred_at DESC,a.id DESC LIMIT 50`, func(row pgx.CollectableRow) (Activity, error) {
		var a Activity
		err := row.Scan(&a.Name, &a.Action, &a.Color, &a.Time)
		return a, err
	}, actor)
}

func (d *DB) Trend(ctx context.Context, actor int64, days int) ([]TrendPoint, error) {
	if days != 7 && days != 30 {
		return nil, ErrInvalid
	}
	return collect(ctx, d.pool, `WITH visible AS (
		SELECT created_at,completed_at FROM projects p WHERE aurora_project_allowed($1,'projects.read',p.owner_id,p.department_id)
	), starts AS (
		SELECT CURRENT_DATE-round((6-i)*($2::int-1)/6.0)::int AS day FROM generate_series(0,6) g(i)
	), bins AS (
		SELECT day,lead(day,1,CURRENT_DATE+1) OVER (ORDER BY day) AS until FROM starts
	)
	SELECT to_char(day,'MM/DD'),
		(SELECT count(*) FROM visible WHERE created_at>=day AND created_at<until),
		(SELECT count(*) FROM visible WHERE completed_at>=day AND completed_at<until)
	FROM bins ORDER BY day`, func(row pgx.CollectableRow) (TrendPoint, error) {
		var p TrendPoint
		err := row.Scan(&p.Date, &p.Created, &p.Completed)
		return p, err
	}, actor, days)
}
