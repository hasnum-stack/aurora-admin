package store

import (
	"context"
	_ "embed"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

//go:embed sql/007_profile.sql
var profileSchema string

var ErrCurrentPassword = errors.New("当前密码不正确")

type ProfileInput struct {
	Name   string `json:"name"`
	Email  string `json:"email"`
	Phone  string `json:"phone"`
	Bio    string `json:"bio"`
	Avatar string `json:"avatar"`
}

type Profile struct {
	ProfileInput
	Notifications bool       `json:"notifications"`
	Username      string     `json:"username"`
	Department    string     `json:"department"`
	JobTitle      string     `json:"jobTitle"`
	RoleNames     []string   `json:"roleNames"`
	JoinedAt      *time.Time `json:"joinedAt"`
}

type LoginRecord struct {
	ID        int64     `json:"id"`
	LoggedAt  time.Time `json:"loggedAt"`
	UserAgent string    `json:"userAgent"`
}

func (d *DB) Profile(ctx context.Context, actor Principal) (Profile, error) {
	var p Profile
	err := d.pool.QueryRow(ctx, `SELECT u.name,u.email,u.phone,u.bio,u.avatar,u.notifications,u.username,d.name,u.job_title,
		ARRAY(SELECT r.name FROM user_roles ur JOIN roles r ON ur.role_id=r.id WHERE ur.user_id=u.id ORDER BY r.name),
		u.created_at FROM users u JOIN departments d ON d.id=u.department_id
		WHERE u.id=$1 AND u.enabled AND u.session_version=$2`, actor.ID, actor.Version).
		Scan(&p.Name, &p.Email, &p.Phone, &p.Bio, &p.Avatar, &p.Notifications, &p.Username, &p.Department, &p.JobTitle, &p.RoleNames, &p.JoinedAt)
	return p, err
}

func (d *DB) SaveProfile(ctx context.Context, actor Principal, in ProfileInput) (Profile, error) {
	res, err := d.pool.Exec(ctx, `UPDATE users SET name=$3,email=$4,phone=$5,bio=$6,avatar=$7
		WHERE id=$1 AND session_version=$2 AND enabled`, actor.ID, actor.Version, in.Name, in.Email, in.Phone, in.Bio, in.Avatar)
	if err != nil {
		return Profile{}, err
	}
	if res.RowsAffected() != 1 {
		return Profile{}, ErrDenied
	}
	return d.Profile(ctx, actor)
}

func (d *DB) SaveNotificationPreference(ctx context.Context, actor Principal, enabled bool) (Profile, error) {
	res, err := d.pool.Exec(ctx, "UPDATE users SET notifications=$3 WHERE id=$1 AND session_version=$2 AND enabled", actor.ID, actor.Version, enabled)
	if err != nil {
		return Profile{}, err
	}
	if res.RowsAffected() != 1 {
		return Profile{}, ErrDenied
	}
	return d.Profile(ctx, actor)
}

// Changing the password invalidates every existing session. The API can issue a
// fresh cookie only for this authenticated actor after the transaction commits.
func (d *DB) ChangePassword(ctx context.Context, actor Principal, current, next string) (int64, error) {
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx)
	var hash string
	err = tx.QueryRow(ctx, `SELECT password_hash FROM users WHERE id=$1 AND enabled AND session_version=$2 AND password_hash IS NOT NULL FOR UPDATE`, actor.ID, actor.Version).Scan(&hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrDenied
	}
	if err != nil {
		return 0, err
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(current)) != nil {
		return 0, ErrCurrentPassword
	}
	nextHash, err := bcrypt.GenerateFromPassword([]byte(next), bcrypt.DefaultCost)
	if err != nil {
		return 0, err
	}
	var version int64
	err = tx.QueryRow(ctx, `UPDATE users SET password_hash=$2,session_version=session_version+1 WHERE id=$1 RETURNING session_version`, actor.ID, string(nextHash)).Scan(&version)
	if err != nil {
		return 0, err
	}
	if err = tx.Commit(ctx); err != nil {
		return 0, err
	}
	return version, nil
}

// Retain the most recent 50 successful sign-ins only; avoid collecting IP addresses.
func (d *DB) RecordLogin(ctx context.Context, actor Principal, agent string) error {
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// Serialize per-account history writes and recheck the session version.
	var id int64
	err = tx.QueryRow(ctx, `SELECT id FROM users WHERE id=$1 AND enabled AND session_version=$2 FOR UPDATE`, actor.ID, actor.Version).Scan(&id)
	if err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, `INSERT INTO user_login_history(user_id,user_agent) VALUES($1,$2)`, id, agent); err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, `DELETE FROM user_login_history WHERE user_id=$1 AND id NOT IN
		(SELECT id FROM user_login_history WHERE user_id=$1 ORDER BY logged_at DESC,id DESC LIMIT 50)`, id); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (d *DB) LoginHistory(ctx context.Context, actor Principal) ([]LoginRecord, error) {
	records, err := collect(ctx, d.pool, `SELECT h.id,h.logged_at,h.user_agent FROM user_login_history h JOIN users u ON u.id=h.user_id
		WHERE h.user_id=$1 AND u.enabled AND u.session_version=$2 ORDER BY h.logged_at DESC,h.id DESC LIMIT 50`, func(row pgx.CollectableRow) (LoginRecord, error) {
		var r LoginRecord
		err := row.Scan(&r.ID, &r.LoggedAt, &r.UserAgent)
		return r, err
	}, actor.ID, actor.Version)
	if records == nil {
		records = []LoginRecord{}
	}
	return records, err
}
