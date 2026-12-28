package api

import (
	"bytes"
	"encoding/base64"
	"errors"
	"image/jpeg"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"aurora/internal/store"
	"github.com/gin-gonic/gin"
)

func normalizeProfile(in *store.ProfileInput) bool {
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.TrimSpace(in.Email)
	in.Phone = strings.TrimSpace(in.Phone)
	in.Bio = strings.TrimSpace(in.Bio)
	for _, v := range []string{in.Name, in.Email, in.Phone, in.Bio} {
		if strings.IndexFunc(v, unicode.IsControl) >= 0 {
			return false
		}
	}
	if utf8.RuneCountInString(in.Name) < 1 || utf8.RuneCountInString(in.Name) > 60 ||
		utf8.RuneCountInString(in.Phone) > 32 || utf8.RuneCountInString(in.Bio) > 200 ||
		len(in.Email) > 254 {
		return false
	}
	if in.Email != "" {
		address, err := mail.ParseAddress(in.Email)
		if err != nil || address.Address != in.Email || address.Name != "" {
			return false
		}
	}
	if in.Avatar == "" {
		return true
	}
	const prefix = "data:image/jpeg;base64,"
	if len(in.Avatar) > 12000 || !strings.HasPrefix(in.Avatar, prefix) {
		return false
	}
	data, err := base64.StdEncoding.Strict().DecodeString(strings.TrimPrefix(in.Avatar, prefix))
	if err != nil {
		return false
	}
	cfg, err := jpeg.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 96 || cfg.Height > 96 {
		return false
	}
	img, err := jpeg.Decode(bytes.NewReader(data))
	if err != nil {
		return false
	}
	// Canonicalize the image and remove metadata and any trailing data.
	var out bytes.Buffer
	if err = jpeg.Encode(&out, img, &jpeg.Options{Quality: 75}); err != nil {
		return false
	}
	in.Avatar = prefix + base64.StdEncoding.EncodeToString(out.Bytes())
	return len(in.Avatar) <= 12000
}

func profile(group *gin.RouterGroup, db *store.DB, session sessions) {
	group.GET("/profile", func(c *gin.Context) {
		v, err := db.Profile(c.Request.Context(), principal(c))
		respond(c, http.StatusOK, v, err)
	})
	group.PUT("/profile", func(c *gin.Context) {
		var in store.ProfileInput
		if !decode(c, &in) {
			return
		}
		if !normalizeProfile(&in) {
			fail(c, http.StatusBadRequest, "请检查个人信息（姓名、邮箱、电话、简介、头像）")
			return
		}
		v, err := db.SaveProfile(c.Request.Context(), principal(c), in)
		respond(c, http.StatusOK, v, err)
	})
	group.PUT("/profile/notifications", func(c *gin.Context) {
		var in struct {
			Notifications *bool `json:"notifications"`
		}
		if !decode(c, &in) {
			return
		}
		if in.Notifications == nil {
			fail(c, http.StatusBadRequest, "通知偏好无效")
			return
		}
		v, err := db.SaveNotificationPreference(c.Request.Context(), principal(c), *in.Notifications)
		respond(c, http.StatusOK, v, err)
	})
	group.GET("/profile/login-history", func(c *gin.Context) {
		v, err := db.LoginHistory(c.Request.Context(), principal(c))
		respond(c, http.StatusOK, v, err)
	})
	group.PUT("/profile/password", func(c *gin.Context) {
		var in struct {
			Current string `json:"currentPassword"`
			Next    string `json:"newPassword"`
		}
		if !decode(c, &in) {
			return
		}
		if len(in.Current) < 1 || len(in.Current) > 72 || len(in.Next) > 72 || utf8.RuneCountInString(in.Next) < 12 || in.Next == in.Current {
			fail(c, http.StatusBadRequest, "新密码至少 12 个字符、不超过 72 字节，且不能与原密码相同")
			return
		}
		p := principal(c)
		version, err := db.ChangePassword(c.Request.Context(), p, in.Current, in.Next)
		if errors.Is(err, store.ErrCurrentPassword) {
			fail(c, http.StatusBadRequest, err.Error())
			return
		}
		if err != nil {
			failure(c, err)
			return
		}
		setCookie(c, session.token(p.ID, version, time.Now()), int(sessionDuration.Seconds()))
		c.Status(http.StatusNoContent)
	})
}
