package api

import (
	"context"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/hasnum-stack/aurora-admin/server/internal/store"
)

func parseAuditFilter(query url.Values, now time.Time) (store.AuditFilter, bool) {
	now = now.UTC()
	f := store.AuditFilter{
		Keyword: strings.TrimSpace(query.Get("keyword")), Module: query.Get("module"),
		Action: query.Get("action"), Result: query.Get("result"),
		TodayStart: now.Truncate(24 * time.Hour), Page: 1, PageSize: 20,
	}
	for key, values := range query {
		if !slices.Contains([]string{"keyword", "module", "action", "result", "from", "to", "todayStart", "page", "pageSize"}, key) ||
			len(values) != 1 {
			return f, false
		}
	}
	if len(f.Keyword) > 640 || !utf8.ValidString(f.Keyword) || utf8.RuneCountInString(f.Keyword) > 160 || strings.ContainsRune(f.Keyword, 0) ||
		!slices.Contains([]string{"", "projects", "departments", "users", "roles", "apps", "app_menu", "app_records"}, f.Module) ||
		!slices.Contains([]string{"", "create", "update", "delete", "disable", "enable", "publish", "grant"}, f.Action) ||
		!slices.Contains([]string{"", "success", "failure"}, f.Result) {
		return f, false
	}
	if query.Has("page") {
		n, err := strconv.Atoi(query.Get("page"))
		if err != nil || n < 1 || n > 100000 {
			return f, false
		}
		f.Page = n
	}
	if query.Has("pageSize") {
		n, err := strconv.Atoi(query.Get("pageSize"))
		if err != nil || n < 1 || n > 100 {
			return f, false
		}
		f.PageSize = n
	}
	readTime := func(key string) (*time.Time, bool) {
		raw := query.Get(key)
		if raw == "" {
			return nil, true
		}
		t, err := time.Parse(time.RFC3339, raw)
		if err != nil || t.Year() < 1 {
			return nil, false
		}
		t = t.UTC()
		return &t, true
	}
	var ok bool
	if f.From, ok = readTime("from"); !ok {
		return f, false
	}
	if f.To, ok = readTime("to"); !ok || f.From != nil && f.To != nil && !f.From.Before(*f.To) {
		return f, false
	}
	today, ok := readTime("todayStart")
	if !ok || today != nil && (today.After(now) || today.Before(now.Add(-48*time.Hour))) {
		return f, false
	}
	if today != nil {
		f.TodayStart = *today
	}
	return f, true
}

func auditLogs(r *gin.RouterGroup, db *store.DB) {
	r.GET("/audit-logs", permit("audit.read", false), func(c *gin.Context) {
		query, err := url.ParseQuery(c.Request.URL.RawQuery)
		params, valid := parseAuditFilter(query, time.Now())
		if err != nil || !valid {
			fail(c, http.StatusBadRequest, "请检查审计筛选条件、页码和时间范围")
			return
		}
		logs, err := db.AuditLogs(c.Request.Context(), principal(c), params)
		respond(c, http.StatusOK, logs, err)
	})
}

// Register only on authenticated business mutation routes. No GET or appearance operation goes here.
func auditFailures(db *store.DB, module, action string) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()
		status := c.Writer.Status()
		switch status {
		case 400, 403, 404, 409, 413, 415, 422, 500, 503:
			// The business transaction is already rolled back; failures are separate and best-effort.
			ctx, cancel := context.WithTimeout(context.WithoutCancel(c.Request.Context()), time.Second)
			defer cancel()
			_ = db.RecordAuditFailure(ctx, principal(c), module, action, status)
		}
	}
}
