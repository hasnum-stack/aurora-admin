package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/hasnum-stack/aurora-admin/server/internal/store"
	"github.com/jackc/pgx/v5"
)

func testFormApplications(t *testing.T, request func(*http.Client, string, string, any, any, int), admin, viewer *http.Client, check *pgx.Conn, ctx context.Context) {
	t.Helper()
	a := func(method, path string, body, out any, status int) { request(admin, method, path, body, out, status) }
	v := func(method, path string, body, out any, status int) { request(viewer, method, path, body, out, status) }
	var roles []store.Role
	a("GET", "roles", nil, &roles, 200)
	var viewerRole, adminRole int64
	for _, role := range roles {
		if role.Name == "演示访客" {
			viewerRole = role.ID
		}
		if role.Name == "系统管理员" {
			adminRole = role.ID
		}
	}
	if viewerRole == 0 || adminRole == 0 {
		t.Fatal("missing seeded roles")
	}

	fields := []store.FormField{
		{ID: "leave", Label: "事由", Type: "text", Required: true},
		{ID: "days", Label: "天数", Type: "number"},
		{ID: "category", Label: "类型", Type: "select", Options: []string{"年假", "病假"}},
		{ID: "date", Label: "起始日期", Type: "date"},
	}
	root := store.LayoutRoot{ID: "root", Type: "root", Children: []store.LayoutNode{
		{ID: "first", Type: "field", FieldID: "date"}, {ID: "second", Type: "field", FieldID: "leave"},
		{ID: "third", Type: "field", FieldID: "days"}, {ID: "fourth", Type: "field", FieldID: "category"},
	}}
	input := store.AppInput{Name: "请假管理", Icon: "calendar", Description: "测试", Draft: fields, DraftLayout: &root}
	v("POST", "apps", input, nil, 403)
	// Larger schemas are allowed only on the dedicated body-limited application routes.
	large := store.AppInput{Name: "较大表单", Icon: "form", Draft: []store.FormField{}}
	for i := range 16 {
		k := fmt.Sprintf("field%d", i)
		f := store.FormField{ID: k, Label: k, Type: "select"}
		for option := range 25 {
			f.Options = append(f.Options, fmt.Sprintf("%02d-%s", option, strings.Repeat("A", 50)))
		}
		large.Draft = append(large.Draft, f)
	}
	largeBody, _ := json.Marshal(large)
	if len(largeBody) <= 16<<10 {
		t.Fatal("fixture must exceed the legacy body limit")
	}
	a("POST", "apps", large, nil, 201)
	oversized := input
	oversized.Description = strings.Repeat("A", 128<<10)
	a("POST", "apps", oversized, nil, 413)
	a("POST", "roles", map[string]any{"name": "body-cap", "note": strings.Repeat("a", 17<<10)}, nil, 413)
	var empty store.FormApp
	a("POST", "apps", store.AppInput{Name: "空草稿", Icon: "form", Draft: []store.FormField{}}, &empty, 201)
	a("POST", fmt.Sprintf("apps/%d/publish", empty.ID), map[string]any{"revision": empty.Revision}, nil, 400)
	for _, children := range [][]store.LayoutNode{
		root.Children[:3],
		append(append([]store.LayoutNode{}, root.Children[:3]...), store.LayoutNode{ID: "duplicated", Type: "field", FieldID: "date"}),
		append(append([]store.LayoutNode{}, root.Children[:3]...), store.LayoutNode{ID: "container", Type: "row", Children: []store.LayoutNode{root.Children[3]}}),
	} {
		invalid := input
		invalid.DraftLayout = &store.LayoutRoot{ID: "root", Type: "root", Children: children}
		a("POST", "apps", invalid, nil, 400)
	}
	var app, other store.FormApp
	a("POST", "apps", input, &app, 201)
	if app.ID < 1 || app.Version != 0 || app.Access != "manage" || app.Draft == nil || app.DraftLayout == nil || !app.Dirty || app.Fields == nil {
		t.Fatalf("not a valid new draft: %#v", app)
	}
	path := fmt.Sprintf("apps/%d", app.ID)
	vals := map[string]any{"leave": "private-business-fixture", "days": 1.25, "category": "年假", "date": "2028-02-29"}
	valuesBody := map[string]any{"version": 1, "values": vals}
	grant := func(access string, role int64) map[string]any {
		return map[string]any{"revision": app.Revision, "grants": []store.AppGrant{{RoleID: role, Access: access}}}
	}
	var menu store.AppCatalog
	a("GET", "apps", nil, &menu, 200)
	groupID := "people"
	node := store.AppMenuNode{ID: "leave-app", Name: "Old name ignored", AppID: &app.ID}
	nodes := []store.AppMenuNode{{ID: groupID, Name: "人事", Children: []store.AppMenuNode{{ID: "leave-group", Name: "假勤", Children: []store.AppMenuNode{node}}}}}
	menuBody := func(nodes []store.AppMenuNode, revision int64) map[string]any {
		return map[string]any{"menu": nodes, "menuRevision": revision}
	}
	a("PUT", "app-menu", menuBody(nodes, menu.MenuRevision), nil, 400) // Drafts cannot be linked.
	a("PUT", path+"/grants", grant("write", adminRole), nil, 400)
	a("PUT", path+"/grants", grant("read", viewerRole), &app, 200)
	v("GET", path, nil, nil, 404) // A draft is still private after assigning a role.
	a("POST", path+"/publish", map[string]any{"revision": app.Revision - 1}, nil, 409)
	a("POST", path+"/publish", map[string]any{"revision": app.Revision}, &app, 200)
	if app.Version != 1 || app.Dirty || app.Layout.Children[0].FieldID != "date" {
		t.Fatalf("publish lost tree order: %#v", app)
	}
	initialMenuRevision := menu.MenuRevision
	a("PUT", "app-menu", menuBody(nodes, initialMenuRevision), &menu, 200)
	a("PUT", "app-menu", menuBody(nodes, initialMenuRevision), nil, 409)
	tooDeep := []store.AppMenuNode{{ID: "wrap", Name: "四层", Children: nodes}}
	for _, bad := range [][]store.AppMenuNode{tooDeep, {node, node}, {{ID: "leaf-parent", Name: "非法", AppID: &app.ID, Children: []store.AppMenuNode{node}}}} {
		a("PUT", "app-menu", menuBody(bad, menu.MenuRevision), nil, 400)
	}
	v("PUT", "app-menu", menuBody([]store.AppMenuNode{}, menu.MenuRevision), nil, 403)
	var visible store.AppCatalog
	v("GET", "apps", nil, &visible, 200)
	if len(visible.Apps) != 1 || len(visible.Menu) != 1 || len(visible.Menu[0].Children) != 1 || len(visible.Menu[0].Children[0].Children) != 1 ||
		visible.Apps[0].Access != "read" || visible.Apps[0].Dirty || visible.Apps[0].Draft != nil ||
		visible.Apps[0].DraftLayout != nil || visible.Apps[0].Grants != nil || visible.Menu[0].Children[0].Children[0].Name != app.Name {
		t.Fatalf("unexpected reader catalog: %#v", visible)
	}
	v("PUT", path, input, nil, 403)
	v("POST", path+"/records", valuesBody, nil, 403)
	a("PUT", path+"/grants", grant("write", viewerRole), &app, 200)
	for _, invalid := range []map[string]any{
		{"unknown": "unexpected"}, {"leave": "a", "unknown": "unexpected"},
		{"leave": "a", "category": "未知"}, {"leave": "a", "days": "1.25"}, {"leave": "a", "date": "2027-02-29"},
	} {
		v("POST", path+"/records", map[string]any{"version": 1, "values": invalid}, nil, 400)
	}
	var row, next store.FormRecord
	v("POST", path+"/records", valuesBody, &row, 201)
	if row.Version != 1 || row.Revision != 1 || row.Layout.Children[0].ID != "first" || string(row.Values["days"]) != "1.25" {
		t.Fatalf("record did not preserve version and valid values: %#v", row)
	}
	compound := store.LayoutRoot{ID: "root", Type: "root", Children: []store.LayoutNode{
		{ID: "card", Type: "card", Title: " 基础信息 ", Children: []store.LayoutNode{
			{ID: "row", Type: "row", Children: []store.LayoutNode{
				{ID: "left", Type: "col", Children: root.Children[:2]},
				{ID: "right", Type: "col", Children: root.Children[2:3]},
			}},
		}},
		{ID: "tabs", Type: "tabs", Children: []store.LayoutNode{
			{ID: "first-tab", Type: "tab", Title: "选择", Children: root.Children[3:]},
			{ID: "empty-tab", Type: "tab", Title: "其他", Children: []store.LayoutNode{}},
		}},
	}}
	a("POST", "apps", store.AppInput{Name: "其他应用", Icon: "form", Draft: fields, DraftLayout: &compound}, &other, 201)
	otherPath := fmt.Sprintf("apps/%d", other.ID)
	a("POST", otherPath+"/publish", map[string]any{"revision": other.Revision}, &other, 200)
	var nested store.FormApp
	a("GET", otherPath, nil, &nested, 200)
	nodesOnWire, err := json.Marshal(nested.Layout)
	if err != nil || nested.Version != 1 ||
		nested.Layout.Children[0].Title != "基础信息" ||
		nested.Layout.Children[0].Children[0].Children[1].Children[0].FieldID != "days" ||
		nested.Layout.Children[1].Children[1].Children == nil ||
		!strings.Contains(string(nodesOnWire), `"id":"empty-tab","type":"tab","title":"其他","children":[]`) {
		t.Fatalf("nested schema not preserved: %s, %v", nodesOnWire, err)
	}
	foreign := fmt.Sprintf("%s/records/%d", otherPath, row.ID)
	a("GET", foreign, nil, nil, 404)
	v("GET", otherPath, nil, nil, 404)
	v("GET", foreign, nil, nil, 404)
	v("GET", otherPath+"/records", nil, nil, 404)
	a("PUT", "app-menu", menuBody([]store.AppMenuNode{node}, menu.MenuRevision), &menu, 200)
	v("GET", "apps", nil, &visible, 200)
	if len(visible.Menu) != 1 || visible.Menu[0].ID != node.ID || *visible.Menu[0].AppID != app.ID {
		t.Fatalf("move changed app identity/access: %#v", visible)
	}
	var page store.RecordPage
	v("GET", path+"/records?page=1&pageSize=1&q=private-business", nil, &page, 200)
	if len(page.Items) != 1 || page.Total != 1 || page.Items[0].ID != row.ID {
		t.Fatalf("record not retained after move: %#v", page)
	}
	v("GET", path+"/records?page=2&pageSize=1", nil, &page, 200)
	if len(page.Items) != 0 || page.Total != 1 || page.Items == nil {
		t.Fatalf("invalid pagination: %#v", page)
	}
	for _, query := range []string{"page=0", "page=1&page=2", "pageSize=101", "unknown=1"} {
		v("GET", path+"/records?"+query, nil, nil, 400)
	}

	input.Revision, input.Draft, input.DraftLayout = app.Revision, fields[:1], nil
	a("PUT", path, input, &app, 200)
	if !app.Dirty || len(app.Fields) != 4 || app.Draft == nil || len(*app.Draft) != 1 {
		t.Fatal("draft modified live schema")
	}
	a("POST", path+"/publish", map[string]any{"revision": app.Revision}, &app, 200)
	v("POST", path+"/records", valuesBody, nil, 409)
	rowPath := fmt.Sprintf("%s/records/%d", path, row.ID)
	v("PUT", rowPath, map[string]any{"version": 1, "revision": row.Revision, "values": vals}, &next, 200)
	if app.Version != 2 || next.Version != 1 || next.Revision != 2 || len(next.Fields) != 4 || next.Layout.Children[0].ID != "first" {
		t.Fatal("published version rewrote historical record schema or layout")
	}
	v("PUT", rowPath, map[string]any{"version": 1, "revision": row.Revision, "values": vals}, nil, 409)
	var audit store.AuditPage
	a("GET", "audit-logs?module=app_records&result=success", nil, &audit, 200)
	encoded, err := json.Marshal(audit)
	if err != nil || audit.Total != 2 || strings.Contains(string(encoded), "private-business-fixture") {
		t.Fatalf("wrong audit record count or leaked submitted values: %s", encoded)
	}
	if _, err := check.Exec(ctx, `ALTER TABLE audit_logs ADD CONSTRAINT reject_app_record_audit CHECK (module <> 'app_records' OR result <> 'success') NOT VALID`); err != nil {
		t.Fatal(err)
	}
	v("POST", path+"/records", map[string]any{"version": 2, "values": map[string]any{"leave": "must-rollback"}}, nil, 400)
	v("GET", path+"/records?q=must-rollback", nil, &page, 200)
	if page.Total != 0 {
		t.Fatal("record committed without audit entry")
	}
	a("PUT", path+"/grants", map[string]any{"revision": app.Revision, "grants": []store.AppGrant{}}, &app, 200)
	v("GET", path, nil, nil, 404)
	v("GET", rowPath, nil, nil, 404)
	v("GET", "apps", nil, &visible, 200)
	if len(visible.Apps) != 0 || len(visible.Menu) != 0 {
		t.Fatalf("revoked access still in catalog: %#v", visible)
	}
	a("GET", rowPath, nil, &next, 200)
	if next.ID != row.ID {
		t.Fatal("revoking access deleted private app data")
	}
}
