#!/usr/bin/env bash
# Checks a running bench Base node (Op BOREAL). Exit code is the number of failed checks.
set -uo pipefail
BASE="${BOREAL_URL:-http://localhost:${BOREAL_PORT:-1867}}"
fail=0

# Most checks ask Docker directly. Without access (no sudo on most Linux boxes)
# they would all fail for that reason alone, so say so and stop.
if ! docker info >/dev/null 2>&1; then
  echo "Can't reach Docker from this shell. Run it with sudo: sudo ./smoke-test.sh" >&2
  exit 1
fi
# Right after ./up.sh the dashboard can take a minute or two to start (first start sets up
# its database). Wait for it, so an early run doesn't report a healthy install as broken.
# BOREAL_WAIT=0 skips the wait.
wait_max="${BOREAL_WAIT:-120}"
if [ "$wait_max" -gt 0 ] && ! curl -fsS "$BASE/api/health" >/dev/null 2>&1; then
  printf 'Waiting up to %ss for the dashboard to start' "$wait_max"
  waited=0
  until curl -fsS "$BASE/api/health" >/dev/null 2>&1; do
    if [ "$waited" -ge "$wait_max" ]; then printf ' ... not up yet, checking anyway\n'; break; fi
    sleep 5; waited=$((waited+5)); printf '.'
  done
  [ "$waited" -lt "$wait_max" ] && printf ' up after %ss\n' "$waited"
fi

check() { # name, command...
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then echo "PASS  $name"; else echo "FAIL  $name"; fail=$((fail+1)); fi
}

check "dashboard health endpoint"   curl -fsS "$BASE/api/health"
check "dashboard home page"         curl -fsS "$BASE/home"
check "home page says BOREAL"       sh -c "curl -fsS '$BASE/home' | grep -q BOREAL"
check "catalog served (en)"         docker exec boreal_admin sh -c "curl -fsS http://catalog/catalog/en/kiwix-categories.json"
check "catalog served (fr)"         docker exec boreal_admin sh -c "curl -fsS http://catalog/catalog/fr/kiwix-categories.json"
check "map listing served"          docker exec boreal_admin sh -c "curl -fsS http://catalog/catalog/maps/index.json"
# 2026-12-22: the dashboard reads the published catalog, else the shipped copy;
# either way it must list packs and Wikipedia options.
check "dashboard lists catalog packs" sh -c "curl -fsS '$BASE/api/zim/curated-categories' | grep -q '\"slug\"'"
check "dashboard lists Wikipedia"     sh -c "curl -fsS '$BASE/api/zim/wikipedia' | grep -q '\"options\"'"
check "seed Wikipedia ZIM in image" docker exec boreal_admin test -s /app/assets/seed/wikipedia_en_100_mini_2026-01.zim
check "upstream self-update off"    sh -c "docker exec boreal_admin printenv BOREAL_UPSTREAM_UPDATES | grep -qx false"
check "own names (boreal_admin)"     docker inspect boreal_admin
check "own network (boreal_default)" sh -c "docker inspect -f '{{json .NetworkSettings.Networks}}' boreal_admin | grep -q '\"boreal_default\"'"

check "version matches VERSION file" sh -c "docker exec boreal_admin cat /app/version.json | grep -q '\"$(cat "$(dirname "$0")/../VERSION")\"'"
check "log viewer (boreal_dozzle)"   docker inspect boreal_dozzle
echo "$fail check(s) failed"
exit "$fail"
