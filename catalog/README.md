# Op BOREAL content catalog

Status: on `main` (first drafted on branch `content/boreal-catalog`). Built 2026-12-15 from Op BOREAL's content inventory (its "can ship now" list) and checked against Project N.O.M.A.D. at commit `f0786a0` (8 Dec 2026).

These files tell an Op BOREAL node what content it can download. They use the same JSON layout as NOMAD's `collections/` folder, so a copy of NOMAD can read them once its catalog addresses point here.

## Layout

| File | What it lists | NOMAD equivalent |
|---|---|---|
| `en/kiwix-categories.json`, `fr/kiwix-categories.json` | Reference packs (Kiwix ZIM files) grouped into categories and tiers | `collections/kiwix-categories.json` |
| `en/wikipedia.json`, `fr/wikipedia.json` | The main Wikipedia choice (one size, one language) | `collections/wikipedia.json` |
| `en/maps.json`, `fr/maps.json` | Canadian map packs by region | `collections/maps.json` |

`en/` and `fr/` list the same content. Only the names and descriptions change, so the dashboard can load the file that matches its interface language. (Since ADR 0006: the node offers packs from the file of its default language, and shows each person names and descriptions from the file of their own interface language, matched by `slug` and `id`. Keep slugs and ids identical across languages; an entry missing from one file keeps the other file's text.) Both files carry English and French packs, because a bilingual node should be able to install both. Each category's `language` field says which language the content itself is in.

There is no `creator-packs.json`. See "Left out" below.

## What each entry records

Every pack has the fields NOMAD expects (`id`, `version`, `title`, `description`, `url`, `size_mb`) plus two BOREAL fields:

- `license`: `id` (SPDX form where one exists), `name`, `url`, `commercial_use`, `attribution` (the credit line to show), `conditions`.
- `boreal`:
  - `status`: `ready` (file exists at the address given), `verify` (address follows Kiwix's naming but was not checked) or `to-build` (BOREAL has to produce the file).
  - `licence_checked`: `verified 2026-12-14` where the inventory task opened the licence page, `inferred` where it did not.
  - `bundle`: `kit` means the licence allows commercial use, so the pack can go on a preloaded kit. Nothing in this catalog is download-only yet, because non-commercial packs were left out.
  - `notes`: anything the person installing should know.

**NOMAD drops these two fields.** Its catalog checker (VineJS, `admin/app/validators/curated_collections.ts`) removes keys it doesn't know, so a stock NOMAD copy will load the files without error but won't show licences or status. The dashboard work has to add `license` and `boreal` to the schema before the interface can show credits or hide packs that aren't ready.

## Pointing a NOMAD copy at this catalog

The inventory said four addresses need changing. At `f0786a0` it is six, all in `admin/`:

1. `app/services/collection_manifest_service.ts`, `SPEC_URLS.zim_categories`
2. same file, `SPEC_URLS.maps`
3. same file, `SPEC_URLS.wikipedia`
4. same file, `SPEC_URLS.creator_packs` (remove the Creator Packs feature instead; its checker rejects an empty list)
5. `app/services/zim_service.ts`, `WIKIPEDIA_OPTIONS_URL`
6. `app/services/kiwix_catalog_service.ts`, `GITHUB_PMTILES_URL` (where map updates are checked; it lists NOMAD's US map repository)

Since 2026-12-22 a node reads these files from the published copy at `https://content.opboreal.ca/catalog` (`BOREAL_CATALOG_URL`), so curated content changes reach nodes without a `git pull`. When that copy can't be fetched or fails its checks, the node uses the copy that ships with its install (`BOREAL_CATALOG_FALLBACK_URL`; the bench `catalog` service serves `../catalog`), and failing both it keeps its last good copy. See "Publishing catalog changes" below.

## Publishing catalog changes

The published catalog is whatever content.opboreal.ca serves (`services/content-site/`, deployed from boreal-grid). A change there reaches every online node the next time its dashboard reads the catalog (Content Explorer, Easy Setup, the content update check), including nodes with automatic content updates switched on.

- Publish only packs you have downloaded and opened yourself. Treat Redeploy of the content host as the release step for the catalog.
- Keep changes to adding things. If the file format ever has to change in a way older dashboards can't read, publish it under a new address (`/catalog/v2/`) and point new dashboards there, so nodes that haven't updated keep working.
- A file that is not valid JSON or fails the dashboard's checks is ignored and the node uses its shipped copy, so a broken file doesn't stop nodes. A valid file with a wrong link or size still goes everywhere; the two checks below limit what a wrong link can do.

## Download safety checks

**Allowed download sites.** A pack from the catalog downloads only from a site on the node's list: `download.kiwix.org` and `content.opboreal.ca` by default (`BOREAL_ALLOWED_DOWNLOAD_SITES`), changeable by the owner in Settings > Advanced. A host name allows https links to that host only; a full origin such as `http://192.168.1.20:8080` allows a local mirror. The check is on the catalog's link; Kiwix then redirects to its mirrors. Links the owner types in themselves are not limited. Add any new host to the default list before a catalog entry uses it, or nodes will refuse the download.

**Checksums.** Any pack or Wikipedia option may carry `sha256` (64 hex digits), the SHA-256 of the file at its `url`. The dashboard hashes the finished download before it replaces anything and deletes a file that doesn't match. A pack with a checksum always installs that exact file, not a newer Kiwix build, so the checksum always fits (content updates still offer newer builds, without a catalog checksum). A malformed `sha256` fails the whole file, which then falls back to the shipped copy.

Kiwix publishes a checksum next to each file (`<url>.sha256`). To fill them in, on a machine that can reach download.kiwix.org:

```sh
node catalog/tools/fill-sha256.mjs --check   # what would change
node catalog/tools/fill-sha256.mjs           # write them into en/ and fr/
```

Add `--latest` to also fix dead links: when a pack's file is gone from Kiwix, the tool takes the newest file with the same name from Kiwix's folder and updates the entry's `url`, `version`, `size_mb` and `sha256` together. Packs whose file still exists stay on their version. When no file with that name exists, it lists similar names so the entry can be fixed by hand.

Without Node.js, with Docker: `docker run --rm -v "$PWD/catalog:/catalog" node:22-alpine node /catalog/tools/fill-sha256.mjs`. It writes the same value into every entry with that url, in both languages, and reports files it couldn't find (usually a `verify` entry whose name is wrong). Re-run it, or bump the entry, whenever a pack's `url` changes.

## How the packs behave on install

- **Kiwix packs:** at install, NOMAD asks Kiwix's catalogue for the newest file with the same `id` and uses it if it is newer than the catalog's `version` (unless the entry has a `sha256`, which pins it to the catalog's file). That is why the unchecked French entries carry an old `version` (`2025-01`): Kiwix should hand back the current file. If that lookup fails, the install falls back to the address in the catalog, which may not exist. Confirm each French file before a pilot. Since 2026-12-22 the French entries use the file names and sizes in Silo72's directory (see "Added from Silo72's directory" below), which are newer but still not confirmed on Kiwix's own server.
- **Wikipedia:** NOMAD downloads the chosen option's address directly, with no catalogue lookup. So the French options in `fr/wikipedia.json` will fail until their file names and sizes are confirmed. NOMAD also only lets a node pick one Wikipedia, and its clean-up code assumes `wikipedia_en_` file names. For now the other language's Wikipedia sits in `kiwix-categories.json` as its own category. The dashboard work should decide whether to allow two choices instead.
- **Maps:** none of the 14 Canadian packs exist yet. Their addresses use `https://content.opboreal.ca/maps/`, the planned content host (decided 2026-12-14: a public read-only bucket behind that name, so a CDN can be added later by changing DNS only). That name doesn't resolve yet. Don't point a live node's maps setting here until the packs are built and hosted.

## Contents

### Reference packs (both locale files)

| Category | Packs | Language | Status |
|---|---|---|---|
| Medical reference | Wikipedia Medicine; NHS Medicines A to Z (labelled UK) | EN | ready |
| Medical reference (French) | WikiMed FR (864 MB) | FR | verify |
| Outdoors and radio | Stack Exchange: The Great Outdoors, Amateur Radio | EN | ready |
| Home, vehicle and garden | Stack Exchange: Motor Vehicle Maintenance, Gardening; Home Improvement in the second tier | EN | ready |
| Education and reference | Wikibooks (no images); Wikiversity in the second tier | EN | ready |
| French reference | Wiktionnaire; Wikivoyage FR in the second tier | FR | verify |
| Education (French) | Wikibooks FR (Wikilivres); Vikidia, the encyclopedia for ages 8 to 13, in the second tier | FR | verify |
| Off-grid power, water and repair | Appropedia, Restarters repair wiki, Stack Exchange: Sustainable Living; energypedia in the second tier | EN | verify |
| Second-language Wikipedia | French Wikipedia in the English file (top 50,000 with images, or all articles without images); English Wikipedia in the French file (no images) | FR / EN | verify / ready |

Wikipedia: `en/wikipedia.json` keeps NOMAD's five English sizes (ready). `fr/wikipedia.json` offers four French sizes (verify): top 50,000 articles with images (5,500 MB) and all articles without images (18,600 MB), both from Silo72's directory, plus all articles compact and with images, whose sizes are still unknown and set to 0.

### Map packs

Six regions, 14 packs: Atlantic Canada (NL, NS, NB, PE), Quebec, Ontario (Southern and Northern), Prairies (MB, SK, AB), British Columbia, and the North (YT, NT, NU). Ontario is split because the research brief singles out Southern Ontario for mesh testing. Decided 2026-12-14: Northern Ontario follows the province's official list of Northern Ontario districts, and Southern Ontario is the rest.

Each pack is meant to combine OpenStreetMap (as a Protomaps basemap extract, as NOMAD does), NRCan CanVec contours and water, and Canadian Geographical Names for search. Credit line: "© OpenStreetMap contributors (ODbL). Contains information licensed under the Open Government Licence – Canada."

NOMAD can already cut a whole-country map, Canada included, from Protomaps' daily world build on the device (`map_service.ts`, `extractRegion`). That gives OpenStreetMap only, with no CanVec contours, and no province-sized packs.

## Canadian packs and the maple leaf (2026-12-23)

Any entry can say where its content comes from with `boreal.origin` (ISO country code). `"CA"` makes the dashboard show a small maple leaf beside the pack, on its category card and on its map collection, and Content Explorer has a "Canadian sources only" switch. A category or map collection can also carry `origin: "CA"` itself. Mark a pack Canadian when a Canadian publisher or Canadian open data made it, not when it is merely useful in Canada (Wikipedia is not marked).

Marked now: the new `canada` category (first in the list), all 14 map packs, and every Places layer. All of them are `to-build`, so until the first ones are built and set to `ready`, a node shows no leaf at all.

### Canada: emergencies and health (`canada` category)

| Pack | Licence | Bundle | Built by |
|---|---|---|---|
| Canadian health facilities (`boreal_ca_health-facilities`) | OGL – Canada | kit | `content-build/health-facilities` |
| Canada.ca: Get prepared (`boreal_ca_canada-ca-preparedness`) | canada.ca terms, non-commercial | download-only | `content-build/canada-ca` |

Both point at `https://content.opboreal.ca/zim/`, which isn't served yet: the files go to the same storage planned for `/maps/`. The health data are from 2019-2020 (ODHF v1.1, the newest Statistics Canada has published).

## Places layers (`places.json`, 2026-12-23)

`places.json` (one file, titles in both languages) lists map pin layers for the dashboard's Places panel: `places-ca-health` (all of Canada, from ODHF) and one OpenStreetMap layer per province or territory (`places-ca-<code>-osm`). A node downloads a layer from an allowed site, checks `sha256` when given, checks the file is points with known kinds, and keeps it in `storage/maps/places/`. Format and kinds: `admin/app/boreal/places.ts`; builders in `content-build/`. Layers are `to-build` until uploaded to `https://content.opboreal.ca/places/`.

## Added from Silo72's directory (2026-12-22)

These packs were found through silo72.ca/directory, a free Canadian preparedness list run from Ottawa, and both groups below were added on 2026-12-22. Every pack points at Kiwix's own server, not at Silo72, so the catalog does not depend on it.

- **French:** current file names for WikiMed FR (2026-10, 864 MB), Wiktionnaire (2026-08, 2,500 MB) and French Wikipedia without images (2026-05, 18,600 MB); new: French Wikipedia top 50,000 with images (2026-10, 5,500 MB), Wikivoyage FR (2026-10, 420 MB), Wikibooks FR (2026-10, 332 MB), Vikidia (2026-09, 1,900 MB).
- **English off-grid:** energypedia (2026-06, 800 MB), Restarters repair wiki (2026-10, 17 MB), Stack Exchange: Sustainable Living (2026-10, 28 MB), Appropedia (582 MB; Silo72 gives no file name, so the entry uses Kiwix's naming with an old version and relies on the install-time lookup).
- **Licences:** Wikimedia and Stack Exchange as elsewhere in this catalog. Checked on the publishers' own pages 2026-12-22: Vikidia (CC BY-SA 3.0 or GFDL, media per file), Restarters Wiki (CC BY-SA 4.0), energypedia (CC BY-SA; its terms name 3.0 in the text and 4.0 in the footer). Appropedia's version (3.0 or 4.0) is still to confirm.
- **Status:** all `verify`. File names, dates and sizes come from Silo72's listing (publisher check 2026-12-10); download.kiwix.org and library.kiwix.org could not be reached when these entries were written. Confirm on a node before a pilot.

Silo72's own field guides, PDFs and hospital map pins are not in the catalog: its directory labels them MIT, but its Terms of Use call them proprietary, for personal non-commercial sharing only, with republishing needing written permission. The open provincial hospital datasets and Geofabrik province extracts it cites are candidates for BOREAL's own builds.

## Left out, and why

- **NOMAD Creator Packs:** their licence forbids bundling with forks or other distributions.
- **TED, TED-Ed:** no commercial use, no derivatives.
- **MedlinePlus:** includes copyrighted A.D.A.M. and ASHP content.
- **FDA drug labels:** US labels; NOMAD's `dataset` type is wired to the FDA pipeline only.
- **NOMAD's map packs:** US states only.
- **iFixit, Khan Academy, LibreTexts (NC books), Canadian Prepper and other video packs:** non-commercial or no licence. If added later, they go in as download-only, fetched from the publisher at the user's choice.
- **CDC, Military Medicine, Ready.gov, zimgit collections, Project Gutenberg:** licences not checked yet, or US-specific. Candidates for a later pass.

## Canadian packs still to build

These are open-licensed but exist only as web pages or datasets, not as packs a node can install:

| Source | Licence | What BOREAL has to make |
|---|---|---|
| Health Canada: Wildfire smoke 101, Extreme cold (Open Government Portal records) | OGL-Canada 2.0 | A small bilingual ZIM |
| Health Canada Drug Product Database | OGL-Canada 2.0 | A Canadian drug-name lookup; NOMAD's dataset pipeline only handles FDA data |
| Canadian Geographical Names | OGL-Canada 2.0 | Place-name search index per map region |
| NRCan CanVec | OGL-Canada 2.0 | Contour and water layers for the map packs |
| Canadian first aid | Needs a partner (Red Cross, St. John Ambulance) | Not buildable from open sources yet |

## Credit

The file layout follows Project N.O.M.A.D. by Crosstalk Solutions (Apache License 2.0). Pack ids, addresses, versions and sizes for packs NOMAD also lists come from its `collections/` files at commit `f0786a0`. Names, descriptions, French text, licence records and the Canadian map packs are BOREAL's own. No NOMAD code is copied here; when NOMAD's code is brought into this repository, its LICENSE and notices come with it.
