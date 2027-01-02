# Changelog

Op BOREAL's own version, kept in the `VERSION` file at the repository root. The dashboard footer shows
it, the bench scripts pass it into the image, and `bench/smoke-test.sh` checks that the two match.
It is separate from NOMAD's version (`package.json` at the root still says 1.35.3, the NOMAD release
this was forked from).

Numbering: `0.MINOR.PATCH` until the first field release. A new MINOR for each set of changes that is
tested on the bench (or that needs a fresh install); a new PATCH for fixes on top of it.

## 0.5.0

### How to update
A one-time fresh install with the new one-command installer (`docs/install/QUICK-INSTALL.en.md`). On a node running 0.4.x: `sudo ./uninstall.sh --keep-content` from `bench/`, then the two install commands. Packs and maps stay; settings, notes and installed apps don't carry over. From 0.5.0 on, new versions install from Settings > Check for Updates.

### New
- One-command install: `bench/install-opboreal.sh` checks the machine (64-bit Linux, Docker, Compose, disk space), downloads the release from GitHub, checks every file against the signed release list, downloads the containers by fingerprint and starts Op BOREAL. A cut-off download picks up where it stopped. Messages in English and French. Installs to `/opt/opboreal`, one folder per version.
- Updates from Settings: on nodes installed with the new installer, Settings > Check for Updates installs the next version behind a six-digit update PIN (five wrong tries lock it for ten minutes). It backs up the dashboard's database first, starts the new version, and goes back by itself if the new version doesn't come up healthy. **Go back to** returns to the previous version.
- Meshtastic Web also served over HTTPS (port 18451, with a certificate the node makes itself), so Bluetooth and USB radios work in Chrome and Edge. Plain HTTP stays on 18450. Installed it on an earlier version? Uninstall and install it again from the Supply Depot.

### Security
- Signed releases: each release carries a list of every file and container image with its SHA-256 fingerprint, signed with the Op BOREAL release key (Ed25519, minisign format). The installer and the updater check the signature and every file before anything is installed. Nodes carry only the public key.
- Containers are pulled by fingerprint, not by name, so a changed image on a registry can't slip into an install.

### Docs
- New one-command install guides in English and French (`docs/install/`).
- How signed releases work (`docs/boreal/SIGNED-RELEASES.md`).
- The Updates help page describes updating from Settings.
- Supply Depot help: Meshtastic Web's two addresses and when to use each.


## 0.4.3 (2027-01-01)

### How to update
On the node: `git pull --ff-only`, then `sudo ./up.sh` from `bench/`. It downloads the 0.4.3 image. No database migration.

### Fixes
- `up.sh` and `down.sh` check for Docker, Docker Compose v2 and a running Docker service before they write `.env` or start anything, with the package to install for the Linux in use. A machine without Compose v2 used to stop with "unknown shorthand flag: 'd' in -d". The run sheet's Docker step says the same.

### Security
- Dashboard image on Node.js 22.24.0.
- 49 dashboard library updates (minor and patch). Left out: the Qdrant client 1.21 (it drops a call the AI search uses), Markdoc 0.7 and Chonkie 0.0.12. npm audit: 47 findings down to 34.

## 0.4.2 (2026-12-27)

### How to update
On the node: `git pull --ff-only`, then `sudo ./up.sh` from `bench/`. No database migration. Installs now download a prebuilt image instead of building on the device.

### Security
- Ported the four Project NOMAD 1.36.0 security fixes. The biggest: other websites can no longer send commands to the dashboard from your browser.
- Safer download file names and redirects, IPv6 address checks, and the translation app updated to the fixed image.
- Updated dependencies with known flaws to fixed releases.

### Fixes
- Benchmark: only one run at a time, runs in the background, clears test containers left by a crash, and uses less memory for the AI test. Fixes a crash on machines with less RAM.
- Content Explorer: Kiwix download links no longer cut off (Project NOMAD 1.36.1 fix).
- AI Assistant answers in metric with a Canadian context by default.

### New
- Op BOREAL start icon in the menu and on the desktop: starts the node and opens the dashboard, without rebuilding.

### Docs
- Getting Started updated with Op BOREAL screenshots and current Easy Setup steps.
- Map opens on Toronto and southern Ontario.
- Medical notice on the Drug Reference page, in English and French.
- Tip on renaming the AI Assistant.

## 0.4.1 (2026-12-24)

- No database migration and no fresh install: `git pull --ff-only`, then `bench/up.sh` (it rebuilds the dashboard image).
- Dashboard FAQ: maintenance answers use Op BOREAL's bench scripts (`smoke-test.sh`, `down.sh`, `up.sh`, `uninstall.sh`)
  and say not to use Project NOMAD's scripts, which manage NOMAD, not Op BOREAL.
- Easy Setup and downloads: an AI model download that is waiting to retry now shows as queued, not "Download failed".
- Smoke test waits up to two minutes for the dashboard to start before checking (`BOREAL_WAIT`, `0` to skip),
  so running it straight after `./up.sh` no longer reports a healthy install as nine failures.
- Upstream name: "Project N.O.M.A.D." is now written "Project NOMAD", as Crosstalk Solutions asked (the
  acronym is retired). Project NOMAD® carries ® at its first prominent mention (dashboard credit line, Legal
  page, README, NOTICE), and TRADEMARKS.md says it is a registered US trademark of its owner.
- Help pages (dashboard docs) describe Op BOREAL rather than Project NOMAD: install and supported hardware,
  manual updates, benchmark sharing with Op BOREAL, the no-login warning, Op BOREAL paths and ports, and issues
  on boreal-grid. About has a "Built on Project NOMAD®" section; Release Notes list Op BOREAL's versions first,
  with Project NOMAD's notes kept below as upstream history. English only, apart from the home page.
- Settings > Support the Project: a "Support Op BOREAL" section comes first (Ko-fi, first goal CA$2,500, first
  languages Inuktut, Dënesųłiné and Plains Cree by community translators), with Project NOMAD's own support
  content kept below and labelled as Project NOMAD's. Settings messages that called the node "NOMAD" now say
  node or Op BOREAL.

## 0.4.0 (2026-12-24)

- Trademark policy: `TRADEMARKS.md` (and a French draft, `TRADEMARKS.fr.md`) says how the Op BOREAL name
  and logos may be used. The code stays Apache 2.0; forks and modified builds use their own name and logo.
  Linked from the README and NOTICE, and shipped in the public export. Draft with placeholders.
- Canadian content: catalog entries can say where they come from (`boreal.origin`), and Canadian packs, categories
  and map collections show a small maple leaf. Content Explorer has a "Canadian sources only" switch. New
  "Canada: emergencies and health" category (Canadian health facilities; canada.ca Get Prepared pages,
  download-only because canada.ca allows non-commercial copies only). Hidden until the packs are published.
- Places on the map: hospitals, clinics, pharmacies, fire halls, police, defibrillators, shelters, community
  centres, drinking water and fuel from Places layers (`catalog/places.json`), with a Nearest hospital button
  (straight line from the map centre), search by name, town or postal code, and show or hide by kind.
  Layers download under the same allowed-site and checksum rules as packs.
- Catalog read from content.opboreal.ca, falling back to the copy that ships with the install; catalog
  downloads only from allowed sites (Settings > Advanced); optional SHA-256 per pack, checked before a
  download replaces anything. Kiwix checksums filled in and dead Kiwix links fixed.
- content.opboreal.ca (`services/content-site/`) also serves Op BOREAL's own packs at `/zim/` and `/places/`
  from a folder on the server.
- `content-build/`: builders for the health facilities pack, OpenStreetMap Places layers per province and
  the canada.ca crawl, and `mark_ready.py` to publish a built pack.
- No database migration and no fresh install: `git pull`, then `bench/up.sh`.

## 0.3.0 (2026-12-22)

- Benchmarks: results can be shared with Op BOREAL's own benchmark service (`services/benchmark-receiver`), only after the
  owner switches sharing on, with a preview of exactly what is sent. System benchmarks (no AI) can be shared too.
  Sharing with Project NOMAD's leaderboard is off and hidden unless the node runs with `BOREAL_NOMAD_LEADERBOARD=true`.
  The score is called the Op BOREAL Score; it uses NOMAD's Score v2 formula, so the numbers match NOMAD's.
- Settings > Update checks Op BOREAL's release file (`catalog/releases/latest.json`, published at content.opboreal.ca)
  instead of always saying "up to date". Offline it says it couldn't check. It never downloads or installs anything.
- The AI model list comes from the Op BOREAL catalog (`catalog/ai/models.json`) instead of NOMAD's server, with French
  descriptions and Base node or AI node advice. A warning shows when the AI host is outside the local network.
- API reference: named Op BOREAL, documents the language editor's endpoints, and no longer loads fonts or offers
  features from Scalar's servers.
- Needs a database migration (runs on start). No fresh install needed.
- First public release, from github.com/opboreal/boreal-grid (pre-release). The run sheet installs from there.

## 0.2.2 (2026-12-21)

- `bench/smoke-test.sh` stops with "run it with sudo" when it can't reach Docker, instead of failing nine checks.

## 0.2.1 (2026-12-21)

- `bench/uninstall.sh` also drops unfinished map downloads (`*.pmtiles.tmp`) when it keeps packs and maps.

## 0.2.0 (2026-12-21)

- Runs beside NOMAD on one machine: containers `boreal_*`, network `boreal_default`, dashboard on port
  1867, apps on NOMAD's port + 10000. Needs a fresh install (older installs used NOMAD's names).
- Own log viewer for Settings > Service Logs & Metrics, on port 19999.
- `bench/uninstall.sh` removes only BOREAL, asks first, and can keep downloaded packs and maps.
- One version number in `VERSION`.

## 0.1.0 (2026-12-15 to 2026-12-17)

- First bench Base node: NOMAD rebranded as the Op BOREAL dashboard, BOREAL catalog (English and French),
  bundled Wikipedia sample, upstream self-update off.
- amd64 and arm64 builds from one script.
- Dashboard in English and Canadian French, with a local editor for interface text.
- Installer runs on Linux beyond Debian when Docker is already there.
