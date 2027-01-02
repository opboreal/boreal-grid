# BOREAL Grid

**Off-grid. Not disconnected.**

BOREAL Grid is the Canadian-first, open-source offline resilience platform of [Op BOREAL™](https://opboreal.ca).

Our mission is to keep knowledge accessible and communities connected without requiring persistent internet access.

## Ecosystem
- **Op BOREAL** — the overarching initiative.
- **BOREAL Grid** — the modular resilience platform.
- **BOREAL Beacon** — individual offline server deployments.
- **BOREAL Relay** — decentralised communications integrations.

## Status
Early testing. Version 0.5.0 is a **pre-release** for testers: a Base node with offline reference packs, maps, notes and other tools, served from a small computer on your own network, in English and French. The install run sheet and the French text are drafts. There is no login yet, so run it only on a network you trust.

Op BOREAL is a downstream distribution of [Project NOMAD®](https://github.com/Crosstalk-Solutions/project-nomad) (Apache 2.0). What Op BOREAL changed is listed in [docs/boreal/CHANGES-FROM-NOMAD.md](docs/boreal/CHANGES-FROM-NOMAD.md). Op BOREAL is not affiliated with or endorsed by Crosstalk Solutions.

## Install
Follow the draft run sheet: [docs/run-sheet/INSTALL.en.md](docs/run-sheet/INSTALL.en.md). It needs a 64-bit Linux machine with Docker; supported kits are a Raspberry Pi 5 8 GB with NVMe or an Intel N100-class mini PC. Every install is still a test run, so please record what happened in the run sheet's dry-run record or in an issue.

## Release key

From 0.5.0, each release is stamped with the Op BOREAL release key (minisign, Ed25519). The installer and the updater check the stamp before they use anything. The public key, ID `23F2E7A0A7DA2A0C`:

```
untrusted comment: minisign public key 23F2E7A0A7DA2A0C
RWQMKtqnoOfyI2OLm6AB0AMx4lCjZmgKe+jTOb/di3vnZNkpnw9XftnU
```

It also ships as `bench/opboreal-release.pub`. How to check a release yourself: `docs/boreal/SIGNED-RELEASES.md`.

## Principles
Offline-first, Canadian-first, open-source, modular, privacy-preserving, affordable, interoperable, and designed for English and French accessibility.

## Contributing
Use GitHub issues for proposals and feedback. See CONTRIBUTING.md. Do not post sensitive information or security vulnerabilities publicly.

## Licence
Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Offline content packs keep their own licences, recorded in the catalog.

The licence covers the code, not the Op BOREAL name or logos. If you share a modified version or a fork, give it a name and logo of your own. See [TRADEMARKS.md](TRADEMARKS.md) ([français](TRADEMARKS.fr.md)).

Op BOREAL is not a substitute for 911 or official emergency services.

Canadian by design. Independent by necessity.
