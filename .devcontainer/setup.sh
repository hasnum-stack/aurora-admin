#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Go 只装在开发容器里，前端的版本仍由仓库根目录 mise.toml 管理。
mise use --global go@1.27
mise install
go version
node -v
pnpm -v
pnpm install --frozen-lockfile
pnpm build

curl -fsS http://localhost:8080/index.html -o /dev/null
psql -X -v ON_ERROR_STOP=1 -c 'SELECT current_database(), current_user;'
