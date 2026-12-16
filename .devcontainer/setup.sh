#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

mise install
go version
node -v
pnpm -v
(
  cd web
  pnpm install --frozen-lockfile
  PUBLIC_API_BASE=/api pnpm build
)
mkdir -p .aurora.local
(
  cd server
  go build -mod=readonly -o ../.aurora.local/aurora-api ./cmd/aurora
)
bash .devcontainer/start-api.sh --restart
curl -fsS http://localhost:8080/index.html -o /dev/null
curl -fsS http://localhost:8080/api/health
echo
