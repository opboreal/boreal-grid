#!/usr/bin/env bash
# Build the BOREAL dashboard image on a host whose network blocks what the
# normal ../Dockerfile downloads at build time (Debian mirrors and the libzim
# binary from download.openzim.org). Op BOREAL.
#
# Needs: Ubuntu 24.04 amd64 host, Node 22, Docker, internet to npm, GitHub and
# Ubuntu's mirrors. It builds libzim 9.8.2 from source (the version
# @openzim/libzim 4.7.0 expects), installs the npm packages with that libzim,
# builds the dashboard, then packs it into an Ubuntu-based image tagged
# boreal/base-node:bench. On a normal internet connection use ../Dockerfile.
#
# Superseded (2026-12-16) by ./build-multiarch.sh --ubuntu, which does the same
# inside Docker for amd64 and arm64. Kept until that path has run on hardware.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(dirname "$HERE")"
WORK="${BOREAL_BUILD_DIR:-$HOME/boreal-build}"
LIBZIM_VERSION=9.8.2
PMTILES_VERSION=1.30.2
PMTILES_SHA256=2cd3aa18868297fc88425038f794efdc0995e0275f4ca16fa496dd79e245a40c
NODEDIR="$(dirname "$(dirname "$(command -v node)")")"
mkdir -p "$WORK"

echo "== build tools"
sudo_() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi; }
sudo_ env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
  build-essential meson ninja-build pkg-config git \
  liblzma-dev libzstd-dev libxapian-dev libicu-dev zlib1g-dev >/dev/null

echo "== libzim $LIBZIM_VERSION from source"
if [ ! -f "$WORK/libzim/lib/x86_64-linux-gnu/libzim.so.9" ]; then
  rm -rf "$WORK/libzim-src" "$WORK/libzim-build"
  git clone -q --depth 1 --branch "$LIBZIM_VERSION" https://github.com/openzim/libzim "$WORK/libzim-src"
  meson setup "$WORK/libzim-build" "$WORK/libzim-src" --prefix="$WORK/libzim" \
    --libdir=lib/x86_64-linux-gnu --buildtype=release -Dtests=false -Dexamples=false -Ddoc=false >/dev/null
  ninja -C "$WORK/libzim-build" install >/dev/null
fi

echo "== npm packages (install scripts run by hand below)"
cd "$REPO/admin"
npm ci --ignore-scripts --no-audit --no-fund
LZ=node_modules/@openzim/libzim
mkdir -p "$LZ/download/lib"
cp -a "$WORK/libzim/include" "$LZ/download/"
cp -a "$WORK/libzim/lib/x86_64-linux-gnu" "$LZ/download/lib/"
(cd "$LZ" && npm_config_nodedir="$NODEDIR" npx --no-install node-gyp rebuild >/dev/null && node bundle-libzim.js)
npm_config_nodedir="$NODEDIR" npm rebuild better-sqlite3 cpu-features esbuild msgpackr-extract protobufjs ssh2 tesseract.js @swc/core

echo "== dashboard build"
cp -a app/data "$WORK/data-backup"
npm run gen:curated-data
node ace build
rm -rf app/data && mv "$WORK/data-backup" app/data   # keep the committed files unchanged

echo "== image context"
CTX="$WORK/context"
rm -rf "$CTX" && mkdir -p "$CTX"
cp -a build "$CTX/app"
cp -a node_modules "$CTX/app/node_modules"
(cd "$CTX/app" && npm prune --omit=dev --ignore-scripts --no-audit --no-fund >/dev/null)
cp -a docs "$CTX/app/docs"
cp "$REPO/README.md" "$CTX/app/README.md"
mkdir -p "$CTX/assets/calibre" "$CTX/assets/seed"
cp "$REPO/install/calibre-empty-library/metadata.db" "$CTX/assets/calibre/"
cp "$REPO/install/wikipedia_en_100_mini_2026-01.zim" "$CTX/assets/seed/"
cp "$REPO/install/entrypoint.sh" "$CTX/entrypoint.sh"
T="go-pmtiles_${PMTILES_VERSION}_Linux_x86_64.tar.gz"
curl -fsSL -o "$WORK/$T" "https://github.com/protomaps/go-pmtiles/releases/download/v${PMTILES_VERSION}/${T}"
echo "${PMTILES_SHA256}  $WORK/$T" | sha256sum -c -
tar -xzf "$WORK/$T" -C "$CTX" pmtiles
cp "$HERE/Dockerfile.prebuilt" "$CTX/Dockerfile"

echo "== image"
docker build --network host -t boreal/base-node:bench \
  --build-arg VERSION="${BOREAL_VERSION:-$(cat "$REPO/VERSION")}" \
  --build-arg VCS_REF="$(git -C "$REPO" rev-parse --short HEAD)" "$CTX"
echo "Built boreal/base-node:bench. Start it with: BOREAL_PREBUILT=1 ./up.sh"
