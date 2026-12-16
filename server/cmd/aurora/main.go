package main

import (
	"context"
	"crypto/rand"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/hasnum-stack/aurora-admin/server/internal/api"
	"github.com/hasnum-stack/aurora-admin/server/internal/store"
)

func run() int {
	if os.Getenv("AURORA_DEMO") != "1" {
		slog.Error("refusing to start: this server is a private demo; set AURORA_DEMO=1 to opt in")
		return 1
	}
	if !filepath.IsAbs(os.Getenv("PGHOST")) || os.Getenv("PGUSER") == "" || os.Getenv("PGDATABASE") == "" {
		slog.Error("configure PGHOST as a Unix socket directory and set PGUSER and PGDATABASE")
		return 1
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	startup, cancel := context.WithTimeout(ctx, 15*time.Second)
	db, err := store.Open(startup, "")
	if err != nil {
		cancel()
		slog.Error("database connection failed; check the configured socket and PostgreSQL health")
		return 1
	}
	defer db.Close()
	err = db.Migrate(startup)
	cancel()
	if err != nil {
		slog.Error("database migration failed; check database permissions and setup")
		return 1
	}
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		slog.Error("could not generate session key")
		return 1
	}
	gin.SetMode(gin.ReleaseMode)
	server := &http.Server{
		Addr: "127.0.0.1:8090", Handler: api.New(db, key),
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second,
		WriteTimeout: 12 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16 << 10,
	}
	done := make(chan error, 1)
	go func() {
		slog.Info("private demo API listening", "address", server.Addr)
		done <- server.ListenAndServe()
	}()
	select {
	case err := <-done:
		if !errors.Is(err, http.ErrServerClosed) {
			slog.Error("HTTP listener failed", "error", err)
			return 1
		}
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if server.Shutdown(shutdown) != nil {
			_ = server.Close()
			return 1
		}
	}
	return 0
}

func main() { os.Exit(run()) }
