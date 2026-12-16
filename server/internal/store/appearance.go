package store

import "context"

type ThemeTokens struct {
	ColorPrimary string `json:"colorPrimary"`
}

type Appearance struct {
	ThemeBackgroundID string      `json:"themeBackgroundId"`
	BackgroundOpacity float64     `json:"backgroundOpacity"`
	Theme             ThemeTokens `json:"theme"`
}

const currentAppearanceUser = "id=$1 AND session_version=$2 AND enabled AND password_hash IS NOT NULL"

func (d *DB) Appearance(ctx context.Context, actor Principal) (Appearance, error) {
	var value Appearance
	err := d.pool.QueryRow(ctx, "SELECT appearance FROM users WHERE "+currentAppearanceUser, actor.ID, actor.Version).Scan(&value)
	return value, err
}

func (d *DB) SaveAppearance(ctx context.Context, actor Principal, value Appearance) (Appearance, error) {
	var saved Appearance
	// Recheck the session and enabled flag in the UPDATE itself, not only in middleware.
	// PostgreSQL rechecks the predicate after concurrent updates to this same row.
	err := d.pool.QueryRow(ctx, "UPDATE users SET appearance=$3::jsonb WHERE "+currentAppearanceUser+" RETURNING appearance",
		actor.ID, actor.Version, value).Scan(&saved)
	return saved, err
}
