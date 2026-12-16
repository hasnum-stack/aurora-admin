#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

runtime="$PWD/.aurora.local"
binary="$runtime/aurora-api"
mkdir -p "$runtime"
exec 9>"$runtime/api.lock"
flock 9

if [[ ! -x "$binary" ]]; then
  printf '%s\n' 'API 尚未构建，请先运行 bash .devcontainer/setup.sh' >&2
  exit 1
fi

# Tolerate a stale PID after restarting Codespaces but never signal an unrelated process.
old="$(cat "$runtime/api.pid" 2>/dev/null || true)"
if [[ "$old" =~ ^[1-9][0-9]*$ ]]; then
  executable="$(readlink "/proc/$old/exe" 2>/dev/null || true)"
  if [[ "$executable" == "$binary" || "$executable" == "$binary (deleted)" ]]; then
    if [[ ${1:-} != --restart ]] && curl -fsS --max-time 2 http://127.0.0.1:8090/api/health >/dev/null; then
      exit 0
    fi
    kill -TERM "$old"
    for ((i=0; i<60; i++)); do
      kill -0 "$old" 2>/dev/null || break
      sleep .1
    done
    if kill -0 "$old" 2>/dev/null; then
      printf '%s\n' '旧 API 尚未退出，请查看 .aurora.local/api.log' >&2
      exit 1
    fi
  fi
fi

AURORA_DEMO=1 nohup "$binary" >>"$runtime/api.log" 2>&1 < /dev/null 9>&- &
pid=$!
printf '%s\n' "$pid" > "$runtime/api.pid"
for ((i=0; i<60; i++)); do
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  if curl -fsS --max-time 2 http://127.0.0.1:8090/api/health >/dev/null 2>&1; then
    printf '%s\n' 'AURORA API ready'
    exit 0
  fi
  sleep .25
done
printf '%s\n' 'API 启动失败，请查看 .aurora.local/api.log' >&2
exit 1
