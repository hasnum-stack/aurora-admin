package api

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/hasnum-stack/aurora-admin/server/internal/store"
)

func TestDemoSession(t *testing.T) {
	s := sessions{key: []byte(strings.Repeat("x", 32))}
	now := time.Unix(1780000000, 0)
	token := s.token("viewer", now)
	if s.role(token, now) != "viewer" || s.role(token, now.Add(sessionDuration)) != "" {
		t.Fatal("incorrect role or expiry")
	}
	if s.role(strings.Replace(token, "viewer.", "admin.", 1), now) != "" {
		t.Fatal("accepted a modified role")
	}
}

func TestProjectInput(t *testing.T) {
	p := store.ProjectInput{Name: " 示范 ", Owner: "林晓", Team: "前端研发", Status: "进行中", Progress: 55, Deadline: "2028-02-29"}
	if message := normalize(&p); message != "" || p.Name != "示范" {
		t.Fatalf("unexpected normalization: %q, %#v", message, p)
	}
	p.Deadline = "2027-02-29"
	if normalize(&p) == "" {
		t.Fatal("accepted a non-existent date")
	}
	p.Deadline, p.Status = "2028-02-29", "已完成"
	if normalize(&p) == "" {
		t.Fatal("accepted an inconsistent status/percentage")
	}
}

func TestPostgresAPI(t *testing.T) {
	dsn := os.Getenv("AURORA_TEST_DSN")
	if dsn == "" {
		t.Skip("set AURORA_TEST_DSN to a disposable test database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	db, err := store.Open(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	gin.SetMode(gin.TestMode)
	server := httptest.NewServer(New(db, bytes.Repeat([]byte{88}, 32)))
	defer server.Close()
	fresh := func() *http.Client {
		jar, err := cookiejar.New(nil)
		if err != nil {
			t.Fatal(err)
		}
		return &http.Client{Jar: jar, Timeout: 5 * time.Second}
	}
	call := func(client *http.Client, method, path string, input, out any, status int) {
		t.Helper()
		var body []byte
		if input != nil {
			body, err = json.Marshal(input)
			if err != nil {
				t.Fatal(err)
			}
		}
		req, err := http.NewRequest(method, server.URL+"/api/"+path, bytes.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		if input != nil {
			req.Header.Set("Content-Type", "application/json")
		}
		resp, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if resp.StatusCode != status {
			var got any
			_ = json.NewDecoder(resp.Body).Decode(&got)
			t.Fatalf("%s %s: want %d, got %d (%v)", method, path, status, resp.StatusCode, got)
		}
		if out != nil && json.NewDecoder(resp.Body).Decode(out) != nil {
			t.Fatalf("%s %s: response JSON did not match target", method, path)
		}
	}
	admin, viewer := fresh(), fresh()
	filters := "projects?q=" + url.QueryEscape("接口调试_%")
	call(admin, "GET", "health", nil, nil, 200)
	call(admin, "GET", "projects", nil, nil, 401)
	call(viewer, "POST", "login", map[string]string{"role": "viewer"}, nil, 200)
	call(viewer, "GET", "projects", nil, nil, 200)
	call(viewer, "POST", "projects", struct{}{}, nil, 403)
	call(admin, "POST", "login", map[string]string{"role": "admin"}, nil, 200)
	var members []store.Member
	call(admin, "GET", "team", nil, &members, 200)
	if len(members) < 1 {
		t.Fatal("missing seed members")
	}
	input := store.ProjectInput{Name: "接口调试_%", Owner: members[0].Name, Team: members[0].Team, Status: "进行中", Progress: 25, Deadline: "2028-05-06"}
	var p store.Project
	call(admin, "POST", "projects", input, &p, 201)
	if p.ID == "" || p.Code == "" || p.Deadline != input.Deadline {
		t.Fatalf("invalid inserted response: %#v", p)
	}
	var list []store.Project
	call(viewer, "GET", filters, nil, &list, 200)
	if len(list) != 1 || list[0].ID != p.ID {
		t.Fatalf("search did not find exact record: %#v", list)
	}
	call(admin, "GET", filters+"&status="+url.QueryEscape("待启动"), nil, &list, 200)
	if len(list) != 0 || list == nil {
		t.Fatalf("expected empty array: %#v", list)
	}
	input.Progress, input.Status = 100, "已完成"
	call(admin, "PUT", "projects/"+p.ID, input, &p, 200)
	call(viewer, "GET", "projects/"+p.ID, nil, &p, 200)
	if p.Status != "已完成" || p.Progress != 100 {
		t.Fatal("update not persisted")
	}
	var trend []store.TrendPoint
	call(admin, "GET", "trend?days=30", nil, &trend, 200)
	if len(trend) != 7 || trend[6].Completed == 0 {
		t.Fatalf("unexpected trend bins: %#v", trend)
	}
	call(admin, "GET", "trend?days=8", nil, nil, 400)
	var events []store.Activity
	call(admin, "GET", "activity", nil, &events, 200)
	if len(events) < 2 || !strings.Contains(events[0].Action, p.Name) {
		t.Fatalf("missing project activity: %#v", events)
	}
	call(admin, "DELETE", "projects/"+p.ID, nil, nil, 204)
	call(admin, "GET", "projects/"+p.ID, nil, nil, 404)

	// Running the migration again is safe and leaves user changes alone.
	if err := db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	call(admin, "GET", filters, nil, &list, 200)
	if len(list) != 0 {
		t.Fatal("deleted project reappeared")
	}
	call(admin, "POST", "logout", nil, nil, 204)
	call(admin, "GET", "projects", nil, nil, 401)
}
