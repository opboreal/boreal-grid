#!/usr/bin/env bash
# Start the BOREAL bench Base node (Op BOREAL). Creates .env with random
# secrets on first run, then builds and starts the stack.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  rand() { head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
  {
    echo "APP_KEY=$(rand 32)"
    echo "DB_PASSWORD=$(rand 24)"
    echo "MYSQL_ROOT_PASSWORD=$(rand 24)"
    echo "BOREAL_STORAGE=${BOREAL_STORAGE:-/opt/boreal-bench/storage}"
    echo "BOREAL_DATA=${BOREAL_DATA:-/opt/boreal-bench}"
  } > .env
  chmod 600 .env
  echo "Wrote bench/.env (keep it out of git)."
fi

set -a; . ./.env; set +a

# The version shown in the dashboard footer comes from the VERSION file at the repo root.
export BOREAL_VERSION="${BOREAL_VERSION:-$(cat ../VERSION)}"

# Op BOREAL shares the machine with NOMAD: never put its data in NOMAD's folder.
for dir in "$BOREAL_STORAGE" "$BOREAL_DATA"; do
  case "$dir" in
    /opt/project-nomad|/opt/project-nomad/*)
      echo "Stop: $dir is NOMAD's folder. Set BOREAL_STORAGE and BOREAL_DATA in bench/.env to a BOREAL folder (default /opt/boreal-bench)." >&2
      exit 1 ;;
  esac
done

# Port check, unless BOREAL is the one already holding it (a restart).
port="${BOREAL_PORT:-1867}"
if ! docker ps --format '{{.Names}}' | grep -qx boreal_admin; then
  if (command -v ss >/dev/null && ss -ltnH "sport = :$port" | grep -q .) ; then
    echo "Stop: something already listens on port $port. Free it or set BOREAL_PORT in bench/.env." >&2
    exit 1
  fi
fi

mkdir -p "$BOREAL_STORAGE" "$BOREAL_DATA/mysql" "$BOREAL_DATA/redis"

if [ "${BOREAL_PREBUILT:-0}" = 1 ]; then
  # Image already built by ./build-prebuilt.sh
  docker compose up -d --no-build "$@"
else
  docker compose up -d --build "$@"
fi
echo "Dashboard: ${BOREAL_URL:-http://localhost:${BOREAL_PORT:-1867}}  (run ./smoke-test.sh to check it)"
