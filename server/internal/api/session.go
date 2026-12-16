package api

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

const cookieName = "aurora_demo_session"
const sessionDuration = 12 * time.Hour

// Anyone with access to the private demo can select the admin role. This is not authentication.
type sessions struct{ key []byte }

func (s sessions) sign(payload string) string {
	mac := hmac.New(sha256.New, s.key)
	mac.Write([]byte(payload))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func (s sessions) token(role string, now time.Time) string {
	payload := role + "." + strconv.FormatInt(now.Add(sessionDuration).Unix(), 10)
	return payload + "." + s.sign(payload)
}

func (s sessions) role(value string, now time.Time) string {
	parts := strings.Split(value, ".")
	if len(parts) != 3 || (parts[0] != "admin" && parts[0] != "viewer") {
		return ""
	}
	exp, err := strconv.ParseInt(parts[1], 10, 64)
	if err != nil || exp <= now.Unix() || !hmac.Equal([]byte(parts[2]), []byte(s.sign(parts[0]+"."+parts[1]))) {
		return ""
	}
	return parts[0]
}

func cookie(c *gin.Context, token string, maxAge int) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name: cookieName, Value: token, Path: "/api",
		HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: maxAge,
		Secure: c.Request.TLS != nil || c.GetHeader("X-Forwarded-Proto") == "https",
	})
}

func (s sessions) login(c *gin.Context) {
	var request struct {
		Role string `json:"role"`
	}
	if !decode(c, &request) {
		return
	}
	name := "访客"
	switch request.Role {
	case "admin":
		name = "演示管理员"
	case "viewer":
	default:
		fail(c, http.StatusBadRequest, "请选择演示身份")
		return
	}
	cookie(c, s.token(request.Role, time.Now()), int(sessionDuration.Seconds()))
	c.JSON(http.StatusOK, gin.H{"role": request.Role, "name": name})
}

func (s sessions) logout(c *gin.Context) {
	cookie(c, "", -1)
	c.Status(http.StatusNoContent)
}

func (s sessions) require(admin bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		t, _ := c.Cookie(cookieName)
		role := s.role(t, time.Now())
		if role == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"message": "请重新登录演示环境"})
			return
		}
		if admin && role != "admin" {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"message": "访客仅可查看数据"})
			return
		}
		c.Next()
	}
}
