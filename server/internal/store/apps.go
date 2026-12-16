package store

import (
	"context"
	"fmt"
	"slices"
	"strconv"

	"github.com/jackc/pgx/v5"
)

func (d *DB) appSnapshot(ctx context.Context) (pgx.Tx, error) {
	return d.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
}

// Mutations share the organization lock to serialize with role/account changes.
// App writes lock the application row before testing grants, so revocation and writes
// cannot interleave. The signed session version is rechecked inside the transaction.
func (d *DB) appChange(ctx context.Context) (pgx.Tx, error) {
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock_shared(1529202602)`); err != nil {
		_ = tx.Rollback(ctx)
		return nil, err
	}
	return tx, nil
}

func appActorAdmin(ctx context.Context, tx pgx.Tx, actor Principal) (bool, error) {
	var admin bool
	err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id
		WHERE ur.user_id=u.id AND r.system_key='admin')
		FROM users u WHERE u.id=$1 AND u.session_version=$2 AND u.enabled AND u.password_hash IS NOT NULL`, actor.ID, actor.Version).Scan(&admin)
	if err == pgx.ErrNoRows {
		return false, ErrDenied
	}
	return admin, err
}

func requireAppAdmin(ctx context.Context, tx pgx.Tx, actor Principal) error {
	admin, err := appActorAdmin(ctx, tx, actor)
	if err != nil {
		return err
	}
	if !admin {
		return ErrDenied
	}
	return nil
}

// Selecting all authorized apps and selecting one by ID use the same projection.
// Drafts and grant metadata are never exposed to regular users, even for apps they can edit.
const visibleAppsSQL = `SELECT a.id,a.name,a.icon,a.description,a.revision,COALESCE(a.published_version,0),
	CASE WHEN $2 THEN v.schema IS DISTINCT FROM a.draft ELSE false END,
	CASE WHEN $2 THEN 'manage' ELSE g.access END, v.schema,
	CASE WHEN $2 THEN a.draft END,
	CASE WHEN $2 THEN COALESCE((SELECT jsonb_agg(jsonb_build_object('roleId',ar.role_id,'access',ar.access) ORDER BY ar.role_id)
		FROM app_role_grants ar WHERE ar.app_id=a.id),'[]'::jsonb) END,a.updated_at
	FROM form_apps a LEFT JOIN form_versions v ON v.app_id=a.id AND v.version=a.published_version
	LEFT JOIN LATERAL (SELECT CASE WHEN bool_or(ar.access='write') THEN 'write' WHEN count(*)>0 THEN 'read' END AS access
		FROM app_role_grants ar JOIN user_roles ur ON ur.role_id=ar.role_id
		WHERE NOT $2 AND ar.app_id=a.id AND ur.user_id=$1) g ON true
	WHERE ($2 OR (a.published_version IS NOT NULL AND g.access IS NOT NULL))`

func scanFormApp(row pgx.Row) (FormApp, error) {
	var a FormApp
	var published, draft *FormSchema
	err := row.Scan(&a.ID, &a.Name, &a.Icon, &a.Description, &a.Revision, &a.Version, &a.Dirty, &a.Access,
		&published, &draft, &a.Grants, &a.UpdatedAt)
	if published != nil {
		a.Fields, a.Layout = published.Fields, published.Layout
	} else {
		a.Fields, a.Layout = []FormField{}, defaultFormLayout(nil)
	}
	if draft != nil {
		a.Draft, a.DraftLayout = &draft.Fields, &draft.Layout
	}
	a.UpdatedAt = a.UpdatedAt.UTC()
	return a, err
}

func visibleApp(ctx context.Context, tx pgx.Tx, actorID, appID int64, admin bool) (FormApp, error) {
	return scanFormApp(tx.QueryRow(ctx, visibleAppsSQL+` AND a.id=$3`, actorID, admin, appID))
}

func (d *DB) App(ctx context.Context, actor Principal, appID int64) (FormApp, error) {
	tx, err := d.appSnapshot(ctx)
	if err != nil {
		return FormApp{}, err
	}
	defer tx.Rollback(ctx)
	admin, err := appActorAdmin(ctx, tx, actor)
	if err != nil {
		return FormApp{}, err
	}
	app, err := visibleApp(ctx, tx, actor.ID, appID, admin)
	if err != nil {
		return FormApp{}, err
	}
	return app, tx.Commit(ctx)
}

func (d *DB) Apps(ctx context.Context, actor Principal) (AppCatalog, error) {
	tx, err := d.appSnapshot(ctx)
	if err != nil {
		return AppCatalog{}, err
	}
	defer tx.Rollback(ctx)
	admin, err := appActorAdmin(ctx, tx, actor)
	if err != nil {
		return AppCatalog{}, err
	}
	catalog, err := appCatalog(ctx, tx, actor.ID, admin)
	if err != nil {
		return AppCatalog{}, err
	}
	return catalog, tx.Commit(ctx)
}

func appCatalog(ctx context.Context, tx pgx.Tx, id int64, admin bool) (AppCatalog, error) {
	var c AppCatalog
	apps, err := collect(ctx, tx, visibleAppsSQL+` ORDER BY a.id`, func(r pgx.CollectableRow) (FormApp, error) {
		return scanFormApp(r)
	}, id, admin)
	if err != nil {
		return c, err
	}
	if apps == nil {
		apps = []FormApp{}
	}
	var raw []AppMenuNode
	if err = tx.QueryRow(ctx, `SELECT revision,menu FROM app_menu WHERE singleton`).Scan(&c.MenuRevision, &raw); err != nil {
		return c, err
	}
	c.Apps, c.Menu = apps, visibleAppMenu(raw, apps, admin)
	return c, nil
}

type appAuditMeta struct {
	Name         string  `json:"name"`
	Version      int     `json:"version"`
	Revision     int64   `json:"revision"`
	FieldCount   int     `json:"fieldCount"`
	ReadRoleIDs  []int64 `json:"readRoleIds"`
	WriteRoleIDs []int64 `json:"writeRoleIds"`
}

func appAuditMetadata(a FormApp) appAuditMeta {
	m := appAuditMeta{Name: a.Name, Version: a.Version, Revision: a.Revision, FieldCount: len(*a.Draft), ReadRoleIDs: []int64{}, WriteRoleIDs: []int64{}}
	for _, g := range *a.Grants {
		if g.Access == "read" {
			m.ReadRoleIDs = append(m.ReadRoleIDs, g.RoleID)
		} else {
			m.WriteRoleIDs = append(m.WriteRoleIDs, g.RoleID)
		}
	}
	return m
}

func (d *DB) CreateApp(ctx context.Context, actor Principal, in AppInput) (FormApp, error) {
	if err := normalizeApp(&in); err != nil {
		return FormApp{}, err
	}
	tx, err := d.appChange(ctx)
	if err != nil {
		return FormApp{}, err
	}
	defer tx.Rollback(ctx)
	if err = requireAppAdmin(ctx, tx, actor); err != nil {
		return FormApp{}, err
	}
	var id int64
	if err = tx.QueryRow(ctx, `INSERT INTO form_apps(name,icon,description,draft) VALUES($1,$2,$3,$4) RETURNING id`,
		in.Name, in.Icon, in.Description, FormSchema{in.Draft, *in.DraftLayout}).Scan(&id); err != nil {
		return FormApp{}, err
	}
	app, err := visibleApp(ctx, tx, actor.ID, id, true)
	if err != nil {
		return FormApp{}, err
	}
	if err = recordAudit(ctx, tx, actor, "apps", "create", strconv.FormatInt(id, 10), app.Name, nil, appAuditMetadata(app), false); err != nil {
		return FormApp{}, err
	}
	return app, tx.Commit(ctx)
}

func (d *DB) changeApp(ctx context.Context, actor Principal, appID, revision int64, action string, fn func(pgx.Tx, FormApp) (bool, error)) (FormApp, error) {
	tx, err := d.appChange(ctx)
	if err != nil {
		return FormApp{}, err
	}
	defer tx.Rollback(ctx)
	if err = requireAppAdmin(ctx, tx, actor); err != nil {
		return FormApp{}, err
	}
	var actual int64
	if err = tx.QueryRow(ctx, `SELECT revision FROM form_apps WHERE id=$1 FOR UPDATE`, appID).Scan(&actual); err != nil {
		return FormApp{}, err
	}
	if revision != actual {
		return FormApp{}, ErrAppConflict
	}
	before, err := visibleApp(ctx, tx, actor.ID, appID, true)
	if err != nil {
		return FormApp{}, err
	}
	changed, err := fn(tx, before)
	if err != nil {
		return FormApp{}, err
	}
	if !changed {
		return before, tx.Commit(ctx)
	}
	if _, err = tx.Exec(ctx, `UPDATE form_apps SET revision=revision+1,updated_at=clock_timestamp() WHERE id=$1`, appID); err != nil {
		return FormApp{}, err
	}
	after, err := visibleApp(ctx, tx, actor.ID, appID, true)
	if err != nil {
		return FormApp{}, err
	}
	if err = recordAudit(ctx, tx, actor, "apps", action, strconv.FormatInt(appID, 10), after.Name,
		appAuditMetadata(before), appAuditMetadata(after), action == "grant"); err != nil {
		return FormApp{}, err
	}
	return after, tx.Commit(ctx)
}

func (d *DB) UpdateApp(ctx context.Context, actor Principal, id int64, in AppInput) (FormApp, error) {
	if err := normalizeApp(&in); err != nil {
		return FormApp{}, err
	}
	return d.changeApp(ctx, actor, id, in.Revision, "update", func(tx pgx.Tx, _ FormApp) (bool, error) {
		tag, err := tx.Exec(ctx, `UPDATE form_apps SET name=$2,icon=$3,description=$4,draft=$5
			WHERE id=$1 AND (name,icon,description,draft) IS DISTINCT FROM ($2::text,$3::text,$4::text,$5::jsonb)`,
			id, in.Name, in.Icon, in.Description, FormSchema{in.Draft, *in.DraftLayout})
		return tag.RowsAffected() != 0, err
	})
}

func (d *DB) PublishApp(ctx context.Context, actor Principal, id, revision int64) (FormApp, error) {
	return d.changeApp(ctx, actor, id, revision, "publish", func(tx pgx.Tx, before FormApp) (bool, error) {
		if len(*before.Draft) == 0 {
			return false, appInvalid("请先添加至少一个字段再发布")
		}
		if !before.Dirty {
			return false, nil
		}
		version := before.Version + 1
		if _, err := tx.Exec(ctx, `INSERT INTO form_versions(app_id,version,schema) SELECT id,$2,draft FROM form_apps WHERE id=$1`, id, version); err != nil {
			return false, err
		}
		_, err := tx.Exec(ctx, `UPDATE form_apps SET published_version=$2 WHERE id=$1`, id, version)
		return true, err
	})
}

func (d *DB) GrantApp(ctx context.Context, actor Principal, id, revision int64, grants []AppGrant) (FormApp, error) {
	if err := normalizeGrants(grants); err != nil {
		return FormApp{}, err
	}
	return d.changeApp(ctx, actor, id, revision, "grant", func(tx pgx.Tx, before FormApp) (bool, error) {
		if slices.Equal(*before.Grants, grants) {
			return false, nil
		}
		ids := make([]int64, 0, len(grants))
		access := make([]string, 0, len(grants))
		for _, g := range grants {
			ids, access = append(ids, g.RoleID), append(access, g.Access)
		}
		var n int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM roles WHERE id=ANY($1) AND system_key IS DISTINCT FROM 'admin'`, ids).Scan(&n); err != nil {
			return false, err
		}
		if n != len(ids) {
			return false, appInvalid("请使用有效角色，系统管理员不需要授权")
		}
		if _, err := tx.Exec(ctx, `DELETE FROM app_role_grants WHERE app_id=$1`, id); err != nil {
			return false, err
		}
		_, err := tx.Exec(ctx, `INSERT INTO app_role_grants(app_id,role_id,access) SELECT $1,role_id,access
			FROM unnest($2::bigint[],$3::text[]) AS input(role_id,access)`, id, ids, access)
		return true, err
	})
}

func recordTargetID(appID, recordID int64) string { return fmt.Sprintf("%d/%d", appID, recordID) }
