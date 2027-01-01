#!/usr/bin/env bash
# Stop the bench stack. Data under BOREAL_DATA and BOREAL_STORAGE stays.
# Touches only boreal_* containers and the boreal_default network: NOMAD's
# nomad_* containers and project-nomad_default on the same machine are left alone.
set -euo pipefail
cd "$(dirname "$0")"
# shellcheck source-path=SCRIPTDIR
. ./docker-check.sh
boreal_docker_check || exit 1
# Apps the dashboard started itself (Kiwix and others) are not in this compose
# file. Remove them first, so compose can then remove the network they sit on.
apps=$(docker ps -a --format '{{.Names}}' | grep '^boreal_' | grep -vxE 'boreal_(admin|catalog|mysql|redis|dozzle)' || true)
if [ -n "$apps" ]; then
  # shellcheck disable=SC2086
  docker rm -f $apps >/dev/null
fi
docker compose down "$@"
