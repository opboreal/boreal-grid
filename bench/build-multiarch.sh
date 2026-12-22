#!/usr/bin/env bash
# Build the BOREAL dashboard image for amd64 (Intel and AMD) and arm64
# (Raspberry Pi 5 and other 64-bit ARM) from one source tree. Op BOREAL.
#
#   ./build-multiarch.sh                  both platforms, from ../Dockerfile
#   ./build-multiarch.sh --ubuntu         both platforms, from Dockerfile.ubuntu
#                                         (for networks that block Debian's
#                                         mirrors or download.openzim.org)
#   ./build-multiarch.sh --platform linux/arm64      one platform only
#   ./build-multiarch.sh --oci out.tar    write an OCI archive instead of
#                                         loading into the local Docker
#   --extra-ca FILE                       with --ubuntu: trust this CA bundle
#                                         while npm downloads (networks that
#                                         inspect TLS); passed as a build
#                                         secret, not kept in the image
#
# The image is tagged boreal/base-node:${BOREAL_VERSION:-bench}. Loading both
# platforms into the local Docker needs the containerd image store (the default
# in Docker Engine 29); otherwise use --oci or one --platform at a time.
#
# Building the other platform on one machine needs QEMU registered with the
# kernel (binfmt_misc). If `docker buildx ls` does not list the platform, set
# it up once, for example on Ubuntu: apt install qemu-user-static
# Emulated builds are slow: expect tens of minutes for the arm64 half.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(dirname "$HERE")"
WORK="${BOREAL_BUILD_DIR:-$HOME/boreal-build}"
PLATFORMS="linux/amd64,linux/arm64"
MODE=standard
OCI=""
EXTRA_CA=""
LIBZIM_VERSION=9.8.2
PMTILES_VERSION=1.30.2
TAG="boreal/base-node:${BOREAL_VERSION:-bench}"

while [ $# -gt 0 ]; do
  case "$1" in
    --ubuntu) MODE=ubuntu ;;
    --platform) PLATFORMS="$2"; shift ;;
    --oci) OCI="$2"; shift ;;
    --tag) TAG="$2"; shift ;;
    --extra-ca) EXTRA_CA="$2"; shift ;;
    -h|--help) sed -n '2,24p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

for p in ${PLATFORMS//,/ }; do
  if ! docker buildx ls | grep -q "${p#linux/}"; then
    echo "This Docker can't build $p yet (no QEMU/binfmt for it). See the notes at the top of this script." >&2
    exit 1
  fi
done

args=(--platform "$PLATFORMS" -t "$TAG"
      --build-arg VERSION="${BOREAL_VERSION:-$(cat "$REPO/VERSION")}"
      --build-arg VCS_REF="$(git -C "$REPO" rev-parse --short HEAD)"
      --build-arg BUILD_DATE="$(date -u +%Y-%m-%dT%H:%M:%SZ)")

if [ "$MODE" = ubuntu ]; then
  mkdir -p "$WORK/pmtiles-dl"
  if [ ! -d "$WORK/libzim-src-$LIBZIM_VERSION/.git" ]; then
    git clone -q --depth 1 --branch "$LIBZIM_VERSION" https://github.com/openzim/libzim "$WORK/libzim-src-$LIBZIM_VERSION"
  fi
  for a in x86_64 arm64; do
    t="go-pmtiles_${PMTILES_VERSION}_Linux_${a}.tar.gz"
    [ -s "$WORK/pmtiles-dl/$t" ] || curl -fsSL -o "$WORK/pmtiles-dl/$t" \
      "https://github.com/protomaps/go-pmtiles/releases/download/v${PMTILES_VERSION}/${t}"
  done   # hashes are checked inside the build
  args+=(-f "$HERE/Dockerfile.ubuntu" --network host
         --build-context "libzim-src=$WORK/libzim-src-$LIBZIM_VERSION"
         --build-context "pmtiles-dl=$WORK/pmtiles-dl")
  [ -z "$EXTRA_CA" ] || args+=(--secret "id=extra_ca,src=$EXTRA_CA")
else
  args+=(-f "$REPO/Dockerfile")
fi

if [ -n "$OCI" ]; then
  args+=(--output "type=oci,dest=$OCI")
else
  args+=(--load)
fi

echo "== building $TAG for $PLATFORMS ($MODE)"
docker buildx build "${args[@]}" "$REPO"
echo "Built $TAG for $PLATFORMS."
[ -n "$OCI" ] || echo "Start it with: BOREAL_PREBUILT=1 ./up.sh"
