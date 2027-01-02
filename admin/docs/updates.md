# Keeping Op BOREAL Updated

Op BOREAL works best when it's kept current while you have internet, so it's ready with the latest software and content the next time you go offline. This page explains what can be updated and how.

---

## The three kinds of updates

There are three separate things that can be updated, and you control each one independently:

1. **Op BOREAL itself** — the dashboard and its services: new features, bug fixes, and security improvements.
2. **Apps** — the installable apps from the [Supply Depot](/supply-depot) (Kiwix, the AI Assistant, and any others you've added).
3. **Content** — your offline material: Wikipedia and other Kiwix libraries, and downloaded map regions.

---

## Updating Op BOREAL itself

**Op BOREAL never installs a new version by itself.** **[Settings → Check for Updates](/settings/update)** checks whether a newer version exists, using Op BOREAL's release file on content.opboreal.ca. When one does, the page links to its release notes. When the node is offline, the page says it couldn't check and shows the result of the last good check.

### Nodes installed with the one-command installer (0.5.0 and later)

On the Check for Updates page, type the **update PIN** the installer showed you (it is also in `/opt/opboreal/config/bench.env`) and press **Install**. The node then:

1. Downloads the new version's list of files and checks its Op BOREAL signature. A download that isn't genuine stops here.
2. Downloads the new files and containers and checks each one against that list.
3. Backs up the dashboard's database, starts the new version and keeps the old one.
4. If the new version doesn't start cleanly, restores the backup and goes back to the old version by itself.

**Go back to** on the same page returns to the previous version. Downloaded content, notes and Beacon messages are never touched. Five wrong PINs lock updates for ten minutes.

### Nodes installed before 0.5.0

Nodes set up with `git clone` and `./up.sh` can't update from Settings. Move them to the one-command installer once: in a terminal on the node, run `cd ~/boreal-grid/bench && sudo ./uninstall.sh --keep-content`, then the two commands in the [install guide](https://github.com/opboreal/boreal-grid/blob/main/docs/install/QUICK-INSTALL.en.md). Your downloaded packs and maps stay. Settings, notes and installed apps don't carry over, so reinstall apps from the Supply Depot afterwards. After that, updates come from Settings.

Project NOMAD®'s own updater, early access channel and automatic core updates are switched off in Op BOREAL, because they would replace Op BOREAL with Project NOMAD.

---

## Updating apps and content on demand

- **Apps:** update each one from its card in the [Supply Depot](/supply-depot) using **Manage › Update**. If an app update fails, the previous working version keeps running.
- **Content:** in **Settings → Content Manager** and **Content Explorer**, download newer versions of installed libraries; in **Settings → Maps Manager**, newer map regions.

---

## Automatic app and content updates

Apps and content can keep themselves current. **Automatic updates are opt-in and off by default** — nothing updates on its own until you turn it on. You manage both from **[Settings → Check for Updates](/settings/update)**.

A few things are true for both:

- **They run at night.** Automatic updates only run inside a time window, so they never interrupt you mid-use.
- **Major versions are never automatic.** Only minor and patch updates apply on their own; a big version jump always waits for you to do it manually, on purpose.
- **Safety checks come first.** Before applying anything, Op BOREAL confirms there's enough disk space and that no other update, download, or install is already in progress.
- **Being offline is harmless.** If the node can't reach the internet to check, it simply skips that round and tries again later.

### Automatic app updates

App auto-updates are opt-in at **two levels**: a master switch on the Check for Updates page, *and* a per-app toggle on each app's card in the [Supply Depot](/supply-depot). Both have to be on for an app to update itself. App updates run in the window shown on that page (2:00 to 5:00 by default) after a 72-hour **cool-off** period, so a brand-new release has time to prove itself. Op BOREAL doesn't offer a way to change that window or cool-off yet. App updates apply only minor and patch versions, and back off automatically for any individual app that keeps failing.

### Automatic content updates

Installed Wikipedia/ZIM libraries and map regions can refresh themselves too. Because content downloads are large (often many gigabytes), content updates run in their **own overnight window** with a **bandwidth cap**, both of which you set on the Check for Updates page. Downloads only come from the sites allowed in **[Settings → Advanced](/settings/advanced)**, and when a Wikipedia library is replaced with a newer version, the AI Knowledge Base is kept in sync automatically.

---

## Before you go offline

Whatever you choose, the habit that matters most is simple: **update while you still have internet.** Make sure your apps and content are current before you head somewhere without a connection. When you're offline, you'll have the last synced versions of everything ready to go.

**[Check for Updates →](/settings/update)** · **[See what's new in each version →](/docs/release-notes)**
