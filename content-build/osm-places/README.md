# Useful places from OpenStreetMap

Builds one Places layer per province or territory: hospitals (with emergency departments flagged where mapped), clinics, pharmacies, fire halls, police, defibrillators, shelters and assembly points, community centres (often used as warming or reception centres, but check locally), drinking water, fuel and emergency phones.

## Licence

OpenStreetMap data is under the Open Database Licence (ODbL) 1.0. Allowed: any use, commercial too, including bundling. Required: credit "© OpenStreetMap contributors" where the places are shown (the dashboard adds it to the map credits), and share the built file under the ODbL (it is public on content.opboreal.ca).

## Build it

```sh
python3 -m pip install osmium
curl -LO https://download.geofabrik.de/north-america/canada/ontario-latest.osm.pbf
python3 build.py --pbf ontario-latest.osm.pbf --province ON --data-date 2026-12-20
```

Geofabrik's province files are listed at https://download.geofabrik.de/north-america/canada.html. Use the extract's own date for `--data-date`. Output: `out/places-ca-on-osm.geojson`. Refresh monthly or before a field trip.

Places mapped as buildings are placed at the average of their outline's corners. Multipolygon relations (a few large hospitals) are not read yet.

## Not checked yet

Only run on a small made-up file: this workspace could not reach Geofabrik. How complete OpenStreetMap is varies a lot by region; in the North it may be thin.
