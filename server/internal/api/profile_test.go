package api

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image"
	"image/jpeg"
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

func TestProfileValidation(t *testing.T) {
	var img bytes.Buffer
	if err := jpeg.Encode(&img, image.NewRGBA(image.Rect(0, 0, 96, 96)), nil); err != nil {
		t.Fatal(err)
	}
	good := store.ProfileInput{Name: " 小明 ", Email: "ming@example.com", Phone: "022-55555555", Bio: "个人简介", Avatar: "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(img.Bytes())}
	if !normalizeProfile(&good) || good.Name != "小明" {
		t.Fatal("valid profile rejected")
	}
	for _, change := range []func(*store.ProfileInput){
		func(v *store.ProfileInput) { v.Name = "  " },
		func(v *store.ProfileInput) { v.Email = "name <ming@example.com>" },
		func(v *store.ProfileInput) { v.Phone = strings.Repeat("0", 33) },
		func(v *store.ProfileInput) { v.Bio = "bad\x00" },
		func(v *store.ProfileInput) { v.Avatar = "data:image/svg+xml;base64,PHN2Zz4=" },
		func(v *store.ProfileInput) { v.Avatar = "data:image/jpeg;base64,Zm9v" },
	} {
		bad := good
		change(&bad)
		if normalizeProfile(&bad) {
			t.Fatalf("invalid profile accepted: %+v", bad)
		}
	}
}

func TestProfilePostgres(t *testing.T) {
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
	schema := fmt.Sprintf("aurora_profile_test_%d", time.Now().UnixNano())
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
	srv := httptest.NewServer(New(db, bytes.Repeat([]byte{31}, 32)))
	defer srv.Close()
	client := func() *http.Client {
		jar, _ := cookiejar.New(nil)
		return &http.Client{Jar: jar, Timeout: 6 * time.Second}
	}
	admin, oldAdmin, viewer, anon := client(), client(), client(), client()
	do := func(c *http.Client, method, path string, input, out any, want int) {
		t.Helper()
		raw := []byte(nil)
		if input != nil {
			var err error
			raw, err = json.Marshal(input)
			if err != nil {
				t.Fatal(err)
			}
		}
		req, err := http.NewRequest(method, srv.URL+"/api/"+path, bytes.NewReader(raw))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Content-Type", "application/json")
		resp, err := c.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if resp.StatusCode != want {
			var data any
			_ = json.NewDecoder(resp.Body).Decode(&data)
			t.Fatalf("%s %s status=%d want=%d body=%v", method, path, resp.StatusCode, want, data)
		}
		if out != nil {
			if err = json.NewDecoder(resp.Body).Decode(out); err != nil {
				t.Fatal(err)
			}
		}
	}
	login := func(c *http.Client, user, password string, status int) {
		do(c, http.MethodPost, "login", map[string]string{"username": user, "password": password}, nil, status)
	}
	login(admin, "admin", store.DemoAdminPassword, 200)
	login(oldAdmin, "admin", store.DemoAdminPassword, 200)
	login(viewer, "viewer", store.DemoViewerPassword, 200)
	do(anon, http.MethodGet, "profile", nil, nil, 401)
	var original, info, other store.Profile
	do(admin, http.MethodGet, "profile", nil, &original, 200)
	if original.Username != "admin" || original.Department == "" || len(original.RoleNames) != 1 {
		t.Fatalf("profile fields: %+v", original)
	}
	request := store.ProfileInput{Name: "新的管理员姓名", Email: "demo@example.com", Phone: "022-55555555", Bio: "测试"}
	do(admin, http.MethodPut, "profile", request, &info, 200)
	if info.Name != request.Name || info.Email != request.Email || info.Username != original.Username || !info.Notifications {
		t.Fatalf("unexpected profile: %+v", info)
	}
	do(admin, http.MethodPut, "profile", map[string]any{"name": "other", "userId": 8}, nil, 400)
	do(admin, http.MethodPut, "profile/notifications", map[string]bool{"notifications": false}, &info, 200)
	if info.Notifications || info.Name != request.Name {
		t.Fatal("notification change modified profile")
	}
	request.Bio = "修改简介"
	do(admin, http.MethodPut, "profile", request, &info, 200)
	if info.Notifications {
		t.Fatal("basic field edit overwrote notification preference")
	}
	var p store.Principal
	do(admin, http.MethodGet, "session", nil, &p, 200)
	if p.Name != request.Name || p.Notifications {
		t.Fatal("principal not synchronized")
	}
	do(viewer, http.MethodGet, "profile", nil, &other, 200)
	if other.Username != "viewer" || other.Name == info.Name || !other.Notifications || other.Email == info.Email {
		t.Fatal("cross-account profile leakage")
	}
	do(viewer, http.MethodPut, "profile", store.ProfileInput{Name: "新的访客姓名"}, nil, 200)
	var history []store.LoginRecord
	do(admin, http.MethodGet, "profile/login-history", nil, &history, 200)
	if len(history) != 2 {
		t.Fatalf("admin successful login history: %d", len(history))
	}
	do(viewer, http.MethodGet, "profile/login-history", nil, &history, 200)
	if len(history) != 1 {
		t.Fatalf("viewer successful login history: %d", len(history))
	}
	do(admin, http.MethodPut, "profile/password", map[string]string{"currentPassword": "wrong", "newPassword": "Updated-Password123!"}, nil, 400)
	do(admin, http.MethodPut, "profile/password", map[string]string{"currentPassword": store.DemoAdminPassword, "newPassword": "short"}, nil, 400)
	do(admin, http.MethodPut, "profile/password", map[string]string{"currentPassword": store.DemoAdminPassword, "newPassword": "Updated-Password123!"}, nil, 204)
	do(admin, http.MethodGet, "session", nil, nil, 200)
	do(oldAdmin, http.MethodGet, "session", nil, nil, 401)
	login(anon, "admin", store.DemoAdminPassword, 401)
	login(anon, "admin", "Updated-Password123!", 200)
	do(viewer, http.MethodGet, "session", nil, nil, 200)
}
