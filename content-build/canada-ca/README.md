# canada.ca preparedness pack

A ZIM of the Government of Canada's **Get Prepared** pages (kits, plans, hazards such as wildfires, winter storms, heat and cold), Health Canada's **wildfire smoke** pages and the public health emergency preparedness pages, in English and French. Start pages: `seeds.txt`.

## What the terms allow (read 2026-12-23)

From https://www.canada.ca/en/transparency/terms.html (modified 2025-09-05):

- **Allowed:** reproducing the pages in whole or in part, in any format, for **non-commercial** purposes, without asking, if you take care the copy is accurate, credit the title and author, and say it is a copy of the version on canada.ca. The pack's metadata and catalog credit line do this.
- **Not allowed without permission:** commercial redistribution.
- **Never without written permission, even non-commercially:** the Canada wordmark, the Arms of Canada and the flag symbol. Every canada.ca page shows the wordmark and the flag signature, so `strip_symbols.py` replaces those image files with blank ones after the crawl.
- Some pages carry third-party material (photos, partner content) with its own copyright.

What that means for Op BOREAL (a plain reading, not legal advice): a free download from content.opboreal.ca fits non-commercial use. A preloaded kit that someone sells does not, so the catalog marks the pack `download-only` and `commercial_use: false`. Two ways to widen that later: ask the departments (Public Safety Canada, Health Canada) for written permission, or use the same guides where they are published on open.canada.ca under the Open Government Licence.

## Build it

Needs Docker and a connection that reaches www.canada.ca.

```sh
docker run --rm ghcr.io/openzim/zimit zimit --help    # check the flags first
./build.sh 300                                         # a quick test, 300 pages (asks for sudo for Docker)
./build.sh                                             # the full slice (stops at 1,500 pages)
```

The script crawls with zimit, lists and blanks the symbol images, and writes `out/boreal_ca_canada-ca-preparedness_<yyyy-mm>.zim` with its checksum. Then open it in Kiwix and check: no wordmark or flag in the header and footer, French pages present (they come in through each English page's language link), nothing obviously off-topic.

## Not checked yet

Not run at all: this workspace could not reach canada.ca or pull the zimit image. The flags follow zimit's README and Browsertrix's options, and may need adjusting for the zimit version you pull; the size is unknown. `strip_symbols.py` is tested on a small made-up ZIM. Ice safety and boil-water advice are not in this slice: canada.ca has only technical guidance on boil-water advisories, and ice safety is mostly the Canadian Red Cross's (part of the first aid permission already asked for).
