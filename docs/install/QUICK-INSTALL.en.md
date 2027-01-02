# Install Op BOREAL (one command)

For Op BOREAL 0.5.0 and later. About 15 minutes on a good connection, plus the content you choose.

## You need

- A 64-bit Linux computer: Intel/AMD, or a Raspberry Pi 5. Supported kits: Pi 5 8 GB with an NVMe SSD, or an Intel N100 mini PC.
- At least 20 GB free to start. Wikipedia and maps need much more: 32 GB for the smallest library, 128 GB or more for a community library.
- **Docker Engine with the Compose plugin.** Install steps: https://docs.docker.com/engine/install/ (Linux Mint and Pop!_OS: use the Ubuntu steps).
- An internet connection during the install and while content downloads. Afterwards the node works offline.

## Install

Open a terminal and run these two lines:

```sh
curl -fsSLO https://raw.githubusercontent.com/opboreal/boreal-grid/v0.5.0/bench/install-opboreal.sh
sudo bash install-opboreal.sh
```

The installer:

1. Checks the computer (Linux, 64-bit, Docker, Compose, disk space). If something is missing it stops and says what to install.
2. Downloads the list of release files and checks its Op BOREAL stamp. A download that isn't genuine stops here, and nothing is installed.
3. Downloads the release files and checks each one against that list.
4. Downloads the containers, checked by their fingerprint.
5. Makes this computer's own passwords and starts Op BOREAL.

If the connection drops, run the same command again: it picks up where it stopped.

## Finish in the browser

At the end, the installer shows an address such as `http://192.168.1.20:1867`. Open it on this computer, or on a phone connected to the same Wi-Fi, and choose your language, your area and the content to download.

## Updating

In the dashboard, open **Settings > Check for Updates**. When a newer version is out, type the update PIN the installer showed you (it is also in `/opt/opboreal/config/bench.env`) and press **Install**. The node checks the new version the same way the installer did, backs up the dashboard's database, starts the new version and keeps the old one. If the new version doesn't start cleanly, the node goes back by itself. **Go back to** on the same page returns to the previous version. Downloaded content, notes and Beacon messages are never touched.

## Good to know

- **No login yet.** Anyone on your network can open the dashboard. Keep the node on a private network.
- Op BOREAL lives in `/opt/opboreal`: one folder per version, and `config/` for this computer's passwords. Downloaded content stays in `/opt/boreal-bench/storage`.
- Already running Op BOREAL? Update it from **Settings > Check for Updates** in the dashboard instead.
