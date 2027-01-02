#!/usr/bin/env bash
# Start the BOREAL bench Base node (Op BOREAL). Creates .env with random
# secrets on first run, then gets the dashboard image (downloads it in a
# release copy, builds it in a development copy) and starts the stack.
set -euo pipefail
cd "$(dirname "$0")"

# Docker, the Compose v2 plugin and the Docker service, before anything is written.
# shellcheck source-path=SCRIPTDIR
. ./docker-check.sh
boreal_docker_check || exit 1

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

# ADR 0008: a PIN for installing and rolling back updates from Settings, made once.
if ! grep -q '^BOREAL_UPDATE_PIN=' .env; then
  echo "BOREAL_UPDATE_PIN=$(od -An -N4 -tu4 /dev/urandom | tr -d ' ' | tail -c 7 | sed 's/^/000000/' | tail -c 7)" >> .env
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

# Where the dashboard image comes from, first match wins:
#   BOREAL_PREBUILT=1   an image you built yourself (./build-multiarch.sh), used as is
#   BOREAL_BUILD=1      build it here from this copy
#   bench/prebuilt-image (only in release copies from boreal-grid): download the
#                       release's image for this VERSION, and build here if that fails
#   otherwise           build it here (a development copy)
image_repo=""
if [ -f prebuilt-image ]; then
  image_repo=$(grep -vE '^\s*(#|$)' prebuilt-image | head -n 1 | tr -d '[:space:]' || true)
fi

if [ "${BOREAL_PREBUILT:-0}" = 1 ]; then
  # Images built by hand (build-prebuilt.sh, older builds) may carry the old :bench tag.
  if ! docker image inspect "boreal/base-node:$BOREAL_VERSION" >/dev/null 2>&1 \
     && docker image inspect boreal/base-node:bench >/dev/null 2>&1; then
    docker tag boreal/base-node:bench "boreal/base-node:$BOREAL_VERSION"
  fi
  docker compose up -d --no-build "$@"
elif [ "${BOREAL_BUILD:-0}" != 1 ] && [ -n "$image_repo" ]; then
  echo "Downloading the Op BOREAL $BOREAL_VERSION image ($image_repo:$BOREAL_VERSION)..."
  if docker pull "$image_repo:$BOREAL_VERSION" && docker tag "$image_repo:$BOREAL_VERSION" "boreal/base-node:$BOREAL_VERSION"; then
    docker compose up -d --no-build "$@"
  else
    echo "Couldn't download the image, so building it here instead (this can take an hour or more on small machines)." >&2
    docker compose up -d --build "$@"
  fi
else
  docker compose up -d --build "$@"
fi
echo "Dashboard: ${BOREAL_URL:-http://localhost:${BOREAL_PORT:-1867}}  (run ./smoke-test.sh to check it)"

# Op BOREAL (2026-12-27): put an "Op BOREAL" icon in the menu and on the desktop
# for the person who ran sudo, on machines with a desktop. The icon only starts
# the node and opens the dashboard; it never rebuilds (that stays ./up.sh).
# Skip with BOREAL_LAUNCHER=0 in bench/.env.
if [ "${BOREAL_LAUNCHER:-1}" != 0 ] && [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != root ] \
   && { [ -d /usr/share/xsessions ] || [ -d /usr/share/wayland-sessions ]; } \
   && [ -f launcher/install-launcher.sh ]; then
  bash launcher/install-launcher.sh || echo "Couldn't add the desktop icon; run ./launcher/install-launcher.sh later." >&2
fi
