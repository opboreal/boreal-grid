# Canadian health facilities pack

Turns Statistics Canada's Open Database of Healthcare Facilities (ODHF) into:

- `boreal_ca_health-facilities_<version>.zim`: a bilingual page to find a hospital or clinic by town, name or postal code, with one plain page per province (works without JavaScript and is found by Kiwix search). Each result has **Show on the map**, which opens the dashboard map at that spot (it assumes the dashboard is on port 1867 of the same machine).
- `places-ca-health.geojson`: the same facilities as pins for the dashboard's Places layer.

## The data, and how old it is

- Source page: https://www.statcan.gc.ca/en/lode/databases/odhf (English CSV in `ODHF_v1.1.zip`; the French file is `BDOES.zip`).
- Licence: Open Government Licence – Canada. Commercial use and bundling on kits are allowed; keep the attribution statement (the pages and the map credit carry it).
- **Version 1.1 is from 2020.** Statistics Canada collected it from provincial lists between November 2019 and June 2020, and some of those lists were older. No newer version has been published (checked 2026-12-23), and the page gives no update schedule. Expect closed, moved and missing facilities. The pages say so and tell people to call 911 and confirm by phone.
- Fresher data: provincial open data (Ontario, Quebec, BC and others publish facility lists) or OpenStreetMap (`../osm-places`). A later version of this builder could merge them.

## Build it

```sh
python3 -m pip install libzim
curl -LO https://www150.statcan.gc.ca/n1/en/pub/13-26-0001/2020001/ODHF_v1.1.zip
unzip ODHF_v1.1.zip
python3 build.py --csv ODHF_v1.1/odhf_v1.1.csv --data-date 2020-06 --zim
```

The zip holds a folder `ODHF_v1.1/` with `odhf_v1.1.csv` and the metadata PDF (checked 2026-12-22). On Ubuntu, install `python3-venv` and put libzim in a virtual environment (`python3 -m venv ~/boreal-venv && ~/boreal-venv/bin/pip install libzim`), then run the builder with `~/boreal-venv/bin/python`. On Windows PowerShell, download the zip in a browser, unzip it, then run the last line with `py` in place of `python3`. The builder reads the column names listed in Statistics Canada's metadata (`facility_name`, `odhf_facility_type`, `latitude` and so on) and stops with a message if it finds no facilities.

Output goes to `./out`. Refresh: download the newest ODHF file, run again with its data date and a new `--version`, then publish as in `../README.md`.

## Not checked yet

- The real ODHF file has not been run through it: this workspace could not reach statcan.gc.ca. The tests use made-up rows with the documented column names.
- The pages have not been opened in Kiwix or a browser.
- The French text is AI-written and needs a fluent read.
