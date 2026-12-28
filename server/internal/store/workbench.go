package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

type WorkbenchTodoInput struct {
	Title   string  `json:"title"`
	Status  string  `json:"status"`
	DueDate *string `json:"dueDate"`
}

type WorkbenchTodo struct {
	ID int64 `json:"id"`
	WorkbenchTodoInput
	CreatedAt   time.Time  `json:"createdAt"`
	CompletedAt *time.Time `json:"completedAt"`
}
type WorkbenchState struct {
	Todos     []WorkbenchTodo `json:"todos"`
	Shortcuts []string        `json:"shortcuts"`
}

var ErrTodoLimit = errors.New("最多保存 200 条个人待办，请清理已完成任务")

const todoColumns = "id,title,status,to_char(due_date,'YYYY-MM-DD'),created_at,completed_at"

func scanTodo(row pgx.Row) (t WorkbenchTodo, err error) {
	err = row.Scan(&t.ID, &t.Title, &t.Status, &t.DueDate, &t.CreatedAt, &t.CompletedAt)
	return
}

// Lock the current user row to serialize writes and prevent an expired/revoked
// session from accessing personal data after the authentication middleware.
func (d *DB) workbenchTx(ctx context.Context, actor Principal) (pgx.Tx, error) {
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	var id int64
	err = tx.QueryRow(ctx, "SELECT id FROM users WHERE id=$1 AND session_version=$2 AND enabled AND password_hash IS NOT NULL FOR UPDATE", actor.ID, actor.Version).Scan(&id)
	if err != nil {
		_ = tx.Rollback(ctx)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrDenied
		}
		return nil, err
	}
	return tx, nil
}
func (d *DB) Workbench(ctx context.Context, actor Principal) (WorkbenchState, error) {
	out := WorkbenchState{Todos: []WorkbenchTodo{}}
	tx, err := d.workbenchTx(ctx, actor)
	if err != nil {
		return out, err
	}
	defer tx.Rollback(ctx)
	rows, err := tx.Query(ctx, "SELECT "+todoColumns+" FROM workbench_todos WHERE user_id=$1 ORDER BY id DESC", actor.ID)
	if err != nil {
		return out, err
	}
	for rows.Next() {
		t, e := scanTodo(rows)
		if e != nil {
			rows.Close()
			return out, e
		}
		out.Todos = append(out.Todos, t)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return out, err
	}
	err = tx.QueryRow(ctx, "SELECT shortcuts FROM workbench_preferences WHERE user_id=$1", actor.ID).Scan(&out.Shortcuts)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return out, err
	}
	return out, tx.Commit(ctx)
}

func (d *DB) SaveWorkbenchTodo(ctx context.Context, actor Principal, id int64, input WorkbenchTodoInput) (WorkbenchTodo, error) {
	tx, err := d.workbenchTx(ctx, actor)
	if err != nil {
		return WorkbenchTodo{}, err
	}
	defer tx.Rollback(ctx)
	var t WorkbenchTodo
	if id == 0 {
		var n int
		if err = tx.QueryRow(ctx, "SELECT count(*) FROM workbench_todos WHERE user_id=$1", actor.ID).Scan(&n); err != nil {
			return t, err
		}
		if n >= 200 {
			return t, ErrTodoLimit
		}
		t, err = scanTodo(tx.QueryRow(ctx, "INSERT INTO workbench_todos(user_id,title,status,due_date,completed_at) VALUES($1,$2,$3,$4::text::date,CASE WHEN $3='done' THEN now() END) RETURNING "+todoColumns, actor.ID, input.Title, input.Status, input.DueDate))
	} else {
		t, err = scanTodo(tx.QueryRow(ctx, "UPDATE workbench_todos SET title=$3,status=$4,due_date=$5::text::date,completed_at=CASE WHEN $4='done' THEN coalesce(completed_at,now()) END WHERE user_id=$1 AND id=$2 RETURNING "+todoColumns, actor.ID, id, input.Title, input.Status, input.DueDate))
	}
	if err != nil {
		return t, err
	}
	return t, tx.Commit(ctx)
}

func (d *DB) DeleteWorkbenchTodo(ctx context.Context, actor Principal, id int64) error {
	tx, err := d.workbenchTx(ctx, actor)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	result, err := tx.Exec(ctx, "DELETE FROM workbench_todos WHERE user_id=$1 AND id=$2", actor.ID, id)
	if err != nil {
		return err
	}
	if result.RowsAffected() != 1 {
		return pgx.ErrNoRows
	}
	return tx.Commit(ctx)
}
func (d *DB) SaveWorkbenchShortcuts(ctx context.Context, actor Principal, items []string) error {
	tx, err := d.workbenchTx(ctx, actor)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	_, err = tx.Exec(ctx, "INSERT INTO workbench_preferences(user_id,shortcuts) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET shortcuts=excluded.shortcuts", actor.ID, items)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}
