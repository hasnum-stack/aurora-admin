package api

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"aurora/internal/store"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
)

func TestWorkbenchTodoInput(t *testing.T) {
	valid := "2028-02-29"
	input := store.WorkbenchTodoInput{Title: " 待办 ", Status: "pending", DueDate: &valid}
	if !normalizeTodo(&input) || input.Title != "待办" {
		t.Fatalf("valid input rejected: %#v", input)
	}
	badDate := "2027-02-29"
	for _, input := range []store.WorkbenchTodoInput{
		{Title: " ", Status: "pending"},
		{Title: "x", Status: "unknown"},
		{Title: "a\x00", Status: "active"},
		{Title: strings.Repeat("中", 161), Status: "pending"},
		{Title: "a", Status: "done", DueDate: &badDate},
	} {
		if normalizeTodo(&input) {
			t.Fatalf("accepted invalid input: %#v", input)
		}
	}
}

func TestWorkbenchPostgres(t *testing.T) {
	dsn := os.Getenv("AURORA_TEST_DSN")
	if dsn == "" {
		t.Skip("set AURORA_TEST_DSN to a disposable PostgreSQL database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	base, err := pgx.Connect(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer base.Close(ctx)
	schema := fmt.Sprintf("aurora_workbench_test_%d", time.Now().UnixNano())
	if _, err = base.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	defer base.Exec(context.Background(), "DROP SCHEMA "+schema+" CASCADE")
	if strings.HasPrefix(dsn, "postgres") {
		u, err := url.Parse(dsn)
		if err != nil {
			t.Fatal(err)
		}
		q := u.Query()
		q.Set("search_path", schema)
		u.RawQuery = q.Encode()
		dsn = u.String()
	} else {
		dsn += " search_path=" + schema
	}
	db, err := store.Open(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	if err = db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	gin.SetMode(gin.TestMode)
	server := httptest.NewServer(New(db, bytes.Repeat([]byte{33}, 32)))
	defer server.Close()
	client := func() *http.Client {
		jar, err := cookiejar.New(nil)
		if err != nil {
			t.Fatal(err)
		}
		return &http.Client{Jar: jar, Timeout: 6 * time.Second}
	}
	do := func(c *http.Client, method, path string, input, out any, want int) {
		t.Helper()
		var payload []byte
		if input != nil {
			payload, err = json.Marshal(input)
			if err != nil {
				t.Fatal(err)
			}
		}
		req, err := http.NewRequest(method, server.URL+"/api/"+path, bytes.NewReader(payload))
		if err != nil {
			t.Fatal(err)
		}
		if input != nil {
			req.Header.Set("Content-Type", "application/json")
		}
		resp, err := c.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if resp.StatusCode != want {
			var got any
			_ = json.NewDecoder(resp.Body).Decode(&got)
			t.Fatalf("%s %s got %d wanted %d: %v", method, path, resp.StatusCode, want, got)
		}
		if out != nil {
			if err = json.NewDecoder(resp.Body).Decode(out); err != nil {
				t.Fatal(err)
			}
		}
	}
	admin, viewer, guest := client(), client(), client()
	do(guest, "GET", "workbench", nil, nil, 401)
	do(guest, "POST", "workbench/todos", map[string]string{"title": "x", "status": "pending"}, nil, 401)
	do(admin, "POST", "login", map[string]string{"username": "admin", "password": store.DemoAdminPassword}, nil, 200)
	do(viewer, "POST", "login", map[string]string{"username": "viewer", "password": store.DemoViewerPassword}, nil, 200)
	var a, v store.WorkbenchState
	do(admin, "GET", "workbench", nil, &a, 200)
	if a.Todos == nil || len(a.Todos) != 0 || a.Shortcuts != nil {
		t.Fatalf("expected empty real workspace: %#v", a)
	}
	due := "2028-02-29"
	input := store.WorkbenchTodoInput{Title: "个人待办", Status: "active", DueDate: &due}
	var todo store.WorkbenchTodo
	do(viewer, "POST", "workbench/todos", input, &todo, 201)
	if todo.ID < 1 || todo.DueDate == nil || *todo.DueDate != due || todo.CompletedAt != nil {
		t.Fatalf("unexpected todo: %#v", todo)
	}
	path := fmt.Sprintf("workbench/todos/%d", todo.ID)
	do(admin, "GET", "workbench", nil, &a, 200)
	if len(a.Todos) != 0 {
		t.Fatal("admin received another user's todo")
	}
	do(admin, "PUT", path, input, nil, 404)
	do(admin, "DELETE", path, nil, nil, 404)
	do(viewer, "PUT", path, map[string]any{"title": "bad", "status": "done", "dueDate": nil, "userId": 1}, nil, 400)
	input.Status = "done"
	do(viewer, "PUT", path, input, &todo, 200)
	if todo.CompletedAt == nil {
		t.Fatal("missing completion timestamp")
	}
	completed := *todo.CompletedAt
	input.Title = "更新后的待办"
	do(viewer, "PUT", path, input, &todo, 200)
	if todo.CompletedAt == nil || !todo.CompletedAt.Equal(completed) {
		t.Fatal("editing changed completion timestamp")
	}
	input.Status = "pending"
	input.DueDate = nil
	do(viewer, "PUT", path, input, &todo, 200)
	if todo.CompletedAt != nil || todo.DueDate != nil {
		t.Fatal("reopening did not clear completion and due date")
	}
	do(viewer, "GET", "workbench", nil, &v, 200)
	if len(v.Todos) != 1 || v.Todos[0].Title != input.Title {
		t.Fatal("todo not persisted")
	}
	do(viewer, "PUT", "workbench/shortcuts", map[string]any{"shortcuts": []string{"audit"}}, nil, 400)
	do(viewer, "PUT", "workbench/shortcuts", map[string]any{"shortcuts": []string{"apps", "apps"}}, nil, 400)
	do(viewer, "PUT", "workbench/shortcuts", map[string]any{"shortcuts": []string{"apps"}}, nil, 200)
	do(admin, "GET", "workbench", nil, &a, 200)
	if a.Shortcuts != nil {
		t.Fatal("admin received another user's shortcut preferences")
	}
	do(viewer, "GET", "workbench", nil, &v, 200)
	if len(v.Shortcuts) != 1 || v.Shortcuts[0] != "apps" {
		t.Fatal("shortcut not persisted")
	}
	do(viewer, "PUT", "workbench/shortcuts", map[string]any{"shortcuts": []string{}}, nil, 200)
	do(viewer, "GET", "workbench", nil, &v, 200)
	if v.Shortcuts == nil || len(v.Shortcuts) != 0 {
		t.Fatal("empty customized shortcuts must not reset to default")
	}
	do(viewer, "DELETE", path, nil, nil, 204)
	do(viewer, "GET", "workbench", nil, &v, 200)
	if len(v.Todos) != 0 {
		t.Fatal("delete not persisted")
	}
}
