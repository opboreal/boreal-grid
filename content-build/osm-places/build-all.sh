#!/usr/bin/env bash
# Build the Places layer for every province and territory from Geofabrik's
# OpenStreetMap extracts (Op BOREAL). About 6 GB of downloads in all; the
# extracts are kept in ./pbf so a rebuild only downloads what changed.
#
#   ./build-all.sh              all 13
#   ./build-all.sh ON QC NB     just these
#
# PYTHON points at a Python with pyosmium (default: ~/boreal-venv/bin/python).
set -euo pipefail
cd "$(dirname "$0")"
PYTHON="${PYTHON:-$HOME/boreal-venv/bin/python}"
"$PYTHON" -c "import osmium" 2>/dev/null || {
  echo "pyosmium is missing. Install it with:  $PYTHON -m pip install osmium" >&2
  exit 1
}

declare -A FILES=(
  [NL]=newfoundland-and-labrador [PE]=prince-edward-island [NS]=nova-scotia [NB]=new-brunswick
  [QC]=quebec [ON]=ontario [MB]=manitoba [SK]=saskatchewan [AB]=alberta
  [BC]=british-columbia [YT]=yukon [NT]=northwest-territories [NU]=nunavut
)
CODES=("$@")
[ ${#CODES[@]} -eq 0 ] && CODES=(NL PE NS NB QC ON MB SK AB BC YT NT NU)

mkdir -p pbf out
for code in "${CODES[@]}"; do
  name="${FILES[$code]:-}"
  [ -n "$name" ] || { echo "Unknown code $code" >&2; exit 1; }
  echo "== $code ($name)"
  # -z: only download when Geofabrik's file is newer than the one already here.
  if [ -f "pbf/$name-latest.osm.pbf" ]; then
    curl -fL -z "pbf/$name-latest.osm.pbf" -o "pbf/$name-latest.osm.pbf" \
      "https://download.geofabrik.de/north-america/canada/$name-latest.osm.pbf"
  else
    curl -fL -o "pbf/$name-latest.osm.pbf" \
      "https://download.geofabrik.de/north-america/canada/$name-latest.osm.pbf"
  fi
  "$PYTHON" build.py --pbf "pbf/$name-latest.osm.pbf" --province "$code" --out out
done
echo
echo "Done. Layers are in $(pwd)/out. Publish each with:"
echo "  python3 ../mark_ready.py out/places-ca-<code>-osm.geojson"
