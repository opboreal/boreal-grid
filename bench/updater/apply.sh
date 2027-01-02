#!/bin/sh
# Op BOREAL updater, the part that swaps versions (ADR 0008 decision 4).
#
#   apply.sh update   FROM TO    move from the running FROM to the staged TO
#   apply.sh rollback FROM TO    go back from FROM to the earlier TO
#
# The dashboard starts it in a short-lived container (the docker:cli image,
# pinned by digest in the stamped manifest), with the Docker socket and the Op
# BOREAL folder mounted at the same paths as on the host, so it keeps running
# while the dashboard itself restarts. The dashboard has already checked every
# file and pulled every image by digest before this runs.
#
# update:   back up the database, start TO, wait until the dashboard is healthy,
#           then point `current` at TO. If TO doesn't come up, restore the
#           backup and start FROM again.
# rollback: restore the backup taken before the update to FROM, start TO.
# Local files (downloaded content, notes, Beacon's messages) are never touched.
# POSIX sh: the docker:cli image has busybox, not bash.
set -eu

MODE=${1:?mode}; FROM=${2:?from}; TO=${3:?to}
HOME_DIR=${BOREAL_HOME:-/opt/opboreal}
STATE="$HOME_DIR/state"
HEALTH_WAIT=${BOREAL_HEALTH_WAIT:-300}
mkdir -p "$STATE" "$HOME_DIR/backups"

case "$FROM$TO" in *[!0-9A-Za-z.-]*) echo "bad version" >&2; exit 2 ;; esac

now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
log() { echo "[$(now)] $*" | tee -a "$STATE/update-log"; }
status() {   # stage progress message
  printf '{"stage":"%s","progress":%s,"message":"%s","timestamp":"%s","mode":"%s","from":"%s","to":"%s"}\n' \
    "$1" "$2" "$3" "$(now)" "$MODE" "$FROM" "$TO" > "$STATE/update-status.tmp"
  mv "$STATE/update-status.tmp" "$STATE/update-status"
}

compose() {   # version, then compose arguments
  v=$1; shift
  BOREAL_VERSION=$v docker compose -p boreal \
    --project-directory "$HOME_DIR/releases/$v/bench" \
    -f "$HOME_DIR/releases/$v/bench/compose.yaml" \
    --env-file "$HOME_DIR/config/bench.env" "$@"
}

# Point each image tag the compose file uses at the digest in that version's
# stamped manifest (the dashboard's own image is tagged by version already).
retag() {
  m="$HOME_DIR/releases/$1/catalog/releases/$1/manifest.json"
  [ -f "$m" ] || return 0
  grep -o '"service":"[^"]*","ref":"[^"]*","digest":"sha256:[0-9a-f]*"' "$m" \
    | sed 's/^"service":"\([^"]*\)","ref":"\([^"]*\)","digest":"\([^"]*\)"$/\1 \2 \3/' \
    | while read -r svc ref digest; do
        case "$svc" in
          admin) docker tag "${ref%:*}@$digest" "boreal/base-node:$1" ;;
          updater) ;;
          *) docker tag "${ref%:*}@$digest" "$ref" ;;
        esac
      done
}

healthy() {   # wait until boreal_admin reports healthy
  i=0
  while [ "$i" -lt "$HEALTH_WAIT" ]; do
    s=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' boreal_admin 2>/dev/null || true)
    [ "$s" = healthy ] && return 0
    sleep 5; i=$((i + 5))
  done
  return 1
}

db() { docker exec -i boreal_mysql sh -c "exec $1 -uroot -p\"\$MYSQL_ROOT_PASSWORD\" $2"; }

restore() {   # backup file
  log "Restoring the database from $(basename "$1")"
  gunzip -c "$1" | db mysql ""
}

start_version() {   # version
  retag "$1"
  compose "$1" up -d --no-build
}

: > "$STATE/update-log"
log "Op BOREAL $MODE: $FROM -> $TO"

if [ "$MODE" = update ]; then
  backup="$HOME_DIR/backups/db-$FROM-before-$TO-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
  status starting 80 "Backing up the database"
  if ! db mysqldump "--all-databases --single-transaction --routines --events" | gzip > "$backup" \
     || [ "$(gunzip -c "$backup" | head -c 200 | wc -c)" -lt 50 ]; then
    rm -f "$backup"
    status error 0 "Couldn't back up the database, so nothing was changed. Still on $FROM."
    log "Database backup failed; stopping before any change."
    exit 1
  fi
  log "Database backed up to $backup"
  status recreating 85 "Starting $TO"
  if start_version "$TO" && healthy; then
    ln -sfn "releases/$TO" "$HOME_DIR/current"
    printf '{"from":"%s","to":"%s","backup":"%s","at":"%s"}\n' "$FROM" "$TO" "$backup" "$(now)" > "$STATE/last-update.json"
    status complete 100 "Op BOREAL $TO is running. The previous version is kept for rollback."
    log "Done: $TO is healthy."
    exit 0
  fi
  log "$TO did not become healthy; going back to $FROM."
  status recreating 90 "$TO didn't start cleanly; going back to $FROM"
  compose "$TO" stop admin >/dev/null 2>&1 || true
  restore "$backup" || log "Database restore failed."
  if start_version "$FROM" && healthy; then
    status error 0 "The update to $TO didn't start cleanly, so Op BOREAL went back to $FROM. Nothing was lost."
  else
    status error 0 "The update to $TO failed and $FROM didn't come back either. See the update log."
  fi
  exit 1
fi

if [ "$MODE" = rollback ]; then
  backup=$(sed -n 's/.*"backup":"\([^"]*\)".*/\1/p' "$STATE/last-update.json" 2>/dev/null || true)
  [ -n "$backup" ] && [ -f "$backup" ] || { status error 0 "No backup from the last update was found, so nothing was changed."; exit 1; }
  status recreating 50 "Going back to $TO"
  compose "$FROM" stop admin >/dev/null 2>&1 || true
  restore "$backup" || { status error 0 "Couldn't restore the database; still on $FROM."; start_version "$FROM" || true; exit 1; }
  if start_version "$TO" && healthy; then
    ln -sfn "releases/$TO" "$HOME_DIR/current"
    rm -f "$STATE/last-update.json"
    status complete 100 "Op BOREAL is back on $TO."
    exit 0
  fi
  status error 0 "$TO didn't start after the rollback. See the update log."
  exit 1
fi

echo "unknown mode $MODE" >&2
exit 2
