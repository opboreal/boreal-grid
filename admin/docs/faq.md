# Frequently Asked Questions

## General Questions

### What is Op BOREAL?
Op BOREAL is a Canadian, open-source, offline-first resilience node: a small computer on your own network that gives you knowledge, maps, education and tools without an internet connection, in English and French. It runs on your own hardware, keeping your data private and accessible anytime.

Op BOREAL is built on [Project NOMAD®](https://github.com/Crosstalk-Solutions/project-nomad) by Crosstalk Solutions, under the Apache License 2.0. See [About](/docs/about) for what comes from each.

### Do I need internet to use Op BOREAL?
No — that's the whole point. Once your content is downloaded, everything works offline. You only need internet to:
- Download new content
- Update the software
- Sync the latest versions of Wikipedia, maps, etc.

### What operating system does Op BOREAL need?
Any 64-bit Linux that runs Docker Engine with Compose v2. **Ubuntu, Debian and Raspberry Pi OS are the main path**, and so far Op BOREAL has been tested on Ubuntu 26.04.1. Other distributions such as Mint, Fedora or Arch are community supported.

Windows and macOS are not supported. Op BOREAL does not need a desktop environment, since everything is used through a browser.

For a step-by-step install, follow the [install run sheet](https://github.com/opboreal/boreal-grid/blob/main/docs/run-sheet/INSTALL.en.md). It is still a draft for testers.

### What hardware do I need?
For a Base node (offline reference, maps, notes and other tools), Op BOREAL supports two kits:
- **Raspberry Pi 5 with 8 GB** and an NVMe SSD
- **An Intel N100-class mini PC**

Other 64-bit Intel, AMD or ARM computers may work and are community supported. Plan for storage by the content you want: 100 GB or more for Wikipedia and maps.

The AI Assistant is the exception. It needs a more powerful machine, ideally with an NVIDIA or AMD graphics card, and 16 GB of memory or more. Project NOMAD's [Hardware Guide](https://www.projectnomad.us/hardware) has AI-capable builds at three price points.

### How much RAM do I need?

**Without the AI Assistant, the whole stack sits under 1GB.** Measured on a running
Project NOMAD install, which Op BOREAL is built on: the dashboard 241MB, MySQL 444MB, Redis 9MB, Kiwix 101MB, and the
knowledge base index 155MB. That is why 4GB is a real minimum rather than a
defensive one.

**The AI is the variable, and it is the model rather than Op BOREAL.** Ollama idles at
roughly 1.2GB, and a model needs about its download size resident while it answers,
so an 8B model at ~4.6GB wants about that much on top. **8GB is workable for a small model, 16GB is comfortable, and 32GB is the recommendation if you want to run larger ones.**

Where that memory comes from depends on your hardware. With a discrete GPU the model
loads into VRAM and never touches system RAM, so VRAM is the number that limits which
models you can run. With an integrated GPU or no GPU at all, it comes out of system
RAM, which is why a CPU-only box needs more of it.

### How much storage do I need?

**To install Op BOREAL itself: about 5GB, so leave 10GB free.** That covers the
dashboard and its database, before any content. Adding the AI Assistant
brings the total to roughly 25GB, because Ollama and a general-purpose model are
both large.

After that it depends entirely on what you download:
- Full Wikipedia with images: ~124GB (without images: ~53GB)
- Khan Academy courses in Kolibri: ~50GB
- Medical references: ~500MB
- Maps: depends on the region; the Maps Manager shows each size before you download
- AI models: 10-40GB depending on model

Start with essentials and add more as needed.

---

## Content Questions

### How do I add more Wikipedia content?
1. Go to **Settings** (hamburger menu → Settings)
2. Click **Content Explorer**
3. Browse available Wikipedia packages
4. Click Download on items you want

You can also use the **Content Explorer** to browse all available ZIM content beyond Wikipedia.

### How do I add more educational courses?
1. Open **Kolibri**
2. Sign in as an admin
3. Go to **Device → Channels**
4. Browse and import available channels

### How current is the content?
Content is as current as when it was last downloaded. Wikipedia snapshots are typically updated monthly. Check the file names or descriptions for dates.

### Can I add my own files?
Yes — with the Knowledge Base. Upload PDFs, text files, and other documents to the [Knowledge Base](/knowledge-base), and the AI can reference them when answering your questions. This uses semantic search to find relevant information from your uploaded files.

For Kiwix content, Op BOREAL uses standard ZIM files. For educational content, Kolibri uses its own channel format.

### What are curated collection tiers?
When selecting content in the Easy Setup wizard or Content Explorer, collections are organized into three tiers:
- **Essential** — Core content for the category (smallest download)
- **Standard** — Essential plus additional useful content
- **Comprehensive** — Everything available for the category (largest download)

This helps you balance content coverage against storage usage.

---

## AI Questions

### How do I use the AI chat?
1. Go to [AI Chat](/chat) from the dashboard
2. Type your question or request
3. The AI responds in conversational style

The AI must be installed first — enable it during Easy Setup or install it from the [Supply Depot](/supply-depot) page.

### How do I upload documents to the Knowledge Base?
1. Go to **[Knowledge Base →](/knowledge-base)**
2. Upload your documents (PDFs, text files, etc.)
3. Documents are processed and indexed automatically
4. Ask questions in AI Chat — the AI will reference your uploaded documents when relevant

You can also remove documents from the Knowledge Base when they're no longer needed.

This documentation is automatically added to the Knowledge Base when the AI Assistant is installed.

### What is the System Benchmark?
The System Benchmark tests your hardware performance and gives an Op BOREAL Score, a weighted composite of CPU, memory, disk, and AI performance. The score uses Project NOMAD's Score v2 formula.

Sharing is off until you switch it on. Once it is on, you can share a result with Op BOREAL, under a Builder Tag or anonymously, and the page shows exactly what will be sent before you press Share. Shared results help Op BOREAL choose which hardware to recommend and are listed at [benchmarks.opboreal.ca](https://benchmarks.opboreal.ca).

Go to **[System Benchmark →](/settings/benchmark)** to run one.

### Is there an early access channel?
Not in Op BOREAL. Project NOMAD's early access channel is switched off, because it would install Project NOMAD over Op BOREAL. Versions marked pre-release in the [Release Notes](/docs/release-notes) are Op BOREAL's test versions.

---

## Troubleshooting

### A feature isn't loading or shows a blank page

**Try these steps:**
1. Wait 30 seconds — some features take time to start
2. Refresh the page (Ctrl+R or Cmd+R)
3. Go back to the dashboard and try again
4. Check Settings → System to see if the service is running
5. Try restarting the service (Stop, then Start in the Supply Depot)

### Maps show a gray/blank area

The Maps feature requires downloaded map data. If you see a blank area:
1. Go to **Settings → Maps Manager**
2. Download map regions for your area
3. Wait for downloads to complete
4. Return to Maps and refresh

### ERROR: Failed to load the XML library file '/data/kiwix-library.xml'

This usually means the Information Library service started before its Kiwix library index was fully initialized.

Try this recovery flow:
1. Go to **[Supply Depot](/supply-depot)**
2. Stop **Information Library (Kiwix)**
3. Wait 10-15 seconds, then start it again
4. If the error persists, run **Force Reinstall** for Information Library from the same page

After restart/reinstall completes, refresh the Information Library page.

### AI responses are slow

Local AI requires significant computing power. To improve speed:
- **Add a GPU** — An NVIDIA GPU with the NVIDIA Container Toolkit can improve AI speed by 10-20x or more
- Close other applications on the server
- Ensure adequate cooling (overheating causes throttling)
- Consider using a smaller/faster AI model if available

### How do I enable GPU acceleration for AI?

Op BOREAL detects NVIDIA GPUs when the NVIDIA Container Toolkit is installed on the host system. Op BOREAL's install doesn't set up the driver or the toolkit for you. To set up GPU acceleration:

1. **Install an NVIDIA GPU** in your server (if not already present)
2. **Install the NVIDIA Container Toolkit** on the host — follow the [official installation guide](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html)
3. **Reinstall the AI Assistant** — Go to [Supply Depot](/supply-depot), find AI Assistant, and click **Force Reinstall**

Op BOREAL will detect the GPU during installation and configure the AI to use it automatically. You'll see "NVIDIA container runtime detected" in the installation progress.

**Tip:** Run a [System Benchmark](/settings/benchmark) before and after to see the difference. GPU-accelerated systems typically see 100+ tokens per second vs 10-15 on CPU only.

### I added/changed my GPU but AI is still slow

When you add or swap a GPU, Op BOREAL needs to reconfigure the AI container to use it:

1. Make sure the **NVIDIA Container Toolkit** is installed on the host
2. Go to **[Supply Depot](/supply-depot)**
3. Find the **AI Assistant** and click **Force Reinstall**

Force Reinstall recreates the AI container with GPU support enabled. Without this step, the AI continues to run on CPU only.

### I see a "GPU passthrough not working" warning

Op BOREAL checks whether your GPU is actually accessible inside the AI container. If a GPU is detected on the host but isn't working inside the container, you'll see a warning banner on the System Information and AI Settings pages. Click the **"Fix: Reinstall AI Assistant"** button to recreate the container with proper GPU access. This preserves your downloaded AI models.

### AI Chat not available

The AI Chat page requires the AI Assistant to be installed first:
1. Go to **[Supply Depot](/supply-depot)**
2. Install the **AI Assistant**
3. Wait for the installation to complete
4. The AI Chat will then be accessible from the home screen or [Chat](/chat)

### Knowledge Base upload stuck

If a document upload appears stuck in the Knowledge Base:
1. Check that the AI Assistant is running in **Settings → Supply Depot**
2. Large documents take time to process — wait a few minutes
3. Try uploading a smaller document to verify the system is working
4. Check **Settings → System** for any error messages

### Benchmark won't share

To share results with Op BOREAL:
- Switch sharing on in **[Settings → Benchmark](/settings/benchmark)**
- Run a **Full Benchmark** with the AI Assistant installed, or a **System Benchmark**. AI Only results can't be shared
- The node needs an internet connection when you press Share

If sharing fails, check the error message for details.

### "Service unavailable" or connection errors

The service might still be starting up. Wait 1-2 minutes and try again.

If the problem persists:
1. Go to **Settings → Supply Depot**
2. Find the problematic service
3. Click **Restart**
4. Wait 30 seconds, then try again

### Downloads are stuck or failing

1. Check your internet connection
2. Go to **Settings** and check available storage
3. If storage is full, delete unused content
4. Cancel the stuck download and try again

### The server won't start

If you can't reach the dashboard at all:
1. Verify the node is powered on
2. Check network connectivity
3. Try the node's IP address directly, on port 1867 (for example `http://192.168.1.50:1867`)
4. On the node itself, run the smoke test (see Command-Line Maintenance below) or look at the logs at `http://localhost:19999`

### I forgot my Kolibri password

Kolibri passwords are managed separately:
1. If you're an admin, you can reset user passwords in Kolibri's user management
2. If you forgot the admin password, you may need to reset it via command line (contact your administrator)

---

## Updates and Maintenance

### How do I update Op BOREAL?
**[Settings → Check for Updates](/settings/update)** tells you when a newer version exists and links to its release notes. Op BOREAL never installs a new version by itself. During testing (before version 1.0), you update by hand on the node, as each version's release notes describe; the [Updates guide](/docs/updates) has the commands.

### Should I update regularly?
Yes, while you have internet access. Updates include:
- Bug fixes
- New features
- Security improvements
- Performance enhancements

### Can Op BOREAL update itself automatically?
Not Op BOREAL itself. Installed apps and content can update automatically: this is **opt-in and off by default**, and you turn it on from **[Settings → Check for Updates](/settings/update)** (and, for apps, a per-app toggle in the Supply Depot). Automatic updates run overnight, after safety checks, and never apply major version jumps. See the **[Updates guide](/docs/updates)** for a full walkthrough.

### How do I update content (Wikipedia, etc.)?
Content updates are separate from software updates:
1. Go to **Settings → Content Manager** or **Content Explorer**
2. Check for newer versions of your installed content
3. Download updated versions as needed

You can also turn on **automatic content updates** so installed Wikipedia/ZIM libraries and map regions refresh on their own overnight — see the [Updates guide](/docs/updates).

Tip: New Wikipedia snapshots are released approximately monthly.

### What happens if an app update fails?
The previous version of the app keeps running. Try the update again later, and check the app's logs from its **Manage** menu in the Supply Depot.

### Command-Line Maintenance

For troubleshooting, or when you can't reach the web interface, Op BOREAL's helper scripts are in the `bench` folder of your Op BOREAL files (`~/boreal-grid/bench` if you followed the install guide). Run them from that folder:

```bash
cd ~/boreal-grid/bench
```

**Check that everything is running:**
```bash
sudo ./smoke-test.sh
```

**Stop all services (your data stays):**
```bash
sudo ./down.sh
```

**Start all services again:**
```bash
sudo BOREAL_PREBUILT=1 ./up.sh
```
*Note: Apps the dashboard installed (such as Kiwix) need reinstalling from the dashboard after a stop and start. Your downloaded content stays.*

**Uninstall Op BOREAL:**
```bash
sudo ./uninstall.sh --dry-run    # lists what would be removed, removes nothing
sudo ./uninstall.sh
```
*Warning: This deletes Op BOREAL's settings and data and cannot be undone. It asks first, and asks whether to keep your downloaded packs and maps. It never touches Project NOMAD if NOMAD is installed on the same machine.*

**Do not use Project NOMAD's scripts** (`/opt/project-nomad/...` or `uninstall_nomad.sh`) for Op BOREAL. They manage NOMAD, not Op BOREAL, and NOMAD's uninstall script deletes NOMAD and all its data.

---

## Privacy and Security

### Is my data private?
Yes. Op BOREAL runs entirely on your hardware. Your searches, documents and AI conversations stay on your node.

When the node is online, it reads Op BOREAL's content catalog and release file from content.opboreal.ca, and downloads the content you choose from the allowed sites in **Settings → Advanced**. Those servers keep ordinary access logs. For now, map base files, the benchmark tool and parts of the AI Assistant still download from Project NOMAD's servers. Benchmark results are sent only if you switch sharing on and press Share. The privacy statement is on the [Legal Notices](/settings/legal) page.

### Can others access my node?
Yes, anyone on the same network. **Op BOREAL has no login yet**, so anyone who can reach the dashboard can use it, including installing and removing apps. Use it only on a network you trust, and don't open port 1867 to the internet.

### Does the AI send data anywhere?
No. The AI runs completely locally. Your conversations are not sent to any external service. The AI chat is built into the dashboard — there's no separate service to configure.

---

## Getting More Help

### The AI can help
Try asking a question in [AI Chat](/chat). The local AI can answer questions about many topics, including technical troubleshooting. This documentation is in its Knowledge Base, so it can also help with questions about Op BOREAL.

### Check the documentation
You're in the docs now. Use the menu to find specific topics.

### Report a problem or suggest something
Open an issue on **[github.com/opboreal/boreal-grid](https://github.com/opboreal/boreal-grid/issues)**. Don't post passwords, other sensitive information or security problems there.

### Release Notes
See what's changed in each version: **[Release Notes](/docs/release-notes)**
