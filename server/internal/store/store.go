package store

import (
	"context"
	"crypto/rand"
	_ "embed"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed sql/001_init.sql
var initialSchema string

const projectColumns = "id, code, color, name, owner, team, status, progress, to_char(deadline, 'YYYY-MM-DD')"

type DB struct {
	pool *pgxpool.Pool
}

func Open(ctx context.Context, connection string) (*DB, error) {
	cfg, err := pgxpool.ParseConfig(connection)
	if err != nil {
		return nil, err
	}
	cfg.MaxConns = 5
	cfg.ConnConfig.RuntimeParams["timezone"] = "UTC"
	cfg.ConnConfig.ConnectTimeout = 4 * time.Second
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, err
	}
	if err = pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, err
	}
	return &DB{pool: pool}, nil
}

func (d *DB) Close()                         { d.pool.Close() }
func (d *DB) Ping(ctx context.Context) error { return d.pool.Ping(ctx) }

// Migrate records the version once so reboots never reinsert deleted demo rows.
func (d *DB) Migrate(ctx context.Context) error {
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(1529202601)"); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, "CREATE TABLE IF NOT EXISTS schema_migrations (version integer PRIMARY KEY)"); err != nil {
		return err
	}
	var applied bool
	if err := tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE version = 1)").Scan(&applied); err != nil {
		return err
	}
	if !applied {
		if _, err := tx.Exec(ctx, initialSchema); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, "INSERT INTO schema_migrations (version) VALUES (1)"); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func scanProject(row pgx.CollectableRow) (Project, error) {
	var p Project
	err := row.Scan(&p.ID, &p.Code, &p.Color, &p.Name, &p.Owner, &p.Team, &p.Status, &p.Progress, &p.Deadline)
	return p, err
}

func (d *DB) Projects(ctx context.Context, f ProjectQuery) ([]Project, error) {
	// strpos is a literal substring search; '%' and '_' are not wildcards.
	rows, err := d.pool.Query(ctx, "SELECT "+projectColumns+`
		FROM projects
		WHERE ($1::text = '' OR strpos(lower(name), lower($1)) > 0
		  OR strpos(lower(owner), lower($1)) > 0 OR strpos(lower(team), lower($1)) > 0
		  OR strpos(lower(code), lower($1)) > 0)
		  AND ($2::text = '' OR status = $2) AND ($3::text = '' OR team = $3)
		ORDER BY created_at DESC, id`, f.Q, f.Status, f.Team)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanProject)
}

func (d *DB) Project(ctx context.Context, id string) (Project, error) {
	rows, err := d.pool.Query(ctx, "SELECT "+projectColumns+" FROM projects WHERE id = $1", id)
	if err != nil {
		return Project{}, err
	}
	return pgx.CollectOneRow(rows, scanProject)
}

func logActivity(ctx context.Context, tx pgx.Tx, action, project string) error {
	_, err := tx.Exec(ctx, "INSERT INTO activity (name, action, color) VALUES ($1, $2, $3)",
		"演示管理员", action+"「"+project+"」", "#416bfa")
	return err
}

func (d *DB) Save(ctx context.Context, id string, input ProjectInput) (Project, error) {
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return Project{}, err
	}
	defer tx.Rollback(ctx)
	var rows pgx.Rows
	var action string
	if id == "" {
		raw := make([]byte, 16)
		if _, err := rand.Read(raw); err != nil {
			return Project{}, err
		}
		id = hex.EncodeToString(raw)
		code := fmt.Sprintf("PRJ-%d-%s", time.Now().UTC().Year(), strings.ToUpper(id[:12]))
		rows, err = tx.Query(ctx, `INSERT INTO projects
			(id, code, color, name, owner, team, status, progress, deadline, completed_at)
			VALUES ($1, $2, '#416bfa', $3, $4, $5, $6, $7, $8::text::date,
				CASE WHEN $6 = '已完成' THEN now() ELSE NULL END)
			RETURNING `+projectColumns, id, code, input.Name, input.Owner, input.Team, input.Status, input.Progress, input.Deadline)
		action = "新建了项目"
	} else {
		rows, err = tx.Query(ctx, `UPDATE projects
			SET name = $1, owner = $2, team = $3, status = $4, progress = $5, deadline = $6::text::date,
				completed_at = CASE WHEN $4 = '已完成' THEN COALESCE(completed_at, now()) ELSE NULL END
			WHERE id = $7 RETURNING `+projectColumns, input.Name, input.Owner, input.Team, input.Status, input.Progress, input.Deadline, id)
		action = "更新了项目"
	}
	if err != nil {
		return Project{}, err
	}
	p, err := pgx.CollectOneRow(rows, scanProject)
	if err != nil {
		return Project{}, err
	}
	if err := logActivity(ctx, tx, action, p.Name); err != nil {
		return Project{}, err
	}
	return p, tx.Commit(ctx)
}

func (d *DB) Delete(ctx context.Context, id string) error {
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var name string
	if err := tx.QueryRow(ctx, "DELETE FROM projects WHERE id = $1 RETURNING name", id).Scan(&name); err != nil {
		return err
	}
	if err := logActivity(ctx, tx, "删除了项目", name); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (d *DB) Members(ctx context.Context) ([]Member, error) {
	rows, err := d.pool.Query(ctx, "SELECT name, role, team, color, email, status FROM members ORDER BY sort_order")
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (Member, error) {
		var m Member
		err := row.Scan(&m.Name, &m.Role, &m.Team, &m.Color, &m.Email, &m.Status)
		return m, err
	})
}

func (d *DB) Activity(ctx context.Context) ([]Activity, error) {
	rows, err := d.pool.Query(ctx, `SELECT name, action, color, to_char(occurred_at, 'MM/DD HH24:MI') || ' UTC'
		FROM activity ORDER BY occurred_at DESC, id DESC LIMIT 50`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (Activity, error) {
		var a Activity
		err := row.Scan(&a.Name, &a.Action, &a.Color, &a.Time)
		return a, err
	})
}

func (d *DB) Trend(ctx context.Context, days int) ([]TrendPoint, error) {
	if days != 7 && days != 30 {
		return nil, errors.New("unsupported trend window")
	}
	rows, err := d.pool.Query(ctx, `
		WITH starts AS (
			SELECT CURRENT_DATE - round((6-i) * ($1::int-1) / 6.0)::int AS day
			FROM generate_series(0, 6) g(i)
		), bins AS (
			SELECT day, lead(day, 1, CURRENT_DATE + 1) OVER (ORDER BY day) AS until
			FROM starts
		)
		SELECT to_char(day, 'MM/DD'),
			(SELECT count(*) FROM projects WHERE created_at >= day AND created_at < until),
			(SELECT count(*) FROM projects WHERE completed_at >= day AND completed_at < until)
		FROM bins ORDER BY day`, days)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (TrendPoint, error) {
		var p TrendPoint
		err := row.Scan(&p.Date, &p.Created, &p.Completed)
		return p, err
	})
}
