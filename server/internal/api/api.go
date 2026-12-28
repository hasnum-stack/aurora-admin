package api

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"aurora/internal/store"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func New(db *store.DB, sessionKey []byte) *gin.Engine {
	r := gin.New()
	// Do not trust arbitrary client IP headers. Nginx / API are loopback-only.
	_ = r.SetTrustedProxies(nil)
	r.Use(gin.Recovery())
	r.HandleMethodNotAllowed = true
	r.NoRoute(func(c *gin.Context) { fail(c, http.StatusNotFound, "未找到接口") })
	r.NoMethod(func(c *gin.Context) { fail(c, http.StatusMethodNotAllowed, "不支持此请求方法") })

	group := r.Group("/api")
	group.Use(func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		c.Header("X-Content-Type-Options", "nosniff")
		if c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead {
			site := c.GetHeader("Sec-Fetch-Site")
			if site != "" && site != "same-origin" && site != "none" {
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"message": "只允许同源修改"})
				return
			}
		}
		ctx, cancel := context.WithTimeout(c.Request.Context(), 8*time.Second)
		defer cancel()
		c.Request = c.Request.WithContext(ctx)
		c.Next()
	})
	group.GET("/health", func(c *gin.Context) {
		if db.Ping(c.Request.Context()) != nil {
			fail(c, http.StatusServiceUnavailable, "数据库尚未就绪")
			return
		}
		c.JSON(http.StatusOK, gin.H{"status": "ok", "mode": "demo"})
	})
	session := sessions{db: db, key: sessionKey}
	group.POST("/login", session.login)
	group.POST("/logout", session.logout)

	protected := group.Group("", session.authenticated)
	protected.GET("/session", func(c *gin.Context) { c.JSON(http.StatusOK, principal(c)) })
	appearance(protected, db)
	workbench(protected, db)
	profile(protected, db, session)
	auditLogs(protected, db)
	applications(protected, db)
	listProjects := func(op string) gin.HandlerFunc {
		return func(c *gin.Context) {
			f := store.ProjectQuery{Q: strings.TrimSpace(c.Query("q")), Status: c.Query("status"), Team: c.Query("team")}
			if raw := c.Query("departmentId"); raw != "" {
				departmentID, err := strconv.ParseInt(raw, 10, 64)
				if err != nil || departmentID < 1 {
					fail(c, http.StatusBadRequest, "无效的部门筛选")
					return
				}
				f.DepartmentID = departmentID
			}
			if utf8.RuneCountInString(f.Q) > 160 || utf8.RuneCountInString(f.Team) > 60 || (f.Status != "" && !validStatus(f.Status)) {
				fail(c, http.StatusBadRequest, "筛选参数无效")
				return
			}
			list, err := db.Projects(c.Request.Context(), principal(c).ID, op, f)
			respond(c, http.StatusOK, list, err)
		}
	}
	protected.GET("/projects", permit("projects.read", false), listProjects("projects.read"))
	protected.GET("/projects/export", permit("projects.export", false), listProjects("projects.export"))
	protected.GET("/projects/options", permit("projects.read", false), func(c *gin.Context) {
		options, err := db.Options(c.Request.Context())
		respond(c, http.StatusOK, options, err)
	})
	protected.GET("/projects/:id", permit("projects.read", false), func(c *gin.Context) {
		project, err := db.Project(c.Request.Context(), principal(c).ID, c.Param("id"))
		respond(c, http.StatusOK, project, err)
	})
	protected.GET("/team", permit("team.read", false), func(c *gin.Context) {
		list, err := db.Members(c.Request.Context())
		respond(c, http.StatusOK, list, err)
	})
	protected.GET("/activity", permit("activity.read", false), func(c *gin.Context) {
		list, err := db.Activity(c.Request.Context(), principal(c).ID)
		respond(c, http.StatusOK, list, err)
	})
	protected.GET("/trend", permit("projects.read", false), func(c *gin.Context) {
		days, _ := strconv.Atoi(c.DefaultQuery("days", "7"))
		if days != 7 && days != 30 {
			fail(c, http.StatusBadRequest, "仅支持 7 或 30 天")
			return
		}
		points, err := db.Trend(c.Request.Context(), principal(c).ID, days)
		respond(c, http.StatusOK, points, err)
	})
	save := func(status int) gin.HandlerFunc {
		return func(c *gin.Context) {
			var input store.ProjectInput
			if !decode(c, &input) {
				return
			}
			if message := normalize(&input); message != "" {
				fail(c, http.StatusBadRequest, message)
				return
			}
			project, err := db.Save(c.Request.Context(), principal(c), c.Param("id"), input)
			respond(c, status, project, err)
		}
	}
	protected.POST("/projects", auditFailures(db, "projects", "create"), permit("projects.create", false), save(http.StatusCreated))
	protected.PUT("/projects/:id", auditFailures(db, "projects", "update"), permit("projects.update", false), save(http.StatusOK))
	protected.DELETE("/projects/:id", auditFailures(db, "projects", "delete"), permit("projects.delete", false), func(c *gin.Context) {
		if err := db.Delete(c.Request.Context(), principal(c), c.Param("id")); err != nil {
			failure(c, err)
			return
		}
		c.Status(http.StatusNoContent)
	})
	organization(protected, db)
	return r
}

func validStatus(status string) bool {
	switch status {
	case "进行中", "已完成", "待启动", "已暂停":
		return true
	}
	return false
}

func normalize(input *store.ProjectInput) string {
	name, valid := cleanName(input.Name)
	input.Name = name
	if !valid || input.OwnerID < 1 || input.DepartmentID < 1 {
		return "请检查项目名称、负责人和所属部门"
	}
	if !validStatus(input.Status) || input.Progress < 0 || input.Progress > 100 {
		return "状态或进度无效"
	}
	if input.Status == "已完成" && input.Progress != 100 || input.Status == "待启动" && input.Progress != 0 {
		return "状态与进度不一致"
	}
	if date, err := time.Parse("2006-01-02", input.Deadline); err != nil || date.Year() < 1 || date.Format("2006-01-02") != input.Deadline {
		return "截止日期应为 YYYY-MM-DD"
	}
	return ""
}

func decode(c *gin.Context, into any) bool {
	return decodeWithLimit(c, into, 16<<10)
}

func decodeWithLimit(c *gin.Context, into any, limit int64) bool {
	contentType, _, _ := mime.ParseMediaType(c.GetHeader("Content-Type"))
	if contentType != "application/json" {
		fail(c, http.StatusUnsupportedMediaType, "请发送 JSON")
		return false
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, limit)
	decoder := json.NewDecoder(c.Request.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(into); err != nil {
		var max *http.MaxBytesError
		if errors.As(err, &max) {
			fail(c, http.StatusRequestEntityTooLarge, "请求内容过大")
		} else {
			fail(c, http.StatusBadRequest, "无效的 JSON")
		}
		return false
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		var max *http.MaxBytesError
		if errors.As(err, &max) {
			fail(c, http.StatusRequestEntityTooLarge, "请求内容过大")
		} else {
			fail(c, http.StatusBadRequest, "只允许一个 JSON 对象")
		}
		return false
	}
	return true
}

func fail(c *gin.Context, status int, message string) {
	c.JSON(status, gin.H{"message": message})
}

func respond[T any](c *gin.Context, status int, data T, err error) {
	if err != nil {
		failure(c, err)
		return
	}
	c.JSON(status, data)
}

func failure(c *gin.Context, err error) {
	if errors.Is(err, pgx.ErrNoRows) {
		fail(c, http.StatusNotFound, "记录不存在或不在数据范围内")
		return
	}
	for _, e := range []error{store.ErrDepartmentCycle, store.ErrDepartmentUsed, store.ErrRoleUsed, store.ErrProtectedRole, store.ErrLastAdmin, store.ErrDuplicate, store.ErrAppConflict} {
		if errors.Is(err, e) {
			fail(c, http.StatusConflict, e.Error())
			return
		}
	}
	if errors.Is(err, store.ErrDenied) {
		fail(c, http.StatusForbidden, err.Error())
		return
	}
	if errors.Is(err, store.ErrInvalid) {
		fail(c, http.StatusBadRequest, err.Error())
		return
	}
	var pgError *pgconn.PgError
	if errors.As(err, &pgError) {
		switch pgError.Code {
		case "23503":
			fail(c, http.StatusUnprocessableEntity, "关联记录不存在或仍在使用")
			return
		case "23505":
			fail(c, http.StatusConflict, store.ErrDuplicate.Error())
			return
		case "23514", "22007", "22008", "22021":
			fail(c, http.StatusBadRequest, "项目字段不符合要求")
			return
		}
	}
	if errors.Is(err, context.DeadlineExceeded) {
		fail(c, http.StatusServiceUnavailable, "数据库响应超时")
		return
	}
	slog.Error("request could not be completed", "method", c.Request.Method, "route", c.FullPath())
	fail(c, http.StatusInternalServerError, "服务暂时不可用")
}
