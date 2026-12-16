package api

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/hasnum-stack/aurora-admin/server/internal/store"
	"github.com/jackc/pgx/v5"
)

var themePrimary = map[string]string{
	"aurora": "#3E63EC",
	"ocean":  "#0D9488",
	"forest": "#2E7D52",
	"nebula": "#7856D8",
	"amber":  "#C76A18",
}

// Parse exactly the keys in the contract. Unmarshaling directly into a struct
// is case-insensitive; unmarshaling into a map would silently accept duplicate keys.
func appearanceObject(data []byte, fields ...string) (map[string]json.RawMessage, bool) {
	decoder := json.NewDecoder(bytes.NewReader(data))
	if token, err := decoder.Token(); err != nil || token != json.Delim('{') {
		return nil, false
	}
	values := make(map[string]json.RawMessage, len(fields))
	for _, field := range fields {
		values[field] = nil
	}
	for decoder.More() {
		token, err := decoder.Token()
		key, isString := token.(string)
		value, known := values[key]
		if err != nil || !isString || !known || value != nil {
			return nil, false
		}
		if err := decoder.Decode(&value); err != nil {
			return nil, false
		}
		values[key] = value
	}
	if token, err := decoder.Token(); err != nil || token != json.Delim('}') {
		return nil, false
	}
	for _, value := range values {
		if value == nil {
			return nil, false
		}
	}
	return values, true
}

func appearanceInput(data json.RawMessage) (store.Appearance, bool) {
	var value store.Appearance
	fields, ok := appearanceObject(data, "themeBackgroundId", "backgroundOpacity", "theme")
	if !ok {
		return value, false
	}
	tokens, ok := appearanceObject(fields["theme"], "colorPrimary")
	if !ok {
		return value, false
	}
	var opacity *float64
	if json.Unmarshal(fields["themeBackgroundId"], &value.ThemeBackgroundID) != nil ||
		json.Unmarshal(fields["backgroundOpacity"], &opacity) != nil ||
		json.Unmarshal(tokens["colorPrimary"], &value.Theme.ColorPrimary) != nil ||
		opacity == nil || *opacity < 0 || *opacity > 0.30 {
		return value, false
	}
	primary, valid := themePrimary[value.ThemeBackgroundID]
	if !valid || value.Theme.ColorPrimary != primary {
		return value, false
	}
	value.BackgroundOpacity = *opacity
	return value, true
}

func appearance(r *gin.RouterGroup, db *store.DB) {
	send := func(c *gin.Context, value store.Appearance, err error) {
		if errors.Is(err, pgx.ErrNoRows) {
			fail(c, http.StatusUnauthorized, "请重新登录开发环境")
			return
		}
		respond(c, http.StatusOK, value, err)
	}
	r.GET("/appearance", func(c *gin.Context) {
		value, err := db.Appearance(c.Request.Context(), principal(c))
		send(c, value, err)
	})
	r.PUT("/appearance", func(c *gin.Context) {
		var raw json.RawMessage
		if !decode(c, &raw) {
			return
		}
		value, ok := appearanceInput(raw)
		if !ok {
			fail(c, http.StatusBadRequest, "请选择有效的主题与颜色搭配，背景透明度须在 0 至 0.30 之间")
			return
		}
		saved, err := db.SaveAppearance(c.Request.Context(), principal(c), value)
		send(c, saved, err)
	})
}
