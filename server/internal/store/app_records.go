package store

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// Keep all physical storage choices below this boundary. App ID scopes every
// lookup/operation; a downstream workflow can refer to (app ID, record ID).
const recordColumns = `r.id,r.version,r.revision,r.data,r.creator_name,r.created_at,r.updated_at,v.schema`
const recordJoin = ` FROM form_records r JOIN form_versions v ON v.app_id=r.app_id AND v.version=r.version`

func scanRecord(r pgx.Row) (FormRecord, error) {
	var row FormRecord
	var schema FormSchema
	err := r.Scan(&row.ID, &row.Version, &row.Revision, &row.Values, &row.CreatorName, &row.CreatedAt, &row.UpdatedAt, &schema)
	row.Fields, row.Layout = schema.Fields, schema.Layout
	row.CreatedAt, row.UpdatedAt = row.CreatedAt.UTC(), row.UpdatedAt.UTC()
	return row, err
}

func readFormRecord(ctx context.Context, tx pgx.Tx, appID, recordID int64) (FormRecord, error) {
	return scanRecord(tx.QueryRow(ctx, `SELECT `+recordColumns+recordJoin+` WHERE r.app_id=$1 AND r.id=$2`, appID, recordID))
}

func recordAccess(ctx context.Context, tx pgx.Tx, actor Principal, appID int64, write bool) (FormApp, error) {
	if write {
		// Acquire only an application row share lock. Different records can still
		// be edited concurrently while publishing/regranting waits for their writes.
		var id int64
		if err := tx.QueryRow(ctx, `SELECT id FROM form_apps WHERE id=$1 FOR SHARE`, appID).Scan(&id); err != nil {
			return FormApp{}, err
		}
	}
	admin, err := appActorAdmin(ctx, tx, actor)
	if err != nil {
		return FormApp{}, err
	}
	app, err := visibleApp(ctx, tx, actor.ID, appID, admin)
	if err != nil {
		return FormApp{}, err
	}
	if app.Version == 0 {
		return FormApp{}, pgx.ErrNoRows
	}
	if write && app.Access != "manage" && app.Access != "write" {
		return FormApp{}, ErrDenied
	}
	return app, nil
}

func (d *DB) FormRecord(ctx context.Context, actor Principal, appID, recordID int64) (FormRecord, error) {
	tx, err := d.appSnapshot(ctx)
	if err != nil {
		return FormRecord{}, err
	}
	defer tx.Rollback(ctx)
	if _, err = recordAccess(ctx, tx, actor, appID, false); err != nil {
		return FormRecord{}, err
	}
	r, err := readFormRecord(ctx, tx, appID, recordID)
	if err != nil {
		return FormRecord{}, err
	}
	return r, tx.Commit(ctx)
}

func (d *DB) FormRecords(ctx context.Context, actor Principal, appID int64, q string, page, size int) (RecordPage, error) {
	var out RecordPage
	tx, err := d.appSnapshot(ctx)
	if err != nil {
		return out, err
	}
	defer tx.Rollback(ctx)
	if _, err = recordAccess(ctx, tx, actor, appID, false); err != nil {
		return out, err
	}
	const filter = ` WHERE r.app_id=$1 AND ($2::text='' OR strpos(lower(r.creator_name),lower($2))>0
		OR EXISTS(SELECT 1 FROM jsonb_each_text(r.data) AS f WHERE strpos(lower(f.value),lower($2))>0))`
	if err = tx.QueryRow(ctx, `SELECT count(*) FROM form_records r`+filter, appID, q).Scan(&out.Total); err != nil {
		return out, err
	}
	out.Items, err = collect(ctx, tx, `SELECT `+recordColumns+recordJoin+filter+` ORDER BY r.created_at DESC,r.id DESC LIMIT $3 OFFSET $4`,
		func(r pgx.CollectableRow) (FormRecord, error) { return scanRecord(r) }, appID, q, size, int64(page-1)*int64(size))
	if err != nil {
		return out, err
	}
	if out.Items == nil {
		out.Items = []FormRecord{}
	}
	return out, tx.Commit(ctx)
}

type recordAuditMeta struct {
	AppID    int64 `json:"appId"`
	Version  int   `json:"version"`
	Revision int64 `json:"revision"`
}

func (d *DB) SaveFormRecord(ctx context.Context, actor Principal, appID, recordID int64, in RecordInput) (FormRecord, error) {
	tx, err := d.appChange(ctx)
	if err != nil {
		return FormRecord{}, err
	}
	defer tx.Rollback(ctx)
	app, err := recordAccess(ctx, tx, actor, appID, true)
	if err != nil {
		return FormRecord{}, err
	}
	version, fields, action := app.Version, app.Fields, "create"
	var oldRevision int64
	var before any
	if recordID != 0 {
		action = "update"
		if err = tx.QueryRow(ctx, `SELECT version,revision FROM form_records WHERE app_id=$1 AND id=$2 FOR UPDATE`, appID, recordID).
			Scan(&version, &oldRevision); err != nil {
			return FormRecord{}, err
		}
		if oldRevision != in.Revision {
			return FormRecord{}, ErrAppConflict
		}
		if version != app.Version {
			var schema FormSchema
			if err = tx.QueryRow(ctx, `SELECT schema FROM form_versions WHERE app_id=$1 AND version=$2`, appID, version).Scan(&schema); err != nil {
				return FormRecord{}, err
			}
			fields = schema.Fields
		}
		before = recordAuditMeta{appID, version, oldRevision}
	}
	if version != in.Version {
		return FormRecord{}, ErrAppConflict
	}
	data, err := recordValues(fields, in.Values)
	if err != nil {
		return FormRecord{}, err
	}
	if recordID == 0 {
		err = tx.QueryRow(ctx, `INSERT INTO form_records (app_id,version,data,creator_id,creator_name) VALUES($1,$2,$3,$4,$5) RETURNING id`,
			appID, version, data, actor.ID, actor.Name).Scan(&recordID)
	} else {
		_, err = tx.Exec(ctx, `UPDATE form_records SET data=$3,revision=revision+1,updated_at=clock_timestamp() WHERE app_id=$1 AND id=$2`, appID, recordID, data)
	}
	if err != nil {
		return FormRecord{}, err
	}
	r, err := readFormRecord(ctx, tx, appID, recordID)
	if err != nil {
		return FormRecord{}, err
	}
	// Form values may contain personal or sensitive data. Audit only stable IDs and version metadata.
	if err = recordAudit(ctx, tx, actor, "app_records", action, recordTargetID(appID, recordID), app.Name, before,
		recordAuditMeta{appID, version, r.Revision}, false); err != nil {
		return FormRecord{}, err
	}
	return r, tx.Commit(ctx)
}
