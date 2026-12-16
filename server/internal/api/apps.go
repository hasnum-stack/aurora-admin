package api

import (
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/hasnum-stack/aurora-admin/server/internal/store"
)

const appBodyLimit = 128 << 10

func permitAppAdmin(c *gin.Context) {
	if !principal(c).SecurityAdmin {
		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"message": "仅系统管理员可管理应用"})
		return
	}
	c.Next()
}

func applications(r *gin.RouterGroup, db *store.DB) {
	r.GET("/apps", func(c *gin.Context) {
		catalog, err := db.Apps(c.Request.Context(), principal(c))
		respond(c, http.StatusOK, catalog, err)
	})
	r.POST("/apps", auditFailures(db, "apps", "create"), permitAppAdmin, func(c *gin.Context) {
		var req store.AppInput
		if !decodeWithLimit(c, &req, appBodyLimit) {
			return
		}
		if req.Revision != 0 {
			fail(c, http.StatusBadRequest, "新建应用不能指定版本")
			return
		}
		a, err := db.CreateApp(c.Request.Context(), principal(c), req)
		respond(c, http.StatusCreated, a, err)
	})
	r.GET("/apps/:id", func(c *gin.Context) {
		id, ok := resourceID(c)
		if !ok {
			return
		}
		a, err := db.App(c.Request.Context(), principal(c), id)
		respond(c, http.StatusOK, a, err)
	})
	r.PUT("/apps/:id", auditFailures(db, "apps", "update"), permitAppAdmin, func(c *gin.Context) {
		id, ok := resourceID(c)
		var req store.AppInput
		if !ok || !decodeWithLimit(c, &req, appBodyLimit) || !appRevision(c, req.Revision) {
			return
		}
		a, err := db.UpdateApp(c.Request.Context(), principal(c), id, req)
		respond(c, http.StatusOK, a, err)
	})
	r.POST("/apps/:id/publish", auditFailures(db, "apps", "publish"), permitAppAdmin, func(c *gin.Context) {
		id, ok := resourceID(c)
		var req struct {
			Revision int64 `json:"revision"`
		}
		if !ok || !decode(c, &req) || !appRevision(c, req.Revision) {
			return
		}
		a, err := db.PublishApp(c.Request.Context(), principal(c), id, req.Revision)
		respond(c, http.StatusOK, a, err)
	})
	r.PUT("/apps/:id/grants", auditFailures(db, "apps", "grant"), permitAppAdmin, func(c *gin.Context) {
		id, ok := resourceID(c)
		var req struct {
			Revision int64            `json:"revision"`
			Grants   []store.AppGrant `json:"grants"`
		}
		if !ok || !decode(c, &req) || !appRevision(c, req.Revision) {
			return
		}
		a, err := db.GrantApp(c.Request.Context(), principal(c), id, req.Revision, req.Grants)
		respond(c, http.StatusOK, a, err)
	})
	r.PUT("/app-menu", auditFailures(db, "app_menu", "update"), permitAppAdmin, func(c *gin.Context) {
		var req struct {
			MenuRevision int64               `json:"menuRevision"`
			Menu         []store.AppMenuNode `json:"menu"`
		}
		if !decodeWithLimit(c, &req, appBodyLimit) || !appRevision(c, req.MenuRevision) {
			return
		}
		catalog, err := db.SaveAppMenu(c.Request.Context(), principal(c), req.MenuRevision, req.Menu)
		respond(c, http.StatusOK, catalog, err)
	})
	appRecords(r, db)
}

func appRecords(r *gin.RouterGroup, db *store.DB) {
	r.GET("/apps/:id/records", func(c *gin.Context) {
		id, ok := resourceID(c)
		if !ok {
			return
		}
		q, page, limit, ok := appRecordQuery(c.Request.URL.RawQuery)
		if !ok {
			fail(c, http.StatusBadRequest, "请检查搜索词、页码和每页条数")
			return
		}
		rows, err := db.FormRecords(c.Request.Context(), principal(c), id, q, page, limit)
		respond(c, http.StatusOK, rows, err)
	})
	r.GET("/apps/:id/records/:recordId", func(c *gin.Context) {
		id, ok := resourceID(c)
		if !ok {
			return
		}
		recordID, ok := appRecordID(c)
		if !ok {
			return
		}
		row, err := db.FormRecord(c.Request.Context(), principal(c), id, recordID)
		respond(c, http.StatusOK, row, err)
	})
	saveRecord := func(status int) gin.HandlerFunc {
		return func(c *gin.Context) {
			id, ok := resourceID(c)
			if !ok {
				return
			}
			var recordID int64
			if status != http.StatusCreated {
				recordID, ok = appRecordID(c)
				if !ok {
					return
				}
			}
			var req store.RecordInput
			if !decodeWithLimit(c, &req, appBodyLimit) {
				return
			}
			if req.Version < 1 || recordID == 0 && req.Revision != 0 || recordID != 0 && req.Revision < 1 {
				fail(c, http.StatusBadRequest, "表单版本或记录版本无效")
				return
			}
			row, err := db.SaveFormRecord(c.Request.Context(), principal(c), id, recordID, req)
			respond(c, status, row, err)
		}
	}
	r.POST("/apps/:id/records", auditFailures(db, "app_records", "create"), saveRecord(http.StatusCreated))
	r.PUT("/apps/:id/records/:recordId", auditFailures(db, "app_records", "update"), saveRecord(http.StatusOK))
}

func appRevision(c *gin.Context, revision int64) bool {
	if revision < 1 {
		fail(c, http.StatusBadRequest, "请提供有效的修改版本")
		return false
	}
	return true
}

func appRecordID(c *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(c.Param("recordId"), 10, 64)
	if err != nil || id < 1 {
		fail(c, http.StatusBadRequest, "记录编号无效")
		return 0, false
	}
	return id, true
}

func appRecordQuery(raw string) (keyword string, page, size int, ok bool) {
	q, err := url.ParseQuery(raw)
	if err != nil {
		return
	}
	for key, vs := range q {
		if len(vs) != 1 || (key != "q" && key != "page" && key != "pageSize") {
			return
		}
	}
	keyword, page, size = strings.TrimSpace(q.Get("q")), 1, 20
	if !utf8.ValidString(keyword) || utf8.RuneCountInString(keyword) > 160 || strings.ContainsRune(keyword, 0) {
		return
	}
	if q.Has("page") {
		page, err = strconv.Atoi(q.Get("page"))
		if err != nil || page < 1 || page > 100000 {
			return
		}
	}
	if q.Has("pageSize") {
		size, err = strconv.Atoi(q.Get("pageSize"))
		if err != nil || size < 1 || size > 100 {
			return
		}
	}
	return keyword, page, size, true
}
