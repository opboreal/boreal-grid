# BOREAL bench Base node

A Base node you can run on one Linux machine with Docker, to test the dashboard,
the BOREAL catalog and content installs before there is field hardware.

Supported hardware (Op BOREAL ADR 0005): a Raspberry Pi 5
(8 GB) with an NVMe SSD, or an Intel N100-class mini PC. Anything else may work
and is community supported. The image builds for amd64 and arm64 from the same
source (`./build-multiarch.sh`, see `docs/boreal/MULTIARCH.md`), so the same
compose file runs on either.

## Needs

- Docker Engine with the compose plugin, on any 64-bit Linux (Ubuntu, Debian,
  Mint, Raspberry Pi OS, Fedora, Arch...; distributions other than Ubuntu,
  Debian and Raspberry Pi OS are community supported). `docker compose version` must print a version.
  `up.sh` and `down.sh` check this first (`docker-check.sh`) and say which package to install if it's missing.
- About 10 GB free disk to start (more as you add content)
- Internet the first time (to download or build the image and pull MySQL, Redis and nginx).
  After that the node runs offline, apart from content you choose to download.

## Run it

```sh
cd bench
./up.sh            # first run writes bench/.env with random secrets, then builds and starts
./smoke-test.sh    # checks the dashboard, catalog and seed content
```

Open http://localhost:1867. Stop with `./down.sh`.

Desktop icon: `sudo ./up.sh` adds an **Op BOREAL** icon to the applications menu and the desktop for
the person who ran sudo, on machines with a desktop (`BOREAL_LAUNCHER=0` in `bench/.env` skips it).
It runs `launcher/opboreal-launch.sh`, which starts Docker and the node's containers if they are
stopped, waits for the dashboard and opens it; right-click for "Stop Op BOREAL". It never builds,
downloads or updates: that stays `./up.sh`. Add or remove it by hand with
`./launcher/install-launcher.sh` and `./launcher/install-launcher.sh --remove`.

To remove BOREAL completely before a fresh install, run `sudo ./uninstall.sh`. It lists what it
will remove (only `boreal_*` containers, the `boreal_default` network, BOREAL's images, its data
folder and `bench/.env`) and asks before deleting. It also asks whether to keep the downloaded packs
and maps; kept, the next `./up.sh` picks them up without downloading. `--dry-run` only lists.
BOREAL can be run side-by-side with NOMAD depending on system resources. 

The version shown in the dashboard comes from `../VERSION` (see `../CHANGELOG.md`).

Where the dashboard image comes from: a release copy (from boreal-grid, from 0.4.2) downloads
`ghcr.io/opboreal/base-node:<VERSION>` for its version (about 1.9 GB on disk, amd64 or arm64) and
builds here only if the download fails. A development copy builds here. `BOREAL_BUILD=1` in
`bench/.env` always builds here; `BOREAL_PREBUILT=1` uses an image you built with `./build-multiarch.sh`.

Settings you can put in `bench/.env` before `./up.sh`:

| Variable | Default | What it does |
|---|---|---|
| `BOREAL_PORT` | 1867 | Port the dashboard listens on |
| `BOREAL_STORAGE` | /opt/boreal-bench/storage | Where content (ZIMs, maps) is kept |
| `BOREAL_DATA` | /opt/boreal-bench | MySQL and Redis data |
| `BOREAL_DEFAULT_LOCALE` | en | Node's default language before setup; `fr` offers the French catalog and main Wikipedia (Settings > Language changes it later). The older `BOREAL_CATALOG_LOCALE` still works as a fallback |
| `BOREAL_SHOW_UNBUILT` | false | `true` also lists content we have not built yet |
| `BOREAL_CATALOG_URL` | `https://content.opboreal.ca/catalog` | Published catalog (`services/content-site/`). Curated content updates reach the node from here, without a `git pull`. Set `http://catalog/catalog` to use only the node's own copy |
| `BOREAL_CATALOG_FALLBACK_URL` | http://catalog/catalog | Used when the published catalog can't be fetched or fails its checks: the copy that ships with this install |
| `BOREAL_ALLOWED_DOWNLOAD_SITES` | `download.kiwix.org,content.opboreal.ca` | Default sites catalog packs may download from. The owner can change the list in Settings > Advanced |
| `BOREAL_BENCHMARK_URL` | `https://benchmarks.opboreal.ca` | Op BOREAL benchmark service. Results go there only after the owner switches sharing on in Settings > Benchmark and presses Share. |
| `BOREAL_RELEASES_URL` | `https://content.opboreal.ca/catalog/releases/latest.json` | Release file read by Settings > Update. Read only; nothing is installed. |
| `BOREAL_NOMAD_LEADERBOARD` | `false` | Hidden option: also offer sharing with Project NOMAD's community leaderboard. |
| `BOREAL_LAUNCHER` | 1 | `0`: `./up.sh` doesn't add the desktop icon |

## Building for x86 and ARM, or where the network is locked down

```sh
./build-multiarch.sh                  # amd64 + arm64 from ../Dockerfile
./build-multiarch.sh --ubuntu         # amd64 + arm64 from Dockerfile.ubuntu
BOREAL_PREBUILT=1 ./up.sh             # start using the image you built
```

The normal `Dockerfile` downloads Debian packages and the libzim library from
download.openzim.org while it builds. Where those are blocked (behind some
proxies and firewalls), `--ubuntu` builds on Ubuntu 24.04 and compiles libzim from
source instead. Details and the per-service ARM check: `docs/boreal/MULTIARCH.md`.
`build-prebuilt.sh` (amd64 only, builds on the host) is the older way and is
superseded by `--ubuntu`.

## What it is

- `compose.yaml`: the stack. (Before 2026-12-16 this file was missing from git,
  because the root `.gitignore` drops every `compose.yaml`; `bench/.gitignore`
  now lets this one through.)
- `admin`: the BOREAL dashboard, built from this repo's Dockerfile.
- `catalog`: nginx serving `../catalog` so the dashboard reads the BOREAL
  catalog locally. Map listing is empty until map packs are built.
- `mysql`, `redis`: as in NOMAD.

Left out compared with NOMAD's install: the updater sidecar (it would replace
BOREAL with NOMAD's image) and the disk-collector. Dozzle, the log viewer behind Settings > Service Logs & Metrics, runs as `boreal_dozzle` on port 19999 (added 2026-12-18).

BOREAL has its own names, so it can run on the same machine as NOMAD
(changed 2026-12-18):

| | NOMAD | BOREAL |
|---|---|---|
| Compose project and network | `project-nomad`, `project-nomad_default` | `boreal`, `boreal_default` |
| Containers | `nomad_*` | `boreal_*` |
| Dashboard | 8080 | 1867 |
| Apps it installs | NOMAD's ports (Kiwix 8090, ...) | NOMAD's port + 10000 (Kiwix 18090, Flatnotes 18200, ...) |
| Data | /opt/project-nomad | /opt/boreal-bench |

`down.sh` removes only `boreal_*` containers and the `boreal` stack; NOMAD's
containers and network are left alone. It also removes the apps BOREAL
installed (Kiwix and others), so after the next `./up.sh` reinstall them from
the dashboard; downloaded content stays under `BOREAL_STORAGE`. Running both on
one machine: section C of `docs/run-sheet/INSTALL.en.md`.

## Known gaps

See "Known issues" in `docs/run-sheet/INSTALL.en.md`.
