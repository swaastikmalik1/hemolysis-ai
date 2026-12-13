#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname "${BASH_SOURCE[0]}")"

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

python_cmd=python3
if command -v python3.12 >/dev/null; then
  python_cmd=python3.12
fi
for cmd in "$python_cmd" node curl; do
  command -v "$cmd" >/dev/null || fail "Required command not found: $cmd"
done
"$python_cmd" - <<'PY'
import platform
import sys

if sys.version_info < (3, 12):
    sys.exit("Python 3.12 or newer is required.")
if sys.platform == "darwin" and platform.machine() == "x86_64" and sys.version_info >= (3, 14):
    sys.exit("An Intel Mac requires Python 3.12 or 3.13 for the model dependencies.")
PY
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
exec 9>>.runtime/run.lock

"$python_cmd" - "$frontend_port" "$backend_port" <<'PY'
import fcntl
import socket
import sys

# The shell holds the same file descriptor until the launcher exits.
try:
    fcntl.flock(9, fcntl.LOCK_EX | fcntl.LOCK_NB)
except BlockingIOError:
    sys.exit("The project is already running from this checkout.")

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
  "$python_cmd" -m venv backend/.venv
fi
requirements=$("$python" -c 'import hashlib; from pathlib import Path; print(hashlib.sha256(Path("backend/requirements.txt").read_bytes()).hexdigest())')
installed=backend/.venv/.requirements
if [[ ! -f "$installed" || "$(<"$installed")" != "$requirements" ]]; then
  "$python" -m pip install --disable-pip-version-check -r backend/requirements.txt
  printf '%s\n' "$requirements" >"$installed"
fi
(cd frontend && "${yarn_cmd[@]}" install --frozen-lockfile --non-interactive)

backend_pid=
frontend_pid=
managed_mongo=false
cleanup() {
  for pid in "$backend_pid" "$frontend_pid"; do
    [[ -n "$pid" ]] || continue
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  done
  for pid in "$backend_pid" "$frontend_pid"; do
    [[ -n "$pid" ]] || continue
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

new_session=("$python_cmd" -c 'import os, sys; os.setsid(); os.execvp(sys.argv[1], sys.argv[1:])')
(cd backend && exec "${new_session[@]}" .venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port "$backend_port") 9>&- &
backend_pid=$!
(cd frontend && export HOST=127.0.0.1 PORT="$frontend_port" BROWSER=none REACT_APP_BACKEND_URL="$backend_url"
  exec "${new_session[@]}" "${yarn_cmd[@]}" start) 9>&- &
frontend_pid=$!

printf 'Waiting for the app and prediction models to load.\n'
for ((attempt = 0; attempt < 180; attempt++)); do
  kill -0 "$backend_pid" "$frontend_pid" 2>/dev/null || fail "A service exited during startup. See its output above."
  if health=$(curl --noproxy '*' --fail --silent --max-time 2 "$backend_url/api/health"); then
    case "$("$python" -c 'import json, sys; data = json.load(sys.stdin); print(" ".join(data["models"].values()))' <<<"$health")" in
      *unavailable*) fail "A prediction model could not load. See the backend output above." ;;
      "ready ready")
        if curl --noproxy '*' --fail --silent --max-time 2 "$frontend_url/" >/dev/null; then
          printf '\nApp is ready at %s\nAPI docs are at %s/docs\nPress Ctrl+C to stop.\n\n' "$frontend_url" "$backend_url"
          while kill -0 "$backend_pid" "$frontend_pid" 2>/dev/null; do
            sleep 1
          done
          fail "A service stopped. See its output above."
        fi
        ;;
    esac
  fi
  sleep 1
done
fail "Startup timed out. See the service output above."
