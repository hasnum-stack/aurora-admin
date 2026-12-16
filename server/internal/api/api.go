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

	"github.com/gin-gonic/gin"
	"github.com/hasnum-stack/aurora-admin/server/internal/store"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type repository interface {
	Ping(context.Context) error
	Projects(context.Context, store.ProjectQuery) ([]store.Project, error)
	Project(context.Context, string) (store.Project, error)
	Save(context.Context, string, store.ProjectInput) (store.Project, error)
	Delete(context.Context, string) error
	Members(context.Context) ([]store.Member, error)
	Activity(context.Context) ([]store.Activity, error)
	Trend(context.Context, int) ([]store.TrendPoint, error)
}

func New(db repository, sessionKey []byte) *gin.Engine {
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
	session := sessions{key: sessionKey}
	group.POST("/login", session.login)
	group.POST("/logout", session.logout)

	read := group.Group("", session.require(false))
	read.GET("/projects", func(c *gin.Context) {
		f := store.ProjectQuery{Q: strings.TrimSpace(c.Query("q")), Status: c.Query("status"), Team: c.Query("team")}
		if utf8.RuneCountInString(f.Q) > 160 || utf8.RuneCountInString(f.Team) > 60 || (f.Status != "" && !validStatus(f.Status)) {
			fail(c, http.StatusBadRequest, "筛选参数无效")
			return
		}
		list, err := db.Projects(c.Request.Context(), f)
		respond(c, http.StatusOK, list, err)
	})
	read.GET("/projects/:id", func(c *gin.Context) {
		project, err := db.Project(c.Request.Context(), c.Param("id"))
		respond(c, http.StatusOK, project, err)
	})
	read.GET("/team", func(c *gin.Context) {
		list, err := db.Members(c.Request.Context())
		respond(c, http.StatusOK, list, err)
	})
	read.GET("/activity", func(c *gin.Context) {
		list, err := db.Activity(c.Request.Context())
		respond(c, http.StatusOK, list, err)
	})
	read.GET("/trend", func(c *gin.Context) {
		days, _ := strconv.Atoi(c.DefaultQuery("days", "7"))
		if days != 7 && days != 30 {
			fail(c, http.StatusBadRequest, "仅支持 7 或 30 天")
			return
		}
		list, err := db.Trend(c.Request.Context(), days)
		respond(c, http.StatusOK, list, err)
	})

	write := group.Group("", session.require(true))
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
			project, err := db.Save(c.Request.Context(), c.Param("id"), input)
			respond(c, status, project, err)
		}
	}
	write.POST("/projects", save(http.StatusCreated))
	write.PUT("/projects/:id", save(http.StatusOK))
	write.DELETE("/projects/:id", func(c *gin.Context) {
		if err := db.Delete(c.Request.Context(), c.Param("id")); err != nil {
			failure(c, err)
			return
		}
		c.Status(http.StatusNoContent)
	})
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
	input.Name = strings.TrimSpace(input.Name)
	input.Owner = strings.TrimSpace(input.Owner)
	input.Team = strings.TrimSpace(input.Team)
	for _, field := range []string{input.Name, input.Owner, input.Team} {
		if field == "" || strings.ContainsRune(field, 0) || utf8.RuneCountInString(field) > 60 {
			return "名称、负责人和部门不能为空或超过 60 个字符"
		}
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
	contentType, _, _ := mime.ParseMediaType(c.GetHeader("Content-Type"))
	if contentType != "application/json" {
		fail(c, http.StatusUnsupportedMediaType, "请发送 JSON")
		return false
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 16<<10)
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
		fail(c, http.StatusBadRequest, "只允许一个 JSON 对象")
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
		fail(c, http.StatusNotFound, "项目不存在")
		return
	}
	var pgError *pgconn.PgError
	if errors.As(err, &pgError) {
		switch pgError.Code {
		case "23503":
			fail(c, http.StatusUnprocessableEntity, "负责人不存在")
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
