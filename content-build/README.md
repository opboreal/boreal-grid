# Op BOREAL content builds

Tools that turn Canadian sources into packs an Op BOREAL node can install. Each folder has its own README.

| Folder | Makes | Source and licence |
|---|---|---|
| `health-facilities/` | A bilingual search pack (ZIM) of hospitals, clinics and care homes, plus the Places map layer `places-ca-health` | Statistics Canada, Open Database of Healthcare Facilities (OGL – Canada) |
| `osm-places/` | One Places map layer per province or territory: hospitals, clinics, pharmacies, fire halls, police, defibrillators, shelters, community centres, drinking water, fuel | OpenStreetMap (ODbL) |
| `canada-ca/` | A ZIM of canada.ca's Get Prepared and wildfire smoke pages, English and French, with the official symbols blanked | canada.ca terms: non-commercial reproduction only |
| `common/` | `zimpack.py`, which packs a folder of static files into a ZIM | |

Every builder runs on Python 3.10 or newer. ZIM output needs `python3 -m pip install libzim`; the OpenStreetMap builder needs `python3 -m pip install osmium`; the canada.ca crawl needs Docker.

## Publishing a built pack

1. Build it, open it (Kiwix for a ZIM; the dashboard map for a Places layer) and check it yourself.
2. Mark it ready and stage it, from the repository root:

   ```sh
   python3 content-build/mark_ready.py PATH/TO/FILE --check   # what would change
   python3 content-build/mark_ready.py PATH/TO/FILE           # set ready, version, size, sha256 (both languages); copy to out/publish/
   ```

3. Upload what's staged to the content host's pack folder (first time: `services/content-site/README.md`, "Pack files"):

   ```sh
   rsync -av --ignore-existing content-build/out/publish/ YOU@SERVER:/srv/opboreal-packs/
   ```

4. Commit the catalog change and publish a release that includes it. Nodes see the pack once the content host
   is redeployed with that catalog.

Until step 2, nodes hide the entries (`to-build`), so nothing half-built reaches anyone. A published file name never
changes content: rebuild under a new `--version` instead.

## Tests

```sh
python3 -m unittest discover -s health-facilities/test
python3 -m unittest discover -s osm-places/test
python3 -m unittest discover -s canada-ca/test
python3 -m unittest discover -s test
```

They use small made-up sample files, not the real data.
