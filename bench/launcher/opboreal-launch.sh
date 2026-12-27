#!/usr/bin/env bash
# Op BOREAL desktop launcher (added 2026-12-27).
#
# What the "Op BOREAL" desktop icon runs. It never builds, downloads or updates
# anything: that is ./up.sh. It only:
#   start (default)  starts Docker and the node's containers if they're stopped,
#                    waits for the dashboard, then opens it in the browser
#   stop             stops the node's containers (data stays); handy on a laptop
#                    that needs its memory back. "start" brings them back.
#   open             just opens the dashboard
#
#   ./opboreal-launch.sh [start|stop|open] [--port N]
#
# When this user can't reach Docker (the node was installed with sudo), it asks
# for the password once with the desktop's own prompt (pkexec), for the Docker
# step only. NOMAD's nomad_* containers are never touched.
set -uo pipefail

SELF=$(readlink -f "$0")
BENCH_DIR=$(dirname "$(dirname "$SELF")")
ACTION=start
PORT=""
AS_ROOT=0

while [ $# -gt 0 ]; do
  case "$1" in
    start|stop|open) ACTION=$1 ;;
    --port) PORT=${2:-}; shift ;;
    --port=*) PORT=${1#--port=} ;;
    --as-root) AS_ROOT=1 ;;
    -h|--help) sed -n '2,17p' "$SELF"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

# Port: --port, else bench/.env (when readable), else 1867.
if [ -z "$PORT" ] && [ -r "$BENCH_DIR/.env" ]; then
  PORT=$(grep -E '^BOREAL_PORT=' "$BENCH_DIR/.env" | tail -1 | cut -d= -f2- | tr -dc '0-9' || true)
fi
case "$PORT" in ''|*[!0-9]*) PORT=1867 ;; esac
URL="http://localhost:$PORT"

say() {
  # Desktop notification when there is a desktop; the terminal otherwise.
  echo "$1"
  if [ "$AS_ROOT" = 0 ] && command -v notify-send >/dev/null 2>&1; then
    notify-send -a "Op BOREAL" "Op BOREAL" "$1" 2>/dev/null || true
  fi
}

fail() {
  echo "$1" >&2
  if [ "$AS_ROOT" = 0 ]; then
    if command -v zenity >/dev/null 2>&1; then
      zenity --error --title="Op BOREAL" --text="$1" 2>/dev/null || true
    elif command -v notify-send >/dev/null 2>&1; then
      notify-send -u critical -a "Op BOREAL" "Op BOREAL" "$1" 2>/dev/null || true
    fi
  fi
  exit 1
}

# ---- The Docker part (runs as this user, or as root through pkexec) ----------
docker_step() {
  cd "$BENCH_DIR" || exit 1
  if ! docker info >/dev/null 2>&1; then
    if command -v systemctl >/dev/null 2>&1; then
      systemctl start docker >/dev/null 2>&1 || true
      for _ in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 1; done
    fi
    docker info >/dev/null 2>&1 || exit 3
  fi

  # Apps the dashboard installed (Kiwix, AI and others). Benchmark containers
  # are short-lived and never restarted here.
  apps() {
    docker ps -a --format '{{.Names}}' | grep '^boreal_' \
      | grep -vxE 'boreal_(admin|catalog|mysql|redis|dozzle)' | grep -v '^boreal_benchmark_' || true
  }

  case "$ACTION" in
    start)
      # Not installed yet: the caller says so (exit 4).
      grep -qx boreal_admin < <(docker ps -a --format '{{.Names}}') || exit 4
      docker compose start >/dev/null || exit 5
      stopped=$(docker ps -a --filter status=exited --filter status=created --format '{{.Names}}' \
        | grep -xF -f <(apps) || true)
      # shellcheck disable=SC2086
      [ -n "$stopped" ] && docker start $stopped >/dev/null
      ;;
    stop)
      running=$(apps)
      # shellcheck disable=SC2086
      [ -n "$running" ] && docker stop $running >/dev/null
      docker compose stop >/dev/null || exit 5
      ;;
  esac
  exit 0
}

if [ "$AS_ROOT" = 1 ]; then
  docker_step
fi

run_docker_step() {
  if docker info >/dev/null 2>&1; then
    (docker_step)
  elif command -v pkexec >/dev/null 2>&1 && [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
    pkexec "$SELF" "$ACTION" --port "$PORT" --as-root
  elif [ -t 0 ] && command -v sudo >/dev/null 2>&1; then
    sudo "$SELF" "$ACTION" --port "$PORT" --as-root
  else
    return 6
  fi
}

dashboard_up() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsS -m 3 "$URL/api/health" >/dev/null 2>&1
  elif command -v wget >/dev/null 2>&1; then
    wget -q -T 3 -O /dev/null "$URL/api/health"
  else
    (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null
  fi
}

open_dashboard() {
  if command -v xdg-open >/dev/null 2>&1 && [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
    xdg-open "$URL" >/dev/null 2>&1 &
  else
    echo "Open $URL in a browser."
  fi
}

case "$ACTION" in
  open)
    open_dashboard
    ;;
  stop)
    run_docker_step; rc=$?
    case $rc in
      0) say "Op BOREAL is stopped. Your packs, maps and settings are kept." ;;
      126|127) fail "Op BOREAL wasn't stopped: the password prompt was closed." ;;
      *) fail "Op BOREAL couldn't be stopped (code $rc). In a terminal: cd $BENCH_DIR && sudo ./down.sh" ;;
    esac
    ;;
  start)
    if dashboard_up; then
      open_dashboard
      exit 0
    fi
    say "Starting Op BOREAL…"
    run_docker_step; rc=$?
    case $rc in
      0) ;;
      3) fail "Docker isn't running and couldn't be started. Restart the computer, or run 'sudo systemctl start docker'." ;;
      4) fail "Op BOREAL isn't installed here yet. In a terminal: cd $BENCH_DIR && sudo ./up.sh" ;;
      126|127) fail "Op BOREAL wasn't started: the password prompt was closed." ;;
      *) fail "Op BOREAL couldn't be started (code $rc). In a terminal: cd $BENCH_DIR && sudo ./up.sh" ;;
    esac
    # The dashboard can take a couple of minutes on a small machine.
    for _ in $(seq 1 90); do
      dashboard_up && break
      sleep ${BOREAL_LAUNCH_POLL:-2}
    done
    if dashboard_up; then
      open_dashboard
    else
      fail "Op BOREAL started, but the dashboard isn't answering on $URL yet. Wait a minute and click the icon again."
    fi
    ;;
esac
