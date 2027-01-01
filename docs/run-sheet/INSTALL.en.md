# Op BOREAL install run sheet (Base node)

> **DRAFT, for testers.** Written 2026-12-22, updated for version 0.3.0 (`VERSION`), a pre-release.
> Every install is still a dry run against this sheet: follow it word for word, and record
> what happened in "Dry-run record" at the end (or in an issue). It stops being a draft, and
> releases stop being pre-releases, only when all of these are true:
>
> 1. The open bugs in "Known issues" marked **(blocker)** are fixed.
> 2. It has been followed start to finish on a freshly installed machine.
> 3. It has been followed on a supported kit (Raspberry Pi 5 8 GB with NVMe, or an Intel N100 mini PC).
> 4. Someone who did not write it has followed it without help.
>
> French version: `INSTALL.fr-CA.md`, to be written once the English steps settle. Step numbers
> (A1, B3...) stay the same in both languages so reports can refer to them.

## What you get

Op BOREAL is an offline-first resilience platform: offline Wikipedia and reference packs, maps,
notes and other tools, served from a small computer on your own network, in English and French.
After installing and downloading content, it works without the internet.

This sheet installs a **Base node**: the Op BOREAL dashboard and its services, running in Docker.

## Before you start

### You need

| | Minimum | Notes |
| --- | --- | --- |
| Computer | 64-bit Intel/AMD or ARM (Raspberry Pi 5) | Supported kits: Pi 5 8 GB + NVMe SSD, or Intel N100 mini PC. Others are community supported |
| Memory | 4 GB | 8 GB or more if you add the AI assistant later |
| Disk | 10 GB free to start | Content fills it: plan 100 GB or more for Wikipedia and maps |
| Linux | Any 64-bit Linux with Docker. Tested: Ubuntu 26.04.1 | Ubuntu, Debian and Raspberry Pi OS are the main path. Others are community supported where Docker Engine and Compose v2 run |
| Internet | During install and content download | Afterwards the node runs offline |
| Access | An account that can use `sudo` | Every command below that changes the system uses `sudo` |
| Time | About 30 minutes (estimate, not yet timed), plus content downloads | Building the dashboard takes several minutes on older hardware |

### Read these first

- **No login yet.** Anyone who can reach the dashboard on your network can use it, including
  installing and removing apps. Install it only on a network you trust, and don't expose
  port 1867 to the internet.
- **This sheet is for a machine where Op BOREAL is the main thing running.** If Project NOMAD is
  already installed, follow section C (beside NOMAD) as well.
- Commands are typed in a terminal. Lines starting with `#` are comments; you don't type them.

### Ports Op BOREAL uses

| Port | What |
| --- | --- |
| 1867 | Dashboard |
| 19999 | Log viewer (Settings > Service Logs & Metrics) |
| 18090 | Information Library (Kiwix), once installed |
| 18200, 18400 to 18500, 18600 and up, 21434 | Other apps, once installed (notes, Supply Depot apps, custom apps, AI) |

---

## A. Prepare the machine

### A1. Update the system and add basic tools

Ubuntu, Debian, Raspberry Pi OS:

```sh
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y git curl
```

**Checkpoint:** `git --version` and `curl --version` both print a version.

**If it fails:** check the internet connection (`ping -c 3 opboreal.ca`), then run the commands again.

### A2. Install Docker Engine with Compose

Skip to A3 if `sudo docker compose version` already prints a version.

Ubuntu, Debian, Raspberry Pi OS (Docker's own install script):

```sh
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo systemctl enable --now docker
```

Linux Mint, Pop!_OS and other systems: follow Docker's instructions for your system at
https://docs.docker.com/engine/install/ (Mint and Pop!_OS: use the Ubuntu instructions).
Docker Desktop, Podman and rootless Docker are not supported.

**Checkpoint:**

```sh
sudo docker run --rm hello-world      # prints "Hello from Docker!"
sudo docker compose version           # prints "Docker Compose version v2..."
```

**If it fails:** `sudo systemctl status docker` shows why Docker isn't running. A "permission denied"
error means `sudo` was left off. If `docker compose version` says "unknown" (or `./up.sh` later stops with
"unknown shorthand flag: 'd'"), Docker is there without its Compose v2 plugin. On Ubuntu, Mint and Debian
with the system's Docker: `sudo apt install docker-compose-v2`; with Docker's own repository:
`sudo apt install docker-compose-plugin`. `up.sh` checks this before it starts and prints the same advice.

### A3. Check the machine is ready

```sh
free -h                     # "Mem: total" 4 GB or more
df -h /opt                  # "Avail" 10 GB or more
ss -ltn | grep -E ':(1867|19999|18090) ' || echo "ports free"
ls /opt/boreal-bench 2>/dev/null && echo "STOP: old Op BOREAL data found" || echo "no old install"
```

**Checkpoint:** enough memory and disk, `ports free`, `no old install`.

**If it fails:**
- A port is in use: `sudo ss -ltnp | grep :1867` (or the port shown) names the program. Stop it,
  or choose another dashboard port (B3, "If it fails"). Port 19999 can't be changed yet (see Known issues).
- `old Op BOREAL data found`: an earlier install is here. Remove it first with section E, then
  come back to A3.
- Not enough disk: Op BOREAL can keep content on another disk; see `BOREAL_STORAGE` in B2.

---

## B. Install Op BOREAL

### B1. Get the Op BOREAL files

```sh
cd ~
git clone https://github.com/opboreal/boreal-grid.git
cd boreal-grid
cat VERSION
```

**Checkpoint:** `VERSION` prints the version you expect (0.3.0 when this was written).

**If it fails:** check the internet connection and the address. The repository is public, so git
should not ask you to sign in; if it does, the address is mistyped.

To update a copy you already have: `cd ~/boreal-grid && git switch main && git pull --ff-only`.

### B2. Optional: choose where content is kept

Most people skip this. Packs and maps are kept in `/opt/boreal-bench/storage`. To keep them on
another disk, choose it now, because it can't be moved after the first start without reinstalling.
Instead of the command in B3, run (with your own folder):

```sh
cd ~/boreal-grid/bench
sudo BOREAL_STORAGE=/mnt/bigdisk/boreal ./up.sh
```

Other settings (port, language, address) are added after the first start; see B6 and the table
below. Don't create `bench/.env` yourself before B3: the first start only writes its passwords
when the file doesn't exist yet (see Known issues).

| Setting in `bench/.env` | Default | What it does |
| --- | --- | --- |
| `BOREAL_STORAGE` | `/opt/boreal-bench/storage` | Where packs and maps are kept (the big folder). First start only |
| `BOREAL_DATA` | `/opt/boreal-bench` | Database and settings. First start only |
| `BOREAL_PORT` | 1867 | Dashboard port |
| `BOREAL_DEFAULT_LOCALE` | `en` | Language before setup, `en` or `fr` (later: Settings > Language) |
| `BOREAL_URL` | `http://localhost:1867` | The address other devices use; see B6 |

To change one of the last three: `echo "BOREAL_PORT=1868" | sudo tee -a .env`, then
`sudo BOREAL_PREBUILT=1 ./up.sh` to restart with it.

### B3. Build and start

```sh
cd ~/boreal-grid/bench
sudo ./up.sh
```

The first run writes `bench/.env` with new random passwords, builds the dashboard (several
minutes; the screen fills with build output) and starts five services.

**Checkpoint:** the last line reads `Dashboard: http://localhost:1867 (run ./smoke-test.sh to check it)`.

**If it fails:**
- `Stop: something already listens on port 1867`: free the port (A3), or pick another with
  `echo "BOREAL_PORT=1868" | sudo tee -a .env` and run `sudo ./up.sh` again. The smoke test then
  needs the port too: `sudo BOREAL_PORT=1868 ./smoke-test.sh`.
- `Stop: ... is NOMAD's folder`: `BOREAL_STORAGE` or `BOREAL_DATA` points at NOMAD's data. Change it in `bench/.env`.
- Build errors about downloading packages or `libzim`: the machine can't reach Debian's servers or
  download.openzim.org. Check the internet connection and try again.
- `permission denied ... docker.sock`: `sudo` was left off.

### B4. Check it

```sh
sudo ./smoke-test.sh
sudo docker ps --format '{{.Names}}\t{{.Status}}' | grep boreal_
```

**Checkpoint:** every line says `PASS` and the last line is `0 check(s) failed`. Five containers
are `Up`: `boreal_admin`, `boreal_catalog`, `boreal_dozzle`, `boreal_mysql`, `boreal_redis`
(`boreal_admin` shows `(healthy)` after about a minute).

**If it fails:**
- `Can't reach Docker from this shell`: run it with `sudo`.
- `dashboard health endpoint` fails right after starting: the test already waits up to two minutes for the
  dashboard, so wait another minute and run it again.
- Anything else: open the log viewer at http://localhost:19999 and look at `boreal_admin`, or run
  `sudo docker logs --tail 100 boreal_admin`. Save the output for your report.

### B5. First-time setup in the browser

1. Open http://localhost:1867 on the node (or `http://NODE-ADDRESS:1867` from another device, after B6).
2. Choose a language, then follow the setup steps: apps, maps, content, review.
3. Install the **Information Library** (Kiwix). It runs on port 18090.
4. Choose content. Start with one large download at a time.

**Checkpoint:** the home page shows Op BOREAL, the footer shows the version from B1, and the
Information Library opens at http://localhost:18090 with the built-in Wikipedia sample.

**If it fails:**
- The setup steps won't continue without internet (see Known issues).
- The Information Library doesn't open: in the dashboard, Settings > Content Manager >
  **Rescan Library**, then try again. If it still fails, save `sudo docker logs --tail 100 boreal_kiwix_server`.
- A download stops before 100%: note the pack name and the percentage, then see Known issues.

### B6. Optional: open it from other devices on your network

```sh
cd ~/boreal-grid/bench
echo "BOREAL_URL=http://$(hostname -I | awk '{print $1}'):1867" | sudo tee -a .env
sudo BOREAL_PREBUILT=1 ./up.sh
```

**Checkpoint:** from a phone or laptop on the same network, `http://NODE-ADDRESS:1867` opens the
dashboard. `hostname -I` prints the node's address.

**If it fails:** the node's address may have changed; give it a fixed address in your router.
Some firewalls block the port: on Ubuntu, `sudo ufw status` shows whether one is on.

### B7. Check it comes back after a restart

```sh
sudo reboot
# after it starts again, log back in:
cd ~/boreal-grid/bench && sudo ./smoke-test.sh
```

**Checkpoint:** `0 check(s) failed` without running `up.sh` again. Installed apps (Kiwix) open
again too.

**If it fails:** `sudo systemctl is-enabled docker` must say `enabled`; if not, run
`sudo systemctl enable --now docker` and restart.

---

## C. Optional: install beside Project NOMAD

Op BOREAL can run on the same machine as an existing NOMAD install, because it uses its own
names, network, ports and folders:

| | NOMAD | Op BOREAL |
| --- | --- | --- |
| Dashboard | 8080 | 1867 |
| Containers, network | `nomad_*`, `project-nomad_default` | `boreal_*`, `boreal_default` |
| Apps | NOMAD's ports (Kiwix 8090) | NOMAD's port + 10000 (Kiwix 18090) |
| Data | `/opt/project-nomad` | `/opt/boreal-bench` |

Follow A and B as written, with these extra steps.

### C1. Before A3: check NOMAD and look for an old Op BOREAL

```sh
sudo docker ps -a --format '{{.Names}}\t{{.Image}}' | grep nomad_
curl -fsS http://localhost:8080/api/health && echo "  <- NOMAD fine"
```

**Stop if** any `nomad_*` container uses an image starting with `boreal/`. That is an Op BOREAL
test install from before 2026-12-18, which this sheet doesn't cover. Remove it first, or ask in an issue.

### C2. After B4: check NOMAD is untouched

```sh
curl -fsS http://localhost:8080/api/health && echo "  <- NOMAD still fine"
sudo docker network ls | grep -E 'boreal|nomad'     # project-nomad_default and boreal_default
```

### C3. Rules while both are installed

- Never run `docker ... prune`, and never remove `nomad_*` containers, `project-nomad*` networks,
  or the `mysql:8.0`, `redis:7-alpine` or Kiwix images. NOMAD uses them too.
- Install the AI assistant in one of the two only. Each loads its own model into memory.
- Download one large pack at a time. A large copy or download has run a 14.7 GB machine out of memory.
- Manage Op BOREAL only with the scripts in `~/boreal-grid/bench`, never NOMAD's scripts.

---

## D. Day to day

| To | Run (in `~/boreal-grid/bench`) |
| --- | --- |
| Start it and open the dashboard | Click the **Op BOREAL** icon (applications menu or desktop). It asks for your password if Docker needs it. Right-click it for **Stop Op BOREAL** |
| Check it | `sudo ./smoke-test.sh` |
| Stop it (data stays) | `sudo ./down.sh` |
| Start it again | `sudo BOREAL_PREBUILT=1 ./up.sh`, then reinstall apps from the dashboard (see Known issues) |
| See logs | http://localhost:19999, or `sudo docker logs --tail 100 boreal_admin` |
| Update to a new version | Section E with "keep packs", then `git pull --ff-only`, then B3 to B5 |

`sudo ./up.sh` adds the **Op BOREAL** icon for you on a machine with a desktop. To add it by hand:
`./launcher/install-launcher.sh`; to take it away: `./launcher/install-launcher.sh --remove`. The icon
never rebuilds or updates anything; it starts stopped containers and opens http://localhost:1867.
If GNOME shows the desktop icon as a plain file, right-click it once and choose **Allow Launching**.

The benchmark (Settings > Benchmark) skips its AI test when the machine can't hold the AI model in
memory (it needs about 8 GB free, on a machine with at least 9 GB), stops the AI test and unloads the
model if memory starts to run short while it runs, and waits for a hot processor to cool between tests.
On a laptop, stop Project NOMAD's AI model, or Project NOMAD itself, and close the browser tabs you
don't need before a benchmark.

Updating keeps downloaded packs and maps but not settings, notes or installed apps, because
versions before 1.0 need a fresh install (see Known issues).

---

## E. Uninstall

```sh
cd ~/boreal-grid/bench
sudo ./uninstall.sh --dry-run      # lists what would be removed; removes nothing
sudo ./uninstall.sh
```

It removes only Op BOREAL: `boreal_*` containers, the `boreal_default` network, images nothing
else uses, the data folder (`/opt/boreal-bench`) and `bench/.env`. It never touches NOMAD. It asks
whether to keep downloaded packs and maps (answer Y to reuse them on the next install), then
deletes only after you type `yes`.

**Checkpoint:**

```sh
sudo docker ps -a | grep boreal_ || echo "no Op BOREAL containers"
ls /opt/boreal-bench 2>/dev/null || echo "data folder gone"
```

If you kept packs, `/opt/boreal-bench/storage` stays with `zim/` and `maps/` in it, and the next
B3 picks them up.

Not removed: Docker itself and the `~/boreal-grid` folder. To remove those too:
`rm -rf ~/boreal-grid`, and see Docker's uninstall instructions for your system.

---

## Known issues (0.3.0)

| # | Issue | What to do now |
| --- | --- | --- |
| K1 | Fixed in 0.3.0: the repository was private, so a stranger couldn't do B1 | Install from the public repository, github.com/opboreal/boreal-grid |
| K2 | **(blocker)** No login on the dashboard; anyone on the network can use it | Trusted networks only |
| K3 | **(blocker)** First-time setup needs internet to continue | Install where there is internet |
| K4 | **(blocker)** A large map download (Canada) stopped at 97% once, on 2026-12-18 | Retry it and record the result |
| K5 | The Information Library failed to open on the first 0.2.0 install; a clean reinstall fixed it, cause unknown | If it happens, save `docker logs boreal_kiwix_server` before anything else |
| K6 | **(blocker)** Map base files, the benchmark tool and parts of the AI assistant still download from NOMAD's servers (Crosstalk) | Expected for now. Benchmark results go to Op BOREAL's own service, and only if you switch sharing on (Settings > Benchmark) |
| K7 | `up.sh` doesn't write its passwords into a `bench/.env` you created first, so the start fails | Don't create it before B3 (see B2) |
| K14 | `smoke-test.sh` doesn't read `bench/.env`, so with another port it checks 1867 and fails | `sudo BOREAL_PORT=<port> ./smoke-test.sh` |
| K15 | Other docs give older smoke-test counts (8 or 10 checks); 0.3.0 has 12 | Go by `0 check(s) failed` |
| K8 | Port 19999 (log viewer) is fixed and `up.sh` doesn't check it's free | Free it before B3 |
| K9 | `down.sh` removes the apps the dashboard installed; they need reinstalling after the next start (content stays) | Reinstall from the dashboard |
| K10 | Versions before 1.0 need a fresh install to update; settings and notes don't carry over | Keep packs when uninstalling |
| K11 | French text is an unreviewed draft, including drug and safety text | Don't rely on French medical text yet |
| K12 | Tested only on one Intel laptop (i7-3740QM) with Ubuntu 26.04.1. No Pi 5, N100, Debian, Raspberry Pi OS or Mint install yet | Record yours below |
| K13 | Kept-map reuse after an uninstall is untested with real maps | Check the maps page after B5 |

---

## Dry-run record

Add a row for every install that follows this sheet. "Stuck at" is the step ID where you needed
something the sheet didn't say.

| Date | Who | Hardware and OS | Version | Path (fresh / beside NOMAD / update) | Result | Stuck at, and what was missing |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-21 | Maintainer | Intel laptop, i7-3740QM, 14.7 GB, Ubuntu 26.04.1 | 0.2.0 to 0.2.2 | Beside NOMAD (NOMAD stopped), packs kept | Smoke test passes with sudo; Kiwix opens on 18090 | Before this sheet existed. Smoke test without sudo failed (fixed in 0.2.2) |
