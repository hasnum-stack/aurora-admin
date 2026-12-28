package api

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"aurora/internal/store"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

const cookieName = "aurora_demo_session"
const sessionDuration = 12 * time.Hour
const principalKey = "principal"

type sessions struct {
	db  *store.DB
	key []byte
}

var dummyHash, _ = bcrypt.GenerateFromPassword([]byte("invalid placeholder"), bcrypt.DefaultCost)

func (s sessions) sign(payload string) string {
	mac := hmac.New(sha256.New, s.key)
	mac.Write([]byte(payload))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func (s sessions) token(id, version int64, now time.Time) string {
	payload := strconv.FormatInt(id, 10) + "." + strconv.FormatInt(version, 10) + "." + strconv.FormatInt(now.Add(sessionDuration).Unix(), 10)
	return payload + "." + s.sign(payload)
}

func (s sessions) verify(value string, now time.Time) (id, version int64) {
	parts := strings.Split(value, ".")
	if len(parts) != 4 || !hmac.Equal([]byte(parts[3]), []byte(s.sign(strings.Join(parts[:3], ".")))) {
		return 0, 0
	}
	exp, err := strconv.ParseInt(parts[2], 10, 64)
	if err != nil || exp <= now.Unix() {
		return 0, 0
	}
	id, e1 := strconv.ParseInt(parts[0], 10, 64)
	version, e2 := strconv.ParseInt(parts[1], 10, 64)
	if e1 != nil || e2 != nil || id <= 0 || version <= 0 {
		return 0, 0
	}
	return id, version
}

func setCookie(c *gin.Context, token string, maxAge int) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name: cookieName, Value: token, Path: "/api", HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: maxAge,
		Secure: c.Request.TLS != nil || c.GetHeader("X-Forwarded-Proto") == "https",
	})
}

func (s sessions) login(c *gin.Context) {
	var credentials struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if !decode(c, &credentials) {
		return
	}
	name := store.CanonicalUsername(credentials.Username)
	if !usernamePattern.MatchString(name) || len(credentials.Password) == 0 || len(credentials.Password) > 72 {
		fail(c, http.StatusUnauthorized, "账号或密码错误，或账号已停用")
		return
	}
	id, version, hash, err := s.db.Credentials(c.Request.Context(), name)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		failure(c, err)
		return
	}
	check := dummyHash
	if err == nil {
		check = []byte(hash)
	}
	if bcrypt.CompareHashAndPassword(check, []byte(credentials.Password)) != nil || err != nil {
		fail(c, http.StatusUnauthorized, "账号或密码错误，或账号已停用")
		return
	}
	user, err := s.db.Principal(c.Request.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) || err == nil && user.Version != version {
		fail(c, http.StatusUnauthorized, "账号或密码错误，或账号已停用")
		return
	}
	if err != nil {
		failure(c, err)
		return
	}
	// Sign-in history belongs to the authenticated account, never to an input user ID.
	agent := strings.ToValidUTF8(c.Request.UserAgent(), "�")
	if chars := []rune(agent); len(chars) > 512 {
		agent = string(chars[:512])
	}
	if err := s.db.RecordLogin(c.Request.Context(), user, agent); err != nil {
		failure(c, err)
		return
	}
	setCookie(c, s.token(user.ID, user.Version, time.Now()), int(sessionDuration.Seconds()))
	c.JSON(http.StatusOK, user)
}

func rejectMismatchedActor(c *gin.Context, id int64) bool {
	expected := c.GetHeader("X-Aurora-Actor")
	if expected == "" || expected == strconv.FormatInt(id, 10) {
		return false
	}
	c.Header("X-Aurora-Session-Changed", "1")
	c.AbortWithStatusJSON(http.StatusConflict, gin.H{"message": "此浏览器的登录账号已改变，请重新登录"})
	return true
}

func (s sessions) logout(c *gin.Context) {
	token, _ := c.Cookie(cookieName)
	if id, _ := s.verify(token, time.Now()); id != 0 && rejectMismatchedActor(c, id) {
		return
	}
	setCookie(c, "", -1)
	c.Status(http.StatusNoContent)
}

func (s sessions) authenticated(c *gin.Context) {
	t, _ := c.Cookie(cookieName)
	id, version := s.verify(t, time.Now())
	reject := func() {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"message": "请重新登录开发环境"})
	}
	if id == 0 {
		reject()
		return
	}
	user, err := s.db.Principal(c.Request.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && user.Version != version) {
		reject()
		return
	}
	if err != nil {
		failure(c, err)
		c.Abort()
		return
	}
	if rejectMismatchedActor(c, user.ID) {
		return
	}
	c.Set(principalKey, user)
	c.Next()
}

func principal(c *gin.Context) store.Principal {
	return c.MustGet(principalKey).(store.Principal)
}

func permit(code string, admin bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		p := principal(c)
		if !p.Can(code) || admin && !p.SecurityAdmin {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"message": "没有执行此操作的权限"})
			return
		}
		c.Next()
	}
}
