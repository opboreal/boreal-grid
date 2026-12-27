#!/usr/bin/env bash
# Remove Op BOREAL from this machine, so the next ./up.sh is a clean install.
#
# Removes only BOREAL:
#   - every boreal_* container (the stack and the apps the dashboard installed)
#   - the boreal_default network
#   - the dashboard image boreal/base-node:*, and other images BOREAL used that
#     no remaining container uses and NOMAD's compose file doesn't list
#   - BOREAL's data folder (default /opt/boreal-bench) and bench/.env
# Never touches nomad_* containers, NOMAD's network, /opt/project-nomad or
# NOMAD's images, and never runs docker prune.
#
# It lists everything first and asks before deleting. It also asks whether to
# keep the downloaded packs (.zim) and maps: kept, they stay in
# BOREAL_STORAGE and the next install registers them without downloading.
#
#   sudo ./uninstall.sh              ask, then remove
#   sudo ./uninstall.sh --dry-run    only list what would be removed
#   sudo ./uninstall.sh --keep-content | --delete-content   answer the packs question up front
set -euo pipefail
cd "$(dirname "$0")"

DRY=0
CONTENT=ask
for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    --keep-content) CONTENT=keep ;;
    --delete-content) CONTENT=delete ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) echo "Unknown option: $a" >&2; exit 2 ;;
  esac
done

if [ "$DRY" = 0 ] && [ "$(id -u)" != 0 ]; then
  echo "Run it with sudo: sudo ./uninstall.sh" >&2
  exit 1
fi

# Where this install keeps its data (bench/.env, else the defaults).
BOREAL_DATA=/opt/boreal-bench
BOREAL_STORAGE=/opt/boreal-bench/storage
if [ -f .env ]; then
  v=$(grep -E '^BOREAL_DATA=' .env | tail -1 | cut -d= -f2- || true); [ -n "$v" ] && BOREAL_DATA=$v
  v=$(grep -E '^BOREAL_STORAGE=' .env | tail -1 | cut -d= -f2- || true); [ -n "$v" ] && BOREAL_STORAGE=$v
fi

# Refuse anything that isn't plainly a BOREAL folder.
check_dir() {
  case "$1" in
    /opt/project-nomad|/opt/project-nomad/*) echo "Stop: $1 is NOMAD's folder. Fix bench/.env first." >&2; exit 1 ;;
    /|/opt|/opt/|/home|/home/*/|/root|/var|/usr|/etc|"") echo "Stop: $1 is not a BOREAL data folder." >&2; exit 1 ;;
    /*) ;;
    *) echo "Stop: $1 is not an absolute path." >&2; exit 1 ;;
  esac
}
check_dir "$BOREAL_DATA"
check_dir "$BOREAL_STORAGE"

# An old BOREAL from before the rename ran as nomad_* with BOREAL's image. That
# is not something this script removes: SWAP-BACK-TO-NOMAD.md covers it.
old=$(docker ps -a --format '{{.Names}}\t{{.Image}}' | awk -F'\t' '$1 ~ /^nomad_/ && $2 ~ /^boreal\// {print $1}')
if [ -n "$old" ]; then
  echo "Stop: these nomad_* containers run a BOREAL image (an install from before 2026-12-18):" >&2
  echo "$old" >&2
  echo "This script won't touch nomad_* names. Those come from a test build before 2026-12-18 and must be removed by hand." >&2
  exit 1
fi

containers=$(docker ps -a --format '{{.Names}}' | grep '^boreal_' || true)
network=$(docker network ls --format '{{.Name}}' | grep -x 'boreal_default' || true)
# Images BOREAL's containers use, plus every boreal/base-node and ghcr.io/opboreal/base-node tag.
boreal_images=$( { for c in $containers; do docker inspect -f '{{.Config.Image}}' "$c"; done
                   docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '^(boreal|ghcr\.io/opboreal)/base-node:' || true ; } 2>/dev/null | sort -u )
nomad_compose_images=""
if [ -f /opt/project-nomad/compose.yml ]; then
  nomad_compose_images=$(grep -E '^\s*image:' /opt/project-nomad/compose.yml | awk '{print $2}' | tr -d "\"'" || true)
fi
# Containers that stay after BOREAL's are gone (NOMAD's and anything else).
other_images=$(docker ps -a --format '{{.Names}}\t{{.Image}}' | awk -F'\t' '$1 !~ /^boreal_/ {print $2}' | sort -u)
remove_images=""; keep_images=""
for img in $boreal_images; do
  if echo "$nomad_compose_images" | grep -qxF "$img" || echo "$other_images" | grep -qxF "$img"; then
    keep_images="$keep_images $img"
  else
    remove_images="$remove_images $img"
  fi
done

zims=""; maps_dir=""; content_size=""; map_tmps=""
if [ -d "$BOREAL_STORAGE" ]; then
  zims=$(find "$BOREAL_STORAGE/zim" -maxdepth 1 -name '*.zim' 2>/dev/null | sort || true)
  [ -d "$BOREAL_STORAGE/maps" ] && maps_dir="$BOREAL_STORAGE/maps"
  # Unfinished map downloads (name.pmtiles.tmp) are dropped either way.
  [ -n "$maps_dir" ] && map_tmps=$(find "$maps_dir" -type f -name '*.tmp' 2>/dev/null | sort || true)
  content_size=$( { echo "$zims"; echo "$maps_dir"; } | grep . | xargs -r du -sch 2>/dev/null | tail -1 | cut -f1 || true)
fi

echo "Op BOREAL uninstall. NOMAD (nomad_*, project-nomad_default, /opt/project-nomad) is not touched."
echo
echo "Containers to remove:";        echo "${containers:-  (none)}" | sed 's/^/  /'
echo "Network to remove:";           echo "${network:-  (none)}" | sed 's/^/  /'
echo "Images to remove:";            for i in ${remove_images:-"(none)"}; do echo "    $i"; done
[ -n "$keep_images" ] && { echo "Images kept (NOMAD or another container uses them):"; for i in $keep_images; do echo "    $i"; done; }
[ -d "$BOREAL_DATA" ] && echo "Data folder to remove: $BOREAL_DATA (database, settings, notes, uploads)"
[ "$BOREAL_STORAGE" != "$BOREAL_DATA/storage" ] && [ -d "$BOREAL_STORAGE" ] && echo "Storage folder to remove: $BOREAL_STORAGE"
[ -f .env ] && echo "Settings file to remove: bench/.env (the next ./up.sh writes new secrets)"
[ -n "${SUDO_USER:-}" ] && echo "Desktop icon to remove: Op BOREAL, for $SUDO_USER (the next sudo ./up.sh adds it back)"
echo
if [ -n "$zims$maps_dir" ]; then
  echo "Downloaded packs and maps (${content_size:-?}):"
  echo "$zims" | grep . | sed 's/^/    /' || true
  [ -n "$maps_dir" ] && echo "    $maps_dir/"
  if [ -n "$map_tmps" ]; then
    echo "Unfinished map downloads (deleted either way):"
    echo "$map_tmps" | while read -r f; do echo "    $f ($(du -sh "$f" 2>/dev/null | cut -f1))"; done
  fi
else
  echo "No downloaded packs or maps found."
fi

if [ -z "$containers$network$remove_images" ] && [ ! -d "$BOREAL_DATA" ] && [ ! -d "$BOREAL_STORAGE" ] && [ ! -f .env ]; then
  echo; echo "BOREAL is not installed here. Nothing to remove."; exit 0
fi
if [ "$DRY" = 1 ]; then echo; echo "Dry run: nothing removed."; exit 0; fi

if [ -n "$zims$maps_dir" ] && [ "$CONTENT" = ask ]; then
  echo
  read -r -p "Keep the downloaded packs and maps for the next install? [Y/n] " ans
  case "$ans" in n|N|no|NO) CONTENT=delete ;; *) CONTENT=keep ;; esac
fi
[ "$CONTENT" = ask ] && CONTENT=keep
echo
if [ -z "$zims$maps_dir" ]; then
  :
elif [ "$CONTENT" = keep ]; then
  echo "Packs and maps: KEPT in $BOREAL_STORAGE (zim/*.zim and maps/, without unfinished downloads). Everything else above is deleted."
else
  echo "Packs and maps: DELETED with the rest."
fi
read -r -p "Type yes to remove the items listed above: " ans
[ "$ans" = yes ] || { echo "Nothing removed."; exit 1; }

# 1. Containers: apps first, then the stack, by name only.
[ -n "$containers" ] && echo "$containers" | xargs -r docker rm -f >/dev/null && echo "Removed containers."
# 2. Network (fails harmlessly if something else still sits on it).
[ -n "$network" ] && docker network rm boreal_default >/dev/null && echo "Removed network boreal_default."
# 3. Images. docker refuses any image a container still uses; no -f on purpose.
for img in $remove_images; do
  docker image rm "$img" >/dev/null 2>&1 && echo "Removed image $img." || echo "Kept image $img (still in use)."
done
# 4. Data.
if [ "$CONTENT" = keep ] && [ -n "$zims$maps_dir" ]; then
  keep="$BOREAL_DATA.keep-$$"
  mkdir -p "$keep"
  [ -n "$zims" ] && { mkdir -p "$keep/zim"; echo "$zims" | while read -r f; do mv "$f" "$keep/zim/"; done; }
  [ -n "$maps_dir" ] && mv "$maps_dir" "$keep/maps"
  [ -d "$keep/maps" ] && find "$keep/maps" -type f -name '*.tmp' -delete
  rm -rf -- "${BOREAL_DATA:?}"
  [ -d "$BOREAL_STORAGE" ] && rm -rf -- "${BOREAL_STORAGE:?}"
  mkdir -p "$BOREAL_STORAGE"
  [ -d "$keep/zim" ] && mv "$keep/zim" "$BOREAL_STORAGE/zim"
  [ -d "$keep/maps" ] && mv "$keep/maps" "$BOREAL_STORAGE/maps"
  rmdir "$keep"
  echo "Removed $BOREAL_DATA; packs and maps kept in $BOREAL_STORAGE."
else
  rm -rf -- "${BOREAL_DATA:?}"
  [ -d "$BOREAL_STORAGE" ] && rm -rf -- "${BOREAL_STORAGE:?}"
  echo "Removed $BOREAL_DATA."
fi
rm -f .env
# Op BOREAL (2026-12-27): the desktop icon, for the person who ran sudo.
[ -f launcher/install-launcher.sh ] && { bash launcher/install-launcher.sh --remove || true; }
echo
echo "Done. NOMAD's containers now:"
docker ps -a --filter name='^nomad_' --format '  {{.Names}}\t{{.Status}}'
echo "Fresh install: sudo ./up.sh"
