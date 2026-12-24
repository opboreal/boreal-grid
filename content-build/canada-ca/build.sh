#!/usr/bin/env bash
# Build Op BOREAL's canada.ca preparedness slice with zimit, then blank the
# Government of Canada's official symbols (see strip_symbols.py and README.md).
#
# Needs: Docker, about 5 GB free, a machine that can reach www.canada.ca.
# Run from this folder:   ./build.sh            (output in ./out)
#                         ./build.sh 300        (stop after 300 pages, for a quick test)
#
# Not yet run end to end: written 2026-12-23 in a workspace that could not reach
# canada.ca or pull the zimit image. Check the flags first with:
#   docker run --rm ghcr.io/openzim/zimit zimit --help
set -euo pipefail

cd "$(dirname "$0")"
PAGE_LIMIT="${1:-1500}"
# A Python with python-libzim, for strip_symbols.py (default: ~/boreal-venv/bin/python).
PYTHON="${PYTHON:-$HOME/boreal-venv/bin/python}"
"$PYTHON" -c "import libzim" 2>/dev/null || {
  echo "python-libzim is missing. Install it with:  $PYTHON -m pip install libzim" >&2
  exit 1
}
VERSION="$(date +%Y-%m)"
NAME="boreal_ca_canada-ca-preparedness"
OUT="$PWD/out"
mkdir -p "$OUT"

SEEDS="$(grep -v '^#' seeds.txt | grep -v '^$' | paste -sd, -)"

# In scope: the Get Prepared section in both languages, Health Canada's wildfire
# smoke pages and the public health emergency preparedness pages. extraHops=1
# also saves each in-scope page's direct links once (this is how the French
# version of each English page gets in, through its language link) without
# crawling further from them.
INCLUDE='https://www\.canada\.ca/(en/services/policing/emergencies/preparedness/get-prepared|fr/services/police/urgences/protection/preparez-vous|en/services/health/healthy-living/environment/air-quality/wildfire-smoke|en/public-health/services/emergency-preparedness)'
EXCLUDE='(\?|/news/|/search|/contact|/sitemap|\.pdf$|/en/revenue-agency|/fr/agence-revenu)'

# Docker often needs sudo; the rest of the script runs as you.
DOCKER=docker
docker info >/dev/null 2>&1 || DOCKER="sudo docker"

$DOCKER run --rm -v "$OUT:/output" ghcr.io/openzim/zimit zimit \
  --seeds "$SEEDS" \
  --name "${NAME}_raw" \
  --title "Canada.ca: Get prepared (EN/FR)" \
  --description "Government of Canada emergency preparedness pages, English and French" \
  --scopeType custom \
  --scopeIncludeRx "$INCLUDE" \
  --scopeExcludeRx "$EXCLUDE" \
  --extraHops 1 \
  --pageLimit "$PAGE_LIMIT" \
  --sizeLimit 4000000000 \
  --timeLimit 14400 \
  --workers 2 \
  --waitUntil domcontentloaded

RAW="$(ls -t "$OUT/${NAME}_raw"*.zim | head -1)"
[ -w "$RAW" ] || sudo chown "$(id -u):$(id -g)" "$OUT"/*.zim
echo "Crawl done: $RAW ($(du -h "$RAW" | cut -f1))"

"$PYTHON" strip_symbols.py "$RAW" --list
"$PYTHON" strip_symbols.py "$RAW" "$OUT/${NAME}_${VERSION}.zim"
sha256sum "$OUT/${NAME}_${VERSION}.zim" | tee "$OUT/${NAME}_${VERSION}.zim.sha256"
echo
echo "Next: open $OUT/${NAME}_${VERSION}.zim in Kiwix, check the header and footer show no"
echo "Canada wordmark or flag, check French pages are there, then publish with:"
echo "  python3 ../mark_ready.py $OUT/${NAME}_${VERSION}.zim"
