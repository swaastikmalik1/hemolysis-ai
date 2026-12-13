#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

for cmd in python3 node curl setsid flock sha256sum; do
  command -v "$cmd" >/dev/null || fail "Required command not found: $cmd"
done
python3 -c 'import sys; sys.exit(sys.version_info < (3, 12))' || fail "Python 3.12 or newer is required."
node -e '
  const [major, minor] = process.versions.node.split(".").map(Number);
  const supported = major >= 22 || (major === 21 && minor >= 1) || (major === 20 && minor >= 9);
  process.exit(supported ? 0 : 1);
' || fail "Node.js 20.9 or newer is required."
if command -v corepack >/dev/null; then
  yarn_cmd=(corepack yarn)
elif command -v yarn >/dev/null; then
  yarn_cmd=(yarn)
else
  fail "Corepack or Yarn Classic is required."
fi

frontend_port=${FRONTEND_PORT:-3000}
backend_port=${BACKEND_PORT:-8001}
export MONGO_PORT=${MONGO_PORT:-27017}
frontend_url="http://127.0.0.1:$frontend_port"
backend_url="http://127.0.0.1:$backend_port"

mkdir -p .runtime
exec 9>.runtime/run.lock
flock -n 9 || fail "The project is already running from this checkout."

python3 - "$frontend_port" "$backend_port" <<'PY'
import socket
import sys

if sys.argv[1] == sys.argv[2]:
    sys.exit("The frontend and backend ports must be different.")
for name, value in zip(("FRONTEND_PORT", "BACKEND_PORT"), sys.argv[1:]):
    try:
        port = int(value)
        if str(port) != value or not 1 <= port <= 65535:
            raise ValueError
    except ValueError:
        sys.exit(f"{name} must be a port number from 1 to 65535.")
    with socket.socket() as listener:
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            listener.bind(("127.0.0.1", port))
        except OSError as exc:
            sys.exit(f"Cannot bind {name}={port}. {exc}")
PY

python=backend/.venv/bin/python
if [[ ! -x "$python" ]]; then
  python3 -m venv backend/.venv
fi
requirements=$(sha256sum backend/requirements.txt)
installed=backend/.venv/.requirements
if [[ ! -f "$installed" || "$(<"$installed")" != "$requirements" ]]; then
  "$python" -m pip install --disable-pip-version-check -r backend/requirements.txt
  printf '%s\n' "$requirements" >"$installed"
fi
(cd frontend && "${yarn_cmd[@]}" install --frozen-lockfile --non-interactive)

pids=()
managed_mongo=false
cleanup() {
  for pid in "${pids[@]}"; do
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  done
  for pid in "${pids[@]}"; do
    wait "$pid" 2>/dev/null || true
  done
  if $managed_mongo; then
    docker compose stop mongo
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

has_mongo_url=$("$python" -c 'import os; from dotenv import load_dotenv; load_dotenv("backend/.env"); print(bool(os.environ.get("MONGO_URL")))')
if [[ "$has_mongo_url" == False ]]; then
  command -v docker >/dev/null || fail "Docker Compose is required to start the local MongoDB."
  running_mongo=$(docker compose ps --status running --quiet mongo) || fail "Cannot connect to Docker Compose."
  if [[ -z "$running_mongo" ]]; then
    managed_mongo=true
  fi
  docker compose --progress plain up --detach --wait --wait-timeout 90 mongo
fi

(cd backend && exec setsid .venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port "$backend_port") 9>&- &
pids+=("$!")
(cd frontend && export HOST=127.0.0.1 PORT="$frontend_port" BROWSER=none REACT_APP_BACKEND_URL="$backend_url"
  exec setsid "${yarn_cmd[@]}" start) 9>&- &
pids+=("$!")

printf 'Waiting for the app and prediction models to load.\n'
for ((attempt = 0; attempt < 180; attempt++)); do
  kill -0 "${pids[@]}" 2>/dev/null || fail "A service exited during startup. See its output above."
  if health=$(curl --noproxy '*' --fail --silent --max-time 2 "$backend_url/api/health"); then
    case "$("$python" -c 'import json, sys; data = json.load(sys.stdin); print(" ".join(data["models"].values()))' <<<"$health")" in
      *unavailable*) fail "A prediction model could not load. See the backend output above." ;;
      "ready ready")
        if curl --noproxy '*' --fail --silent --max-time 2 "$frontend_url/" >/dev/null; then
          printf '\nApp is ready at %s\nAPI docs are at %s/docs\nPress Ctrl+C to stop.\n\n' "$frontend_url" "$backend_url"
          wait -n "${pids[@]}" || true
          fail "A service stopped. See its output above."
        fi
        ;;
    esac
  fi
  sleep 1
done
fail "Startup timed out. See the service output above."
