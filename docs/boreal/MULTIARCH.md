# Building BOREAL for x86 and ARM

Status: 2026-12-15. Supported hardware: Op BOREAL ADR 0005 (accepted 2026-12-17): Raspberry Pi 5 8 GB with NVMe, or an Intel N100-class mini PC.

One source tree builds one image name for two architectures:

| Platform | Covers |
| --- | --- |
| `linux/amd64` | Intel and AMD 64-bit (the N100-class reference kit, laptops, most mini PCs) |
| `linux/arm64` | Raspberry Pi 5 (the ARM reference kit), Pi 4, Pi 3 on a 64-bit OS, other 64-bit ARM boards |

32-bit ARM is not built.

## How to build

```sh
cd bench
./build-multiarch.sh                       # both platforms from ../Dockerfile (normal internet)
./build-multiarch.sh --ubuntu              # both platforms from Dockerfile.ubuntu (locked-down network)
./build-multiarch.sh --platform linux/arm64 # one platform
./build-multiarch.sh --oci boreal.tar      # OCI archive instead of loading into Docker
```

- On a Pi or an x86 box, Docker builds its own architecture natively. To build the other one on the same machine, register QEMU once (Ubuntu: `apt install qemu-user-static`). Emulated builds are slow.
- The image is tagged `boreal/base-node:bench`. Loading both architectures into the local Docker needs the containerd image store, the default in Docker Engine 29.
- `../Dockerfile` (NOMAD's, with BOREAL labels) was already arch-aware: its Node base is a multi-arch index, go-pmtiles has a hash per arch, and `@openzim/libzim` downloads an arm64 libzim build. It has not been built here, because this workspace blocks Debian's mirrors and download.openzim.org.
- `Dockerfile.ubuntu` builds everything on Ubuntu 24.04 and compiles libzim from source, so it needs only Ubuntu's mirrors and the npm registry. libzim's source and the go-pmtiles tarballs come in as build contexts fetched by the script. `--extra-ca FILE` passes a CA bundle as a build secret for networks that inspect TLS.
- `build-prebuilt.sh` (amd64 only, host-built) is superseded by `build-multiarch.sh --ubuntu` and kept until the new path has run on real hardware.

## Images the bench uses

Checked with `docker buildx imagetools inspect` on 2026-12-15.

| Service | Image | amd64 | arm64 |
| --- | --- | --- | --- |
| Dashboard | `boreal/base-node` (built here) | yes | yes |
| Catalog server | `nginx:1.27-alpine` | yes | yes |
| Database | `mysql:8.0` | yes | yes |
| Cache | `redis:7-alpine` | yes | yes |
| Kiwix (installed from the dashboard) | `ghcr.io/kiwix/kiwix-serve:3.8.1` | yes | yes |

## Apps the dashboard can install

Not part of the Base node, but a user can install them. Same check, same date.

| App | Image | arm64 |
| --- | --- | --- |
| AI assistant | `ollama/ollama:0.33.3`, `qdrant/qdrant:v1.16` | yes |
| CyberChef, IT-Tools, Stirling PDF, Homebox, FlatNotes, File Browser, Calibre-Web, Kolibri, Vaultwarden, Jellyfin | as pinned in `admin/database/seeders/service_seeder.ts` | yes |
| Meshtastic web, MeshCore web | `ghcr.io/meshtastic/web:2.7.1`, `ghcr.io/axistem-dev/meshcore-web:v1.45.0` | yes |
| Excalidraw | `excalidraw/excalidraw:sha-4bfc5bb` | **no** (amd64 only). `excalidraw/excalidraw:latest` is multi-arch; pinning a newer multi-arch tag is the alternative |
| Translated Library | `ghcr.io/crosstalk-solutions/project-nomad-translate:0.1.2` | **no**, by design: its translation engine (Bergamot's intgemm) is x86-specific (`install/nomad-translate/Dockerfile`). No alternative on ARM for now |

On an arm64 node these two would fail to start. Hiding them on ARM is a later dashboard change.

## Test results (2026-12-15, cloud build machine)

The build machine is x86-64; arm64 ran under QEMU user-mode emulation.

| Check | amd64 | arm64 (emulated) |
| --- | --- | --- |
| `./build-multiarch.sh --ubuntu` builds both from one command | yes | yes (about 45 minutes under emulation) |
| Full bench stack starts (dashboard, catalog, MySQL, Redis), each container on that architecture | yes | yes |
| `./smoke-test.sh` | 8 of 8 | 8 of 8 |
| libzim native module opens the bundled Wikipedia ZIM (5,116 entries) | yes | yes |
| SQLite native module loads; go-pmtiles 1.30.2 runs | yes | yes |

Not tested:

- `../Dockerfile` (the normal-internet path), on either architecture. Debian's mirrors and download.openzim.org are blocked here.
- Kiwix on arm64. Its image has an arm64 build, but GitHub's container downloads are blocked here.
- Real ARM hardware, speed, memory and power. Emulation proves the image builds and starts; it says nothing about how a Pi performs. Memory use under QEMU (about 1.3 GB for the four containers) is not a guide to a real Pi.
- Content downloads and maps (blocked here, as before).

One emulation artifact: Redis 7 runs a start-up check for an old arm64 kernel bug, and under QEMU the check fails, so Redis refuses to start. The emulated run passed `--ignore-warnings ARM64-COW-BUG` to Redis through a throwaway compose override that is not in the repo. On a real Pi with a current kernel the check should pass; if it does not, update the kernel rather than silence the warning.

## Pi 3 as a rough ARM check

A Raspberry Pi 3 (Cortex-A53, 64-bit, 1 GB RAM) can run 64-bit Raspberry Pi OS Lite, Docker and this arm64 image. It is useful to confirm the image pulls and starts on real ARM hardware, not as a supported kit:

- 1 GB RAM is below NOMAD's 4 GB minimum. MySQL 8 alone takes a good share of it, so add 1 to 2 GB of swap before starting, and expect slow first starts.
- Use the 64-bit OS. The 32-bit OS cannot run arm64 images.
- No NVMe; storage is microSD or a USB 2.0 SSD, both slow. Fine for a smoke test, wrong for timing searches.
- Do not take its speed or power draw as a guide to the Pi 5.
