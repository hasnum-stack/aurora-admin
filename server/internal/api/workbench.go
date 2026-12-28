package api

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"aurora/internal/store"
	"github.com/gin-gonic/gin"
)

var workbenchShortcuts = map[string]string{
	"list": "menu.projects", "apps": "", "team": "menu.team", "dashboard": "menu.dashboard",
	"activity": "menu.activity", "audit": "audit.read", "settings": "menu.settings",
}

func normalizeTodo(input *store.WorkbenchTodoInput) bool {
	input.Title = strings.TrimSpace(input.Title)
	n := utf8.RuneCountInString(input.Title)
	if n < 1 || n > 160 || strings.ContainsRune(input.Title, 0) {
		return false
	}
	switch input.Status {
	case "pending", "active", "done":
	default:
		return false
	}
	if input.DueDate != nil {
		date, err := time.Parse("2006-01-02", *input.DueDate)
		if err != nil || date.Year() < 1 || date.Format("2006-01-02") != *input.DueDate {
			return false
		}
	}
	return true
}

func workbench(r *gin.RouterGroup, db *store.DB) {
	r.GET("/workbench", func(c *gin.Context) {
		out, err := db.Workbench(c.Request.Context(), principal(c))
		// A stored shortcut may become inaccessible after a role change.
		if out.Shortcuts != nil {
			allowed := []string{}
			p := principal(c)
			for _, key := range out.Shortcuts {
				if perm, ok := workbenchShortcuts[key]; ok && (perm == "" || p.Can(perm)) {
					allowed = append(allowed, key)
				}
			}
			out.Shortcuts = allowed
		}
		respond(c, http.StatusOK, out, err)
	})
	save := func(c *gin.Context, id int64, status int) {
		var input store.WorkbenchTodoInput
		if !decode(c, &input) {
			return
		}
		if !normalizeTodo(&input) {
			fail(c, http.StatusBadRequest, "请填写有效的任务名称、状态和截止日期")
			return
		}
		t, err := db.SaveWorkbenchTodo(c.Request.Context(), principal(c), id, input)
		if errors.Is(err, store.ErrTodoLimit) {
			fail(c, http.StatusConflict, err.Error())
			return
		}
		respond(c, status, t, err)
	}
	readID := func(c *gin.Context) (int64, bool) {
		id, err := strconv.ParseInt(c.Param("id"), 10, 64)
		if err != nil || id < 1 {
			fail(c, http.StatusBadRequest, "任务编号无效")
			return 0, false
		}
		return id, true
	}
	r.POST("/workbench/todos", func(c *gin.Context) { save(c, 0, http.StatusCreated) })
	r.PUT("/workbench/todos/:id", func(c *gin.Context) {
		if id, ok := readID(c); ok {
			save(c, id, http.StatusOK)
		}
	})
	r.DELETE("/workbench/todos/:id", func(c *gin.Context) {
		id, ok := readID(c)
		if !ok {
			return
		}
		if err := db.DeleteWorkbenchTodo(c.Request.Context(), principal(c), id); err != nil {
			failure(c, err)
			return
		}
		c.Status(http.StatusNoContent)
	})
	r.PUT("/workbench/shortcuts", func(c *gin.Context) {
		var input struct {
			Shortcuts []string `json:"shortcuts"`
		}
		if !decode(c, &input) {
			return
		}
		if input.Shortcuts == nil || len(input.Shortcuts) > 8 {
			fail(c, http.StatusBadRequest, "快捷入口无效")
			return
		}
		seen := map[string]bool{}
		p := principal(c)
		for _, key := range input.Shortcuts {
			perm, ok := workbenchShortcuts[key]
			if !ok || seen[key] || (perm != "" && !p.Can(perm)) {
				fail(c, http.StatusBadRequest, "快捷入口无效或无权访问")
				return
			}
			seen[key] = true
		}
		if err := db.SaveWorkbenchShortcuts(c.Request.Context(), p, input.Shortcuts); err != nil {
			failure(c, err)
			return
		}
		c.JSON(http.StatusOK, input)
	})
}
