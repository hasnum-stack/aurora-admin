package store

import (
	"context"
	"encoding/json"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

type AuditEntry struct {
	ID         int64           `json:"id"`
	ActorID    *int64          `json:"actorId"`
	ActorName  string          `json:"actorName"`
	Module     string          `json:"module"`
	Action     string          `json:"action"`
	TargetType string          `json:"targetType"`
	TargetID   string          `json:"targetId"`
	TargetName string          `json:"targetName"`
	Result     string          `json:"result"`
	OccurredAt time.Time       `json:"occurredAt"`
	Before     json.RawMessage `json:"before"`
	After      json.RawMessage `json:"after"`
	Message    string          `json:"message"`
}

type AuditFilter struct {
	Keyword, Module, Action, Result string
	From, To                        *time.Time
	TodayStart                      time.Time
	Page, PageSize                  int
}

type AuditStats struct {
	Today             int64 `json:"today"`
	Failed            int64 `json:"failed"`
	PermissionChanges int64 `json:"permissionChanges"`
}

type AuditPage struct {
	Items    []AuditEntry `json:"items"`
	Total    int64        `json:"total"`
	Page     int          `json:"page"`
	PageSize int          `json:"pageSize"`
	Stats    AuditStats   `json:"stats"`
}

var auditTargetType = map[string]string{
	"projects": "project", "departments": "department", "users": "user", "roles": "role",
	"apps": "app", "app_menu": "app_menu", "app_records": "app_record",
}

// Only pass explicitly assembled, whitelisted snapshots here, never a request or credential model.
func recordAudit(ctx context.Context, tx pgx.Tx, actor Principal, module, action, targetID, name string, before, after any, permissionChanged bool) error {
	_, err := tx.Exec(ctx, `INSERT INTO audit_logs
		(actor_id,actor_name,module,action,target_type,target_id,target_name,result,before_data,after_data,permission_changed)
		VALUES($1,$2,$3,$4,$5,$6,$7,'success',$8::jsonb,$9::jsonb,$10)`,
		actor.ID, actor.Name, module, action, auditTargetType[module], targetID, name, before, after, permissionChanged)
	return err
}

// Best effort; keep at most one failure per actor/module/action per 60 seconds.
// Neither target identifiers nor response strings are copied from the failed request.
func (d *DB) RecordAuditFailure(ctx context.Context, actor Principal, module, action string, status int) error {
	message := "操作未完成"
	switch status {
	case 403:
		message = "权限或数据范围拒绝"
	case 404:
		message = "记录不存在或不在数据范围内"
	case 409:
		message = "操作与当前状态冲突"
	case 400, 413, 415, 422:
		message = "请求或关联数据无效"
	}
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var locked bool
	if err = tx.QueryRow(ctx, "SELECT pg_try_advisory_xact_lock(1529202604,hashtext($1))",
		strconv.FormatInt(actor.ID, 10)+":"+module+":"+action).Scan(&locked); err != nil || !locked {
		return err
	}
	_, err = tx.Exec(ctx, `INSERT INTO audit_logs(actor_id,actor_name,module,action,target_type,target_id,target_name,result,message)
		SELECT $1,$2,$3,$4,$5,'','','failure',$6
		WHERE NOT EXISTS(SELECT 1 FROM audit_logs WHERE result='failure' AND actor_id=$1 AND module=$3 AND action=$4
			AND occurred_at >= clock_timestamp()-interval '60 seconds')`,
		actor.ID, actor.Name, module, action, auditTargetType[module], message)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

const auditFilter = ` FROM audit_logs
	WHERE ($1::text='' OR strpos(lower(actor_name),lower($1))>0 OR strpos(lower(target_name),lower($1))>0
		OR strpos(lower(target_id),lower($1))>0)
		AND ($2::text='' OR module=$2) AND ($3::text='' OR action=$3) AND ($4::text='' OR result=$4)
		AND ($5::timestamptz IS NULL OR occurred_at >= $5) AND ($6::timestamptz IS NULL OR occurred_at < $6)`

func (d *DB) AuditLogs(ctx context.Context, actor Principal, f AuditFilter) (AuditPage, error) {
	out := AuditPage{Items: []AuditEntry{}, Page: f.Page, PageSize: f.PageSize}
	// Count, page, and today totals share one read-only snapshot.
	tx, err := d.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return out, err
	}
	defer tx.Rollback(ctx)
	var allowed bool
	if err = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users u JOIN user_roles ur ON ur.user_id=u.id
		JOIN role_permissions rp ON rp.role_id=ur.role_id AND rp.permission_code='audit.read'
		WHERE u.id=$1 AND u.session_version=$2 AND u.enabled AND u.password_hash IS NOT NULL)`,
		actor.ID, actor.Version).Scan(&allowed); err != nil {
		return out, err
	}
	if !allowed {
		return out, ErrDenied
	}
	args := []any{f.Keyword, f.Module, f.Action, f.Result, f.From, f.To}
	if err = tx.QueryRow(ctx, "SELECT count(*)"+auditFilter, args...).Scan(&out.Total); err != nil {
		return out, err
	}
	out.Items, err = collect(ctx, tx, `SELECT id,actor_id,actor_name,module,action,target_type,target_id,target_name,result,
		occurred_at,before_data,after_data,message`+auditFilter+" ORDER BY occurred_at DESC,id DESC LIMIT $7 OFFSET $8",
		func(row pgx.CollectableRow) (AuditEntry, error) {
			var a AuditEntry
			err := row.Scan(&a.ID, &a.ActorID, &a.ActorName, &a.Module, &a.Action, &a.TargetType, &a.TargetID, &a.TargetName,
				&a.Result, &a.OccurredAt, &a.Before, &a.After, &a.Message)
			a.OccurredAt = a.OccurredAt.UTC()
			return a, err
		}, append(args, f.PageSize, int64(f.Page-1)*int64(f.PageSize))...)
	if err != nil {
		return out, err
	}
	if err = tx.QueryRow(ctx, `SELECT count(*),count(*) FILTER(WHERE result='failure'),
		count(*) FILTER(WHERE permission_changed AND result='success')
		FROM audit_logs WHERE occurred_at >= $1 AND occurred_at <= statement_timestamp()`, f.TodayStart).
		Scan(&out.Stats.Today, &out.Stats.Failed, &out.Stats.PermissionChanges); err != nil {
		return out, err
	}
	return out, tx.Commit(ctx)
}
