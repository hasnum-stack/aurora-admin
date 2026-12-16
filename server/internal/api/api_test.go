package api

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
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
	"github.com/jackc/pgx/v5"
)

func TestDemoSession(t *testing.T) {
	s := sessions{key: bytes.Repeat([]byte{10}, 32)}
	now := time.Unix(1780000000, 0)
	token := s.token(4, 2, now)
	if id, version := s.verify(token, now); id != 4 || version != 2 {
		t.Fatal("incorrect identity")
	}
	if id, _ := s.verify(token, now.Add(sessionDuration)); id != 0 {
		t.Fatal("expired session accepted")
	}
	if id, _ := s.verify(strings.Replace(token, "4.2.", "1.2.", 1), now); id != 0 {
		t.Fatal("tampered identity accepted")
	}
}

func TestProjectInput(t *testing.T) {
	p := store.ProjectInput{Name: " 示例 ", OwnerID: 1, DepartmentID: 1, Status: "进行中", Progress: 55, Deadline: "2028-02-29"}
	if msg := normalize(&p); msg != "" || p.Name != "示例" {
		t.Fatalf("unexpected validation: %q", msg)
	}
	p.Deadline = "2027-02-29"
	if normalize(&p) == "" {
		t.Fatal("accepted invalid date")
	}
	p.Deadline, p.Status = "2028-02-29", "已完成"
	if normalize(&p) == "" {
		t.Fatal("accepted inconsistent status/progress")
	}
}

// Keep integration tests isolated even when repeatedly run against the same disposable database.
func TestOrgRBACPostgres(t *testing.T) {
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
	schema := fmt.Sprintf("aurora_test_%d", time.Now().UnixNano())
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

	// Start at migration V1 and add a project as an existing user would.
	legacy, err := pgx.Connect(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	sql, err := os.ReadFile("../store/sql/001_init.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = legacy.Exec(ctx, string(sql)+`
		CREATE TABLE schema_migrations(version integer PRIMARY KEY);
		INSERT INTO schema_migrations VALUES(1);
		INSERT INTO projects(id,code,name,owner,team,status,deadline,color,progress)
		VALUES('legacy-test2','LEGACY-TEST2','test2','林晓','前端研发','待启动','2028-01-01','#416bfa',0);`); err != nil {
		t.Fatal(err)
	}
	_ = legacy.Close(ctx)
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
	server := httptest.NewServer(New(db, bytes.Repeat([]byte{20}, 32)))
	defer server.Close()
	client := func() *http.Client {
		jar, err := cookiejar.New(nil)
		if err != nil {
			t.Fatal(err)
		}
		return &http.Client{Jar: jar, Timeout: 6 * time.Second}
	}
	do := func(c *http.Client, method, path string, input, out any, status int) {
		t.Helper()
		var raw []byte
		if input != nil {
			var e error
			raw, e = json.Marshal(input)
			if e != nil {
				t.Fatal(e)
			}
		}
		req, err := http.NewRequest(method, server.URL+"/api/"+path, bytes.NewReader(raw))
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
		if resp.StatusCode != status {
			var got any
			_ = json.NewDecoder(resp.Body).Decode(&got)
			t.Fatalf("%s %s: got %d want %d (%v)", method, path, resp.StatusCode, status, got)
		}
		if out != nil {
			if err = json.NewDecoder(resp.Body).Decode(out); err != nil {
				t.Fatal(err)
			}
		}
	}
	login := func(c *http.Client, user, password string, status int) {
		do(c, "POST", "login", map[string]string{"username": user, "password": password}, nil, status)
	}
	admin, viewer, limited := client(), client(), client()
	defaultAppearance := store.Appearance{ThemeBackgroundID: "aurora", BackgroundOpacity: 0.12, Theme: store.ThemeTokens{ColorPrimary: "#3E63EC"}}
	viewerAppearance := store.Appearance{ThemeBackgroundID: "ocean", BackgroundOpacity: 0, Theme: store.ThemeTokens{ColorPrimary: "#0D9488"}}
	assertAppearance := func(c *http.Client, method string, input any, want store.Appearance) {
		t.Helper()
		var got store.Appearance
		do(c, method, "appearance", input, &got, 200)
		if got != want {
			t.Fatalf("%s appearance: got %#v want %#v", method, got, want)
		}
	}
	do(admin, "GET", "projects", nil, nil, 401)
	do(admin, "GET", "audit-logs", nil, nil, 401)
	do(admin, "GET", "appearance", nil, nil, 401)
	do(admin, "PUT", "appearance", viewerAppearance, nil, 401)
	do(admin, "POST", "login", map[string]string{"role": "admin"}, nil, 400)
	login(admin, "admin", "wrong password", 401)
	login(admin, "admin", store.DemoAdminPassword, 200)
	login(viewer, "viewer", store.DemoViewerPassword, 200)
	assertAppearance(viewer, "GET", nil, defaultAppearance)
	assertAppearance(viewer, "PUT", viewerAppearance, viewerAppearance)
	do(viewer, "PUT", "appearance", json.RawMessage(`{"userId":7,"themeBackgroundId":"ocean","backgroundOpacity":0,"theme":{"colorPrimary":"#0D9488"}}`), nil, 400)
	do(viewer, "PUT", "appearance", json.RawMessage(`{"themeBackgroundId":"aurora","backgroundOpacity":null,"theme":{"colorPrimary":"#3E63EC"}}`), nil, 400)
	do(viewer, "PUT", "appearance", json.RawMessage(`{"themeBackgroundId":"forest","backgroundOpacity":0.12,"theme":{"colorPrimary":"#3E63EC"}}`), nil, 400)
	assertAppearance(viewer, "GET", nil, viewerAppearance)
	assertAppearance(admin, "GET", nil, defaultAppearance)
	do(viewer, "POST", "logout", nil, nil, 204)
	do(viewer, "GET", "appearance", nil, nil, 401)
	login(viewer, "viewer", store.DemoViewerPassword, 200)
	if err := db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	assertAppearance(viewer, "GET", nil, viewerAppearance)
	var emptyAudit store.AuditPage
	do(admin, "GET", "audit-logs", nil, &emptyAudit, 200)
	if emptyAudit.Items == nil || emptyAudit.Total != 0 {
		t.Fatalf("non-mutation or appearance emitted audit rows: %#v", emptyAudit)
	}
	do(viewer, "GET", "audit-logs", nil, nil, 403)
	do(viewer, "POST", "projects", struct{}{}, nil, 403)
	do(viewer, "POST", "projects", struct{}{}, nil, 403) // Repeat is throttled.
	do(viewer, "POST", "roles", struct{}{}, nil, 403)
	var migrated store.Project
	do(admin, "GET", "projects/legacy-test2", nil, &migrated, 200)
	if migrated.Name != "test2" || migrated.Code != "LEGACY-TEST2" || migrated.Owner != "林晓" || migrated.Team != "前端研发" || migrated.OwnerID == 0 || migrated.DepartmentID == 0 {
		t.Fatalf("legacy project not preserved: %#v", migrated)
	}
	front := migrated.DepartmentID
	var choices store.ProjectOptions
	do(admin, "GET", "projects/options", nil, &choices, 200)
	var design, data int64
	for _, d := range choices.Departments {
		if d.Name == "产品设计" {
			design = d.ID
		}
		if d.Name == "数据平台" {
			data = d.ID
		}
	}
	if design == 0 || data == 0 {
		t.Fatal("missing demo departments")
	}
	id := func(value int64) string { return fmt.Sprint(value) }
	var child, leaf, temporary store.Department
	do(admin, "POST", "departments", map[string]any{"name": "前端一组", "parentId": front, "position": 1}, &child, 201)
	do(admin, "POST", "departments", map[string]any{"name": "前端子组", "parentId": child.ID, "position": 2}, &leaf, 201)
	do(admin, "PUT", "departments/"+id(front), map[string]any{"name": "改名", "parentId": leaf.ID, "position": 2}, nil, 409)
	do(admin, "DELETE", "departments/"+id(child.ID), nil, nil, 409)
	do(admin, "POST", "departments", map[string]any{"name": "临时部门", "position": 2}, &temporary, 201)
	do(admin, "PUT", "departments/"+id(temporary.ID), map[string]any{"name": "临时部门", "position": 10}, &temporary, 200)
	if temporary.Position != 10 {
		t.Fatal("department ordering not saved")
	}
	do(admin, "DELETE", "departments/"+id(temporary.ID), nil, nil, 204)

	grant := func(code, scope string, depts ...int64) store.Grant {
		return store.Grant{Code: code, Scope: scope, DepartmentIDs: depts}
	}
	role := func(name string, grants ...store.Grant) store.Role {
		t.Helper()
		var r store.Role
		do(admin, "POST", "roles", map[string]any{"name": name, "grants": grants}, &r, 201)
		return r
	}
	treeRole := role("树范围", grant("menu.projects", "all"), grant("menu.team", "all"), grant("projects.read", "department_tree"), grant("projects.update", "own"), grant("projects.create", "own"), grant("projects.delete", "department"))
	customRole := role("自定范围", grant("projects.read", "custom", data), grant("projects.export", "custom", design))
	deptRole := role("本部门", grant("projects.read", "department"))
	ownRole := role("本人", grant("projects.read", "own"))
	allRole := role("全部", grant("projects.read", "all"))
	do(admin, "POST", "roles", map[string]any{"name": "非法授权", "grants": []store.Grant{grant("roles.update", "all")}}, nil, 400)
	var roles []store.Role
	do(admin, "GET", "roles", nil, &roles, 200)
	var adminRoleID int64
	for _, r := range roles {
		if r.Name == "系统管理员" {
			adminRoleID = r.ID
		}
		if r.ID == customRole.ID && len(r.Grants) != 2 {
			t.Fatal("role grants not saved")
		}
	}
	if adminRoleID == 0 {
		t.Fatal("missing protected admin")
	}
	do(admin, "DELETE", "roles/"+id(adminRoleID), nil, nil, 409)

	const password = "integration-password"
	in := store.UserInput{Username: "acl-user", Name: "权限演示用户", DepartmentID: front, Enabled: true, RoleIDs: []int64{treeRole.ID, customRole.ID}, Password: password}
	var u store.User
	do(admin, "POST", "users", in, &u, 201)
	if !u.HasPassword || u.ID == 0 {
		t.Fatal("user not created")
	}
	login(limited, in.Username, password, 200)
	do(admin, "DELETE", "roles/"+id(treeRole.ID), nil, nil, 409)
	do(admin, "DELETE", "departments/"+id(front), nil, nil, 409)
	var p store.Principal
	do(limited, "GET", "session", nil, &p, 200)
	if !p.Can("menu.team") || p.Can("team.read") || p.SecurityAdmin {
		t.Fatal("menus and API permissions must be independent")
	}
	do(limited, "GET", "team", nil, nil, 403)
	do(limited, "PUT", "users/"+id(u.ID), in, nil, 403)

	project := func(name string, owner, dept int64) store.ProjectInput {
		return store.ProjectInput{Name: "acl-test " + name, OwnerID: owner, DepartmentID: dept, Status: "进行中", Progress: 25, Deadline: "2028-01-01"}
	}
	add := func(c *http.Client, i store.ProjectInput) store.Project {
		t.Helper()
		var p store.Project
		do(c, "POST", "projects", i, &p, 201)
		return p
	}
	owned := add(limited, project("owned", u.ID, front))
	peer := add(admin, project("peer", migrated.OwnerID, front))
	deep := add(admin, project("deep", migrated.OwnerID, leaf.ID))
	outside := add(admin, project("outside", migrated.OwnerID, design))
	custom := add(admin, project("custom", migrated.OwnerID, data))
	do(limited, "POST", "projects", project("forged", migrated.OwnerID, front), nil, 403)
	do(limited, "GET", "projects/"+outside.ID, nil, nil, 404)
	do(limited, "GET", "projects/"+deep.ID, nil, nil, 200)
	do(limited, "PUT", "projects/"+peer.ID, project("blocked-peer", migrated.OwnerID, front), nil, 403)
	do(limited, "PUT", "projects/"+owned.ID, project("blocked-move", migrated.OwnerID, design), nil, 403)
	do(limited, "PUT", "projects/"+owned.ID, project("edited", u.ID, front), nil, 200)
	do(limited, "DELETE", "projects/"+deep.ID, nil, nil, 404)

	assertIDs := func(path string, ids ...string) {
		t.Helper()
		var list []store.Project
		do(limited, "GET", path, nil, &list, 200)
		got := map[string]bool{}
		for _, p := range list {
			got[p.ID] = true
		}
		if list == nil || len(got) != len(ids) {
			t.Fatalf("%s: expected %v, got %v", path, ids, got)
		}
		for _, id := range ids {
			if !got[id] {
				t.Fatalf("%s: missing %s", path, id)
			}
		}
	}
	assertIDs("projects?q=acl-test", owned.ID, peer.ID, deep.ID, custom.ID)
	assertIDs("projects/export?q=acl-test", outside.ID)
	assertIDs("projects?q=acl-test&departmentId="+id(leaf.ID), deep.ID)
	var limitedTrend, allTrend []store.TrendPoint
	do(limited, "GET", "trend?days=7", nil, &limitedTrend, 200)
	do(admin, "GET", "trend?days=7", nil, &allTrend, 200)
	if len(limitedTrend) != 7 || len(allTrend) != 7 || limitedTrend[6].Created >= allTrend[6].Created {
		t.Fatal("aggregate not scoped")
	}

	in.Password = ""
	for _, tc := range []struct {
		role int64
		ids  []string
	}{
		{deptRole.ID, []string{owned.ID, peer.ID}},
		{ownRole.ID, []string{owned.ID}},
		{allRole.ID, []string{owned.ID, peer.ID, deep.ID, outside.ID, custom.ID}},
	} {
		in.RoleIDs = []int64{tc.role}
		do(admin, "PUT", "users/"+id(u.ID), in, nil, 200)
		assertIDs("projects?q=acl-test", tc.ids...)
	}
	// Add a narrower update grant alongside an all-data READ grant. They must not form an all-data UPDATE grant.
	in.RoleIDs = []int64{allRole.ID, treeRole.ID}
	do(admin, "PUT", "users/"+id(u.ID), in, nil, 200)
	do(limited, "PUT", "projects/"+outside.ID, project("blocked", u.ID, front), nil, 403)
	do(limited, "DELETE", "projects/"+peer.ID, nil, nil, 204)

	in.Enabled = false
	appearanceActor, err := db.Principal(ctx, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	do(admin, "PUT", "users/"+id(u.ID), in, nil, 200)
	do(limited, "GET", "projects", nil, nil, 401)
	do(limited, "PUT", "appearance", viewerAppearance, nil, 401)
	if _, err := db.SaveAppearance(ctx, appearanceActor, viewerAppearance); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("revoked appearance user passed the atomic update predicate: %v", err)
	}
	login(limited, in.Username, password, 401)

	var administrator store.Principal
	do(admin, "GET", "session", nil, &administrator, 200)
	do(admin, "PUT", "users/"+id(administrator.ID), store.UserInput{Username: "admin", Name: "演示管理员", DepartmentID: front, Enabled: false, RoleIDs: []int64{adminRoleID}}, nil, 409)
	do(admin, "GET", "session", nil, nil, 200)

	// A management request might already hold a principal snapshot when another administrator revokes it.
	var temporaryAdmin store.User
	second := store.UserInput{Username: "backup-admin", Name: "第二管理员", DepartmentID: front, Enabled: true, RoleIDs: []int64{adminRoleID}, Password: password}
	do(admin, "POST", "users", second, &temporaryAdmin, 201)
	stale, err := db.Principal(ctx, temporaryAdmin.ID)
	if err != nil {
		t.Fatal(err)
	}
	second.Enabled, second.Password = false, ""
	do(admin, "PUT", "users/"+id(temporaryAdmin.ID), second, nil, 200)
	if _, err = db.SaveDepartment(ctx, stale, store.Department{Name: "过期管理请求"}); !errors.Is(err, store.ErrDenied) {
		t.Fatalf("stale administrator passed transaction guard: %v", err)
	}
	req, err := http.NewRequest("DELETE", server.URL+"/api/projects/"+custom.ID, nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("X-Aurora-Actor", id(u.ID))
	resp, err := admin.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != 409 || resp.Header.Get("X-Aurora-Session-Changed") != "1" {
		t.Fatal("stale browser actor was not rejected")
	}
	do(admin, "GET", "projects/"+custom.ID, nil, nil, 200)
	appearanceBody, err := json.Marshal(viewerAppearance)
	if err != nil {
		t.Fatal(err)
	}
	req, err = http.NewRequest("PUT", server.URL+"/api/appearance", bytes.NewReader(appearanceBody))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Aurora-Actor", id(u.ID))
	resp, err = admin.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != 409 || resp.Header.Get("X-Aurora-Session-Changed") != "1" {
		t.Fatal("stale browser actor was not rejected for appearance")
	}
	assertAppearance(admin, "GET", nil, defaultAppearance)

	deptRole.Note = "改说明"
	do(admin, "PUT", "roles/"+id(deptRole.ID), map[string]any{"name": deptRole.Name, "note": deptRole.Note, "grants": deptRole.Grants}, nil, 200)
	do(admin, "DELETE", "roles/"+id(deptRole.ID), nil, nil, 204)

	const auditedName = "审计集成项目"
	auditedProject := add(admin, store.ProjectInput{Name: auditedName, OwnerID: migrated.OwnerID,
		DepartmentID: front, Status: "进行中", Progress: 25, Deadline: "2028-01-01"})
	do(admin, "PUT", "projects/"+auditedProject.ID,
		store.ProjectInput{Name: auditedName, OwnerID: migrated.OwnerID, DepartmentID: front, Status: "进行中", Progress: 75, Deadline: "2028-01-01"}, nil, 200)
	do(admin, "DELETE", "projects/"+auditedProject.ID, nil, nil, 204)
	projectLogs := "audit-logs?module=projects&keyword=" + url.QueryEscape(auditedName)
	var entries store.AuditPage
	do(admin, "GET", projectLogs+"&pageSize=1&page=2", nil, &entries, 200)
	if entries.Total != 3 || len(entries.Items) != 1 || entries.Page != 2 || entries.PageSize != 1 {
		t.Fatalf("audit pagination does not match three successful changes: %#v", entries)
	}
	updateLog := entries.Items[0]
	var beforeProject, afterProject struct {
		Progress int `json:"progress"`
	}
	if updateLog.Action != "update" || updateLog.Result != "success" || updateLog.TargetID != auditedProject.ID ||
		updateLog.ActorID == nil || *updateLog.ActorID != administrator.ID || updateLog.ActorName != administrator.Name ||
		json.Unmarshal(updateLog.Before, &beforeProject) != nil || json.Unmarshal(updateLog.After, &afterProject) != nil ||
		beforeProject.Progress != 25 || afterProject.Progress != 75 {
		t.Fatalf("missing actor, target, or project snapshots: %#v", updateLog)
	}
	isNull := func(raw json.RawMessage) bool { return len(raw) == 0 || string(raw) == "null" }
	do(admin, "GET", projectLogs+"&action=delete&result=success", nil, &entries, 200)
	if entries.Total != 1 || len(entries.Items) != 1 || !isNull(entries.Items[0].After) || isNull(entries.Items[0].Before) {
		t.Fatalf("delete event should have a previous snapshot only: %#v", entries)
	}
	do(admin, "GET", projectLogs+"&from=2000-01-01T00:00:00Z&to=2000-01-02T00:00:00Z", nil, &entries, 200)
	if entries.Total != 0 || entries.Items == nil || len(entries.Items) != 0 {
		t.Fatalf("unexpected audit time-filtered rows: %#v", entries)
	}

	readerRole := role("审计只读角色", grant("audit.read", "all"))
	do(admin, "PUT", "roles/"+id(readerRole.ID), map[string]any{
		"name": readerRole.Name, "note": "internal-note-should-not-be-audited",
		"grants": []store.Grant{grant("audit.read", "all"), grant("projects.read", "custom", front)},
	}, nil, 200)
	auditReader := client()
	do(admin, "POST", "users", store.UserInput{Username: "audit-reader", Name: "审计只读用户",
		DepartmentID: data, Enabled: true, RoleIDs: []int64{readerRole.ID}, Password: password}, nil, 201)
	login(auditReader, "audit-reader", password, 200)
	// A project scope in the reader's role does not restrict the enterprise audit permission.
	do(auditReader, "GET", "audit-logs?module=roles&action=update&keyword="+url.QueryEscape(readerRole.Name), nil, &entries, 200)
	if entries.Total != 1 || len(entries.Items) != 1 {
		t.Fatalf("audit reader could not see role update: %#v", entries)
	}
	var previous, next struct {
		Grants []store.Grant `json:"grants"`
	}
	if json.Unmarshal(entries.Items[0].Before, &previous) != nil || json.Unmarshal(entries.Items[0].After, &next) != nil ||
		len(previous.Grants) != 1 || len(next.Grants) != 2 || next.Grants[1].Scope != "custom" ||
		len(next.Grants[1].DepartmentIDs) != 1 || next.Grants[1].DepartmentIDs[0] != front {
		t.Fatalf("role snapshots lack complete previous and next grants: %#v %#v", previous, next)
	}
	do(auditReader, "GET", "audit-logs?module=projects&action=create&result=failure", nil, &entries, 200)
	var readOnlyActor store.Principal
	do(viewer, "GET", "session", nil, &readOnlyActor, 200)
	var repeated int
	for _, entry := range entries.Items {
		if entry.ActorID != nil && *entry.ActorID == readOnlyActor.ID {
			repeated++
		}
		if entry.TargetID != "" || entry.TargetName != "" || !isNull(entry.Before) || !isNull(entry.After) {
			t.Fatalf("failed change retained request details: %#v", entry)
		}
	}
	if repeated != 1 {
		t.Fatalf("expected one throttled failure from viewer, got %d", repeated)
	}
	start := url.QueryEscape(time.Now().Add(-time.Hour).UTC().Format(time.RFC3339))
	do(auditReader, "GET", "audit-logs?pageSize=100&todayStart="+start, nil, &entries, 200)
	serialized, err := json.Marshal(entries)
	if err != nil {
		t.Fatal(err)
	}
	for _, secret := range []string{password, "audit-reader", "password_hash", "internal-note-should-not-be-audited"} {
		if strings.Contains(string(serialized), secret) {
			t.Fatal("audit logs contain a non-whitelisted credential or field")
		}
	}
	var failures int64
	for _, entry := range entries.Items {
		if entry.Result == "failure" {
			failures++
		}
	}
	if int64(len(entries.Items)) != entries.Total || entries.Stats.Today != entries.Total ||
		entries.Stats.Failed != failures || entries.Stats.PermissionChanges < 1 {
		t.Fatalf("audit list and statistics disagree: total=%v stats=%#v", entries.Total, entries.Stats)
	}
	for _, query := range []string{"page=0", "pageSize=101", "module=credentials", "result=%2", "page=1&page=2",
		"from=2026-01-01T00:00:00Z&to=2025-01-01T00:00:00Z", "todayStart=2999-01-01T00:00:00Z", "unknown=1"} {
		do(admin, "GET", "audit-logs?"+query, nil, nil, 400)
	}

	// Forcing the audit insert to fail proves the corresponding data write is not committed.
	check, err := pgx.Connect(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer check.Close(ctx)
	if _, err := check.Exec(ctx, `ALTER TABLE audit_logs ADD CONSTRAINT forced_audit_failure CHECK(target_name <> 'audit atomic fixture')`); err != nil {
		t.Fatal(err)
	}
	do(admin, "POST", "projects", store.ProjectInput{Name: "audit atomic fixture", OwnerID: migrated.OwnerID,
		DepartmentID: front, Status: "进行中", Progress: 25, Deadline: "2028-01-01"}, nil, 400)
	var remaining []store.Project
	do(admin, "GET", "projects?q=audit+atomic+fixture", nil, &remaining, 200)
	if len(remaining) != 0 {
		t.Fatal("project was committed without its audit event")
	}
	testFormApplications(t, do, admin, viewer, check, ctx)
	do(admin, "POST", "logout", nil, nil, 204)
	do(admin, "GET", "session", nil, nil, 401)
}
