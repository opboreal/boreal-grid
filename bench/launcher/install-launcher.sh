#!/usr/bin/env bash
# Add (or remove) the "Op BOREAL" icon in the applications menu and on the
# desktop (added 2026-12-27). The icon runs launcher/opboreal-launch.sh: it
# starts the node if it's stopped and opens the dashboard. Right-click it for
# "Open the dashboard" and "Stop Op BOREAL".
#
#   ./launcher/install-launcher.sh             for you
#   sudo ./launcher/install-launcher.sh        for the person who ran sudo
#   ./launcher/install-launcher.sh --remove    take the icon away again
#   ./launcher/install-launcher.sh --no-desktop   menu only, no desktop icon
#
# ./up.sh runs it for you when you start it with sudo from a desktop session
# (set BOREAL_LAUNCHER=0 in bench/.env to skip). Writes only into that person's
# home folder: ~/.local/share/applications, ~/.local/share/icons and ~/Desktop.
set -euo pipefail

SELF=$(readlink -f "$0")
LAUNCHER_DIR=$(dirname "$SELF")
BENCH_DIR=$(dirname "$LAUNCHER_DIR")
LAUNCH="$LAUNCHER_DIR/opboreal-launch.sh"
ICON_SRC="$BENCH_DIR/../admin/public/favicon-512x512.png"

REMOVE=0
DESKTOP=1
PORT=""
for a in "$@"; do
  case "$a" in
    --remove) REMOVE=1 ;;
    --no-desktop) DESKTOP=0 ;;
    --port=*) PORT=${a#--port=} ;;
    -h|--help) sed -n '2,16p' "$SELF"; exit 0 ;;
    *) echo "Unknown option: $a" >&2; exit 2 ;;
  esac
done

# Whose home: the person behind sudo, else whoever runs this.
TARGET_USER=$(id -un)
if [ "$(id -u)" = 0 ] && [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != root ]; then
  TARGET_USER=$SUDO_USER
fi
if [ "$TARGET_USER" = root ]; then
  echo "Skipping the desktop icon: run this as yourself, or with sudo from your own account." >&2
  exit 0
fi
TARGET_HOME=$(getent passwd "$TARGET_USER" | cut -d: -f6)
[ -d "$TARGET_HOME" ] || { echo "No home folder for $TARGET_USER." >&2; exit 1; }

as_user() {
  if [ "$(id -un)" = "$TARGET_USER" ]; then "$@"; else sudo -u "$TARGET_USER" "$@"; fi
}

APPS_DIR="$TARGET_HOME/.local/share/applications"
ICON_DIR="$TARGET_HOME/.local/share/icons/hicolor/512x512/apps"
ICON="$ICON_DIR/opboreal.png"
ENTRY="$APPS_DIR/opboreal.desktop"

# The desktop folder in the person's own language (Desktop, Bureau, ...).
DESKTOP_DIR=""
if command -v xdg-user-dir >/dev/null 2>&1; then
  DESKTOP_DIR=$(as_user env HOME="$TARGET_HOME" xdg-user-dir DESKTOP 2>/dev/null || true)
fi
[ -n "$DESKTOP_DIR" ] && [ "$DESKTOP_DIR" != "$TARGET_HOME" ] || DESKTOP_DIR="$TARGET_HOME/Desktop"

if [ "$REMOVE" = 1 ]; then
  rm -f "$ENTRY" "$ICON" "$DESKTOP_DIR/opboreal.desktop"
  echo "Removed the Op BOREAL icon for $TARGET_USER."
  exit 0
fi

[ -x "$LAUNCH" ] || chmod +x "$LAUNCH"

# Bake in the port when we can read bench/.env (it belongs to root), so the
# icon opens the right address without needing a password just to read it.
if [ -z "$PORT" ] && [ -r "$BENCH_DIR/.env" ]; then
  PORT=$(grep -E '^BOREAL_PORT=' "$BENCH_DIR/.env" | tail -1 | cut -d= -f2- | tr -dc '0-9' || true)
fi
case "$PORT" in ''|*[!0-9]*) PORT=1867 ;; esac

as_user mkdir -p "$APPS_DIR" "$ICON_DIR"
icon_line="Icon=applications-internet"
if [ -f "$ICON_SRC" ]; then
  as_user cp "$ICON_SRC" "$ICON"
  icon_line="Icon=$ICON"
fi

entry=$(cat <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Op BOREAL
Comment=Start the Op BOREAL node and open its dashboard
Comment[fr]=Démarrer le nœud Op BOREAL et ouvrir son tableau de bord
Exec="$LAUNCH" start --port $PORT
$icon_line
Terminal=false
Categories=Network;Education;
Keywords=offline;resilience;kiwix;maps;
StartupNotify=false
Actions=open;stop;

[Desktop Action open]
Name=Open the dashboard
Name[fr]=Ouvrir le tableau de bord
Exec="$LAUNCH" open --port $PORT

[Desktop Action stop]
Name=Stop Op BOREAL
Name[fr]=Arrêter Op BOREAL
Exec="$LAUNCH" stop --port $PORT
EOF
)

printf '%s\n' "$entry" | as_user tee "$ENTRY" >/dev/null
as_user chmod 755 "$ENTRY"
command -v update-desktop-database >/dev/null 2>&1 && as_user update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
echo "Added Op BOREAL to the applications menu for $TARGET_USER."

if [ "$DESKTOP" = 1 ] && [ -d "$DESKTOP_DIR" ]; then
  printf '%s\n' "$entry" | as_user tee "$DESKTOP_DIR/opboreal.desktop" >/dev/null
  as_user chmod 755 "$DESKTOP_DIR/opboreal.desktop"
  # GNOME (Ubuntu) shows a desktop launcher as runnable only once it's trusted.
  # This needs the person's own session; if it doesn't take, right-click the
  # icon once and choose "Allow Launching".
  if command -v gio >/dev/null 2>&1; then
    as_user gio set "$DESKTOP_DIR/opboreal.desktop" metadata::trusted true >/dev/null 2>&1 || true
  fi
  echo "Added the icon to $DESKTOP_DIR (if it shows as a file, right-click it and choose Allow Launching)."
fi
