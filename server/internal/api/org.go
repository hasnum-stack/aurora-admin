package api

import (
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/hasnum-stack/aurora-admin/server/internal/store"
)

var usernamePattern = regexp.MustCompile("^[a-z][a-z0-9._-]{2,39}$")

func resourceID(c *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id < 1 {
		fail(c, http.StatusBadRequest, "编号无效")
		return 0, false
	}
	return id, true
}

func cleanName(raw string) (string, bool) {
	name := strings.TrimSpace(raw)
	return name, name != "" && utf8.RuneCountInString(name) <= 60 && !strings.ContainsRune(name, 0)
}

func organization(r *gin.RouterGroup, db *store.DB) {
	r.GET("/departments", permit("departments.read", false), func(c *gin.Context) {
		result, err := db.Departments(c.Request.Context())
		respond(c, http.StatusOK, result, err)
	})
	saveDepartment := func(create bool) gin.HandlerFunc {
		return func(c *gin.Context) {
			var req struct {
				Name     string `json:"name"`
				ParentID *int64 `json:"parentId"`
				Position int    `json:"position"`
			}
			if !decode(c, &req) {
				return
			}
			name, valid := cleanName(req.Name)
			if !valid || req.Position < 0 || req.Position > 100000 || req.ParentID != nil && *req.ParentID < 1 {
				fail(c, http.StatusBadRequest, "请检查部门名称、上级和排序")
				return
			}
			var id int64
			status := http.StatusCreated
			if !create {
				var ok bool
				id, ok = resourceID(c)
				if !ok {
					return
				}
				status = http.StatusOK
			}
			result, err := db.SaveDepartment(c.Request.Context(), principal(c), store.Department{ID: id, Name: name, ParentID: req.ParentID, Position: req.Position})
			respond(c, status, result, err)
		}
	}
	r.POST("/departments", auditFailures(db, "departments", "create"), permit("departments.create", true), saveDepartment(true))
	r.PUT("/departments/:id", auditFailures(db, "departments", "update"), permit("departments.update", true), saveDepartment(false))
	r.DELETE("/departments/:id", auditFailures(db, "departments", "delete"), permit("departments.delete", true), func(c *gin.Context) {
		id, ok := resourceID(c)
		if !ok {
			return
		}
		if err := db.DeleteDepartment(c.Request.Context(), principal(c), id); err != nil {
			failure(c, err)
			return
		}
		c.Status(http.StatusNoContent)
	})

	r.GET("/roles", permit("roles.read", false), func(c *gin.Context) {
		list, err := db.Roles(c.Request.Context())
		respond(c, http.StatusOK, list, err)
	})
	r.GET("/permissions", permit("roles.read", false), func(c *gin.Context) {
		list, err := db.Permissions(c.Request.Context())
		respond(c, http.StatusOK, list, err)
	})
	saveRole := func(create bool) gin.HandlerFunc {
		return func(c *gin.Context) {
			var req struct {
				Name   string        `json:"name"`
				Note   string        `json:"note"`
				Grants []store.Grant `json:"grants"`
			}
			if !decode(c, &req) {
				return
			}
			name, valid := cleanName(req.Name)
			note := strings.TrimSpace(req.Note)
			if !valid || utf8.RuneCountInString(note) > 240 || strings.ContainsRune(note, 0) {
				fail(c, http.StatusBadRequest, "请检查角色名称或说明")
				return
			}
			var id int64
			status := http.StatusCreated
			if !create {
				var ok bool
				id, ok = resourceID(c)
				if !ok {
					return
				}
				status = http.StatusOK
			}
			if req.Grants == nil {
				req.Grants = []store.Grant{}
			}
			role, err := db.SaveRole(c.Request.Context(), principal(c), store.Role{ID: id, Name: name, Note: note, Grants: req.Grants})
			respond(c, status, role, err)
		}
	}
	r.POST("/roles", auditFailures(db, "roles", "create"), permit("roles.create", true), saveRole(true))
	r.PUT("/roles/:id", auditFailures(db, "roles", "update"), permit("roles.update", true), saveRole(false))
	r.DELETE("/roles/:id", auditFailures(db, "roles", "delete"), permit("roles.delete", true), func(c *gin.Context) {
		id, ok := resourceID(c)
		if !ok {
			return
		}
		if err := db.DeleteRole(c.Request.Context(), principal(c), id); err != nil {
			failure(c, err)
			return
		}
		c.Status(http.StatusNoContent)
	})

	r.GET("/users", permit("users.read", false), func(c *gin.Context) {
		list, err := db.Users(c.Request.Context())
		respond(c, http.StatusOK, list, err)
	})
	saveUser := func(create bool) gin.HandlerFunc {
		return func(c *gin.Context) {
			var req store.UserInput
			if !decode(c, &req) {
				return
			}
			name, valid := cleanName(req.Name)
			req.Name = name
			req.Username = store.CanonicalUsername(req.Username)
			if !valid || !usernamePattern.MatchString(req.Username) || req.DepartmentID < 1 || len(req.RoleIDs) > 100 {
				fail(c, http.StatusBadRequest, "请检查姓名、账号、所属部门和角色")
				return
			}
			if req.Password != "" || create {
				if len(req.Password) < 10 || len(req.Password) > 72 || strings.ContainsRune(req.Password, 0) {
					fail(c, http.StatusBadRequest, "新密码须为 10 至 72 字节")
					return
				}
			}
			var id int64
			status := http.StatusCreated
			if !create {
				var ok bool
				id, ok = resourceID(c)
				if !ok {
					return
				}
				status = http.StatusOK
			}
			if req.RoleIDs == nil {
				req.RoleIDs = []int64{}
			}
			user, err := db.SaveUser(c.Request.Context(), principal(c), id, req)
			respond(c, status, user, err)
		}
	}
	r.POST("/users", auditFailures(db, "users", "create"), permit("users.create", true), saveUser(true))
	r.PUT("/users/:id", auditFailures(db, "users", "update"), permit("users.update", true), saveUser(false))
}
