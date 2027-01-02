# Signed releases (ADR 0008)

From 0.5.0, every Op BOREAL release comes with a **manifest**: a list of every file in the release with its SHA-256 checksum and size, and the container images a node runs, each pinned by its digest. The manifest is **stamped** (signed) with the Op BOREAL release key. The installer and the updater check the stamp, then every file, before they use anything. A failed check stops and names the file.

## Where the files are

In each release, beside the rest of the files:

```
catalog/releases/<version>/manifest.json          the list
catalog/releases/<version>/manifest.json.minisig  the stamp (minisign)
bench/opboreal-release.pub                        the Op BOREAL public key
```

The key's ID is `23F2E7A0A7DA2A0C`, and its public half also appears in the README. Trust the key you already have (from an earlier release, the installer, or opboreal.ca), never only the copy inside the download you are checking.

## Check a release yourself

On Linux (needs OpenSSL 3 or minisign, and sha256sum), from the release folder:

```sh
./bench/verify-release.sh
```

With the minisign program alone (it has a Windows build), the stamp only:

```powershell
minisign -Vm catalog\releases\<version>\manifest.json -p bench\opboreal-release.pub
```

Each prints a plain OK, or `Stop:` followed by what failed.

## What is in manifest.json

| Field | Meaning |
| --- | --- |
| `format` | Manifest format, `1` |
| `version` | The Op BOREAL version; must match `VERSION` and the stamp's comment (`opboreal-grid <version> <commit>`) |
| `source_commit` | The commit the release was built from |
| `install.archive_url` | Where the installer downloads the release files (the boreal-grid tag on GitHub) |
| `next_public_key` | Set only when the release key is being replaced: the next key, vouched for by this stamp |
| `images[]` | `service`, `ref` (name and tag), `digest` (the multi-arch index, `sha256:...`), `platforms` |
| `files[]` | `path`, `sha256`, `size`: every file of the release except the manifest and its stamp |

Each image and file sits on its own line, so shell tools on a node can read the list once the stamp has checked out. Files in a download that the manifest does not list are ignored.

## How releases get stamped

CI builds and stamps the manifest after the version bump publishes the dashboard image, and never stamps a version twice. The private half of the key stays with the project; nodes carry only the public half. See ADR 0008 in the project's operations records for the reasons and the risks.
