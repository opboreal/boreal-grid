# Getting Started with Op BOREAL

This guide will help you get the most out of your Op BOREAL node. Op BOREAL is built on Project NOMAD®, so many of the tools below come from Project NOMAD.

---

## System Requirements

If you already have Op BOREAL running, you can skip this section. It is here for when you are planning a second node, moving to different hardware, or helping someone else get set up.

### Operating System

Op BOREAL runs on any 64-bit Linux with Docker Engine and Compose v2.

| Support level | Operating system |
|---|---|
| **Main path** | Ubuntu, Debian, Raspberry Pi OS |
| **Tested so far** | Ubuntu 26.04.1 |
| **Community-supported** | Other distributions where Docker runs, such as Mint, Fedora or Arch |

Windows and macOS are not supported. Op BOREAL does not need a desktop environment, since everything is accessed through a browser.

The [install run sheet](https://github.com/opboreal/boreal-grid/blob/main/docs/run-sheet/INSTALL.en.md) walks through an install step by step. It is still a draft for testers.

### Hardware

Op BOREAL itself is lightweight. What drives your requirements is the content and tools you choose to install, and whether you want to run AI locally.

**Supported kits for a Base node:** a Raspberry Pi 5 with 8 GB and an NVMe SSD, or an Intel N100-class mini PC. Other computers may work and are community supported.

**Minimum, without local AI:**

- 64-bit Intel, AMD or ARM processor
- 4 GB RAM
- 10 GB free disk space to start, plus room for whatever content you download (100 GB or more for Wikipedia and maps)

**Recommended, with local AI:**

- AMD Ryzen 7 or Intel Core i7 or better
- 32 GB RAM
- NVIDIA RTX 3060 or AMD equivalent, more VRAM lets you run larger models
- 250 GB or more of free disk space, preferably an SSD

A stable internet connection is required during installation and content downloads. After that, Op BOREAL is designed to run fully offline.

### A note on GPU drivers

Op BOREAL's install does **not** set up GPU support. To use an NVIDIA graphics card for the AI Assistant, install the NVIDIA driver and the [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html) on the host yourself.

On Ubuntu, the easiest way to get the driver is to check **"Install third-party drivers for graphics and Wi-Fi hardware"** during setup. Once the driver and toolkit are in place, use **Force Reinstall** on the AI Assistant in the [Supply Depot](/supply-depot) to pick them up.

Without a GPU, the AI Assistant still works. It just runs on the CPU, which is considerably slower.

---

## Easy Setup Wizard

If this is your first time using Op BOREAL, the Easy Setup wizard will help you get everything configured.

**[Launch Easy Setup →](/easy-setup)**

![Easy Setup wizard, step 1: choose your language and apps](/docs/easy-setup-step1.webp)

The wizard walks you through a few short steps:
1. **Apps** — Pick the node's language, then the core apps: Information Library, Education Platform and AI Assistant. Notes, data tools and other add-ons are in the [Supply Depot](/supply-depot) any time
2. **Maps** — Select the regions you want offline maps for
3. **Content** — Choose a Wikipedia package and curated collections. Most collections come in tiers, such as Essential and Standard; a higher tier includes everything in the one below it

![Curated collections with a tier chosen on some of them](/docs/easy-setup-tiers.webp)
4. **AI** — Choose AI models to download (this step appears only if you picked the AI Assistant)
5. **Review** — Confirm your selections and start downloading

Depending on what you selected, downloads may take a while. You can monitor progress in the Settings area, continue using features that are already installed, or leave your node running overnight for large downloads.

---

## Understanding Your Tools

### Information Library — Offline Knowledge (Kiwix)

The Information Library stores compressed versions of websites and references that work without internet.

**What's included:**
- Full Wikipedia (millions of articles)
- Medical references and first aid guides
- How-to guides and survival information
- Classic books from Project Gutenberg

**How to use it:**
1. Click **Information Library** from the dashboard home screen or the [Supply Depot](/supply-depot)
2. Choose a collection (like Wikipedia)
3. Search or browse just like the regular website

---

### Education Platform — Offline Courses (Kolibri)

The Education Platform provides complete educational courses that work offline.

**What's included:**
- Khan Academy video courses
- Math, science, reading, and more
- Progress tracking for learners
- Works for all ages

**How to use it:**
1. Click **Education Platform** from the dashboard home screen or the [Supply Depot](/supply-depot)
2. Sign in or create a learner account
3. Browse courses and start learning

**Tip:** Kolibri supports multiple users. Create accounts for each family member to track individual progress.

---

### AI Assistant — Built-in Chat

![AI Chat interface](/docs/ai-chat.webp)

Op BOREAL includes a built-in AI chat interface powered by Ollama. It runs entirely on your node — no internet needed, no data sent anywhere.

**What can it do:**
- Answer questions on any topic
- Explain complex concepts simply
- Help with writing and editing
- Reference your uploaded documents via the Knowledge Base
- Brainstorm ideas and assist with problem-solving

**How to use it:**
1. Click **AI Chat** from the dashboard or go to [Chat](/chat)
2. Type your question or request
3. The AI responds in conversational style

**Tip:** Be specific in your questions. Instead of "tell me about plants," try "what vegetables grow well in shade?"

**Tip:** Answers use metric units and a Canadian context unless you ask for something else. You can give the assistant your own name under **Models & Settings → Assistant Name**; the picture above shows one renamed "Betchly".

**Note:** The AI Assistant must be installed first. Enable it during Easy Setup or install it from the [Supply Depot](/supply-depot).

**GPU Acceleration:** With an NVIDIA GPU, AI responses are dramatically faster (10-20x improvement). Op BOREAL's install doesn't set it up: install the NVIDIA driver and the NVIDIA Container Toolkit on the host (see the note on GPU drivers above), then go to the [Supply Depot](/supply-depot) and **Force Reinstall** the AI Assistant to enable it.

---

### Knowledge Base — Document-Aware AI

![Knowledge Base upload interface](/docs/knowledge-base.webp)

The Knowledge Base lets you upload documents so the AI can reference them when answering your questions. It uses semantic search (RAG via Qdrant) to find relevant information from your uploaded files.

**Supported file types:**
- PDFs, text files, and other document formats
- This documentation is automatically loaded when the AI Assistant is installed

**How to use it:**
1. Go to **[Knowledge Base →](/knowledge-base)**
2. Upload your documents (PDFs, text files, etc.)
3. Documents are processed and indexed automatically
4. Ask questions in AI Chat — the AI will reference your uploaded documents when relevant
5. Remove documents you no longer need — they'll be deleted from the index and local storage

**Use cases:**
- Upload emergency plans for quick reference during a crisis
- Load technical manuals and SOPs for offline work sites
- Add curriculum guides for homeschooling
- Store research papers for academic work

---

### Maps — Offline Navigation

![Offline maps viewer, centred on Toronto](/docs/maps.webp)

View maps without internet. Download the regions you need before going offline.

**How to use it:**
1. Click **Maps** from the dashboard
2. Navigate by dragging and zooming
3. Search for locations using the search bar

**To add more map regions:**
1. Go to **Settings → Maps Manager**
2. Select the regions you need
3. Click Download

**Tip:** Download maps for areas you travel to frequently, plus neighboring regions just in case.

**[Open Maps →](/maps)**

---

## Managing Your Server

### Adding More Content

As your needs change, you can add more content anytime:

- **More apps:** Settings → Supply Depot
- **More references:** Settings → Content Explorer or Content Manager
- **More map regions:** Settings → Maps Manager
- **More educational content:** Through Kolibri's built-in content browser

### Wikipedia Selector

![Content Explorer: browse and download Wikipedia packages and curated collections](/docs/content-explorer.webp)

Op BOREAL includes a dedicated Wikipedia content management tool for browsing and downloading Wikipedia packages.

**How to use it:**
1. Go to **[Content Explorer →](/settings/zim/remote-explorer)**
2. Browse available Wikipedia packages by language and size
3. Select and download the packages you want

**Note:** Selecting a different Wikipedia package replaces the previously downloaded version. Only one Wikipedia selection is active at a time.

### System Benchmark

![System Benchmark with score and Builder Tag](/docs/benchmark.webp)

Test your hardware performance and see how your node compares with others.

**How to use it:**
1. Go to **[System Benchmark →](/settings/benchmark)**
2. Choose a benchmark type: Full, System Only, or AI Only
3. View your Op BOREAL Score (a weighted composite of CPU, memory, disk, and AI performance, using Project NOMAD's Score v2 formula)
4. If you want, switch sharing on, choose a Builder Tag or share anonymously, and press **Share with Op BOREAL**. The page shows exactly what will be sent first
5. See shared results at [benchmarks.opboreal.ca](https://benchmarks.opboreal.ca)

**Note:** Full Benchmarks with the AI Assistant installed, and System Benchmarks, can be shared. AI Only results can't.

### Keeping Things Updated

While you have internet, periodically check for updates:

1. Go to **[Settings → Check for Updates](/settings/update)** to see whether a newer version of Op BOREAL exists
2. If one does, follow its release notes. Op BOREAL never installs a new version by itself
3. Update apps from their cards in the Supply Depot, and content from the Content Manager and Maps Manager

**Automatic updates:** Installed apps and content can each be set to update automatically on an opt-in basis, with safety checks and an overnight window. See the **[Updates guide](/docs/updates)** for the full picture.

### Monitoring System Health

Check on your node anytime:

1. Go to **Settings → System**
2. View CPU, memory, and storage usage
3. Check system uptime and status

---

## Tips for Best Results

### Before Going Offline

- **Update everything** — Run software and content updates
- **Download what you need** — Maps, references, educational content
- **Test it** — Make sure features work while you still have internet to troubleshoot

### Storage Management

Your node has limited storage. Prioritize:
- Content you'll actually use
- Critical references (medical, survival)
- Maps for your region
- Educational content matching your needs

Check storage usage in **Settings → System**.

### Getting Help

- **In-app docs:** You're reading them now
- **AI assistant:** Ask a question in [AI Chat](/chat)
- **Release notes:** See what's new in each version

---

## Next Steps

You're ready to use Op BOREAL. Here are some things to try:

1. **Look something up** — Search for a topic in the Information Library
2. **Learn something** — Start a Khan Academy course in the Education Platform
3. **Ask a question** — Chat with the AI in [AI Chat](/chat)
4. **Explore maps** — Find your neighborhood in the Maps viewer
5. **Upload a document** — Add a PDF to the [Knowledge Base](/knowledge-base) and ask the AI about it

Enjoy your offline knowledge node!
