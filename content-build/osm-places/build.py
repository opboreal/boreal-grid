#!/usr/bin/env python3
"""Build a Places layer (map pins) for one province or territory from OpenStreetMap.

Input: an OpenStreetMap extract (.osm.pbf), for example a province file from
Geofabrik: https://download.geofabrik.de/north-america/canada.html
Licence: Open Database Licence (ODbL) 1.0. Credit "© OpenStreetMap contributors"
wherever the pins are shown, and offer the built file under the ODbL.

Output: places-ca-<code>-osm.geojson, the same format as the health facilities
pins, read by the dashboard's Places layer.

Run:  python3 build.py --pbf ontario-latest.osm.pbf --province ON
(--data-date is read from the extract's header when left out)
Needs pyosmium:  python3 -m pip install osmium
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path

try:
    import osmium
except ImportError as exc:  # pragma: no cover
    raise SystemExit("pyosmium is missing. Install it with:  python3 -m pip install osmium") from exc

PROVINCES = {
    "NL": ("Newfoundland and Labrador", "Terre-Neuve-et-Labrador"),
    "PE": ("Prince Edward Island", "Île-du-Prince-Édouard"),
    "NS": ("Nova Scotia", "Nouvelle-Écosse"),
    "NB": ("New Brunswick", "Nouveau-Brunswick"),
    "QC": ("Quebec", "Québec"),
    "ON": ("Ontario", "Ontario"),
    "MB": ("Manitoba", "Manitoba"),
    "SK": ("Saskatchewan", "Saskatchewan"),
    "AB": ("Alberta", "Alberta"),
    "BC": ("British Columbia", "Colombie-Britannique"),
    "YT": ("Yukon", "Yukon"),
    "NT": ("Northwest Territories", "Territoires du Nord-Ouest"),
    "NU": ("Nunavut", "Nunavut"),
}


def classify(tags) -> str | None:
    """Map OpenStreetMap tags to a Places kind, or None to skip."""
    amenity = tags.get("amenity")
    healthcare = tags.get("healthcare")
    emergency = tags.get("emergency")
    if amenity == "hospital" or healthcare == "hospital":
        return "hospital"
    if amenity in ("clinic", "doctors") or healthcare in ("clinic", "centre", "doctor"):
        return "clinic"
    if amenity == "pharmacy" or healthcare == "pharmacy":
        return "pharmacy"
    if amenity == "fire_station":
        return "fire"
    if amenity == "police":
        return "police"
    if emergency == "defibrillator":
        return "aed"
    if amenity == "social_facility" and tags.get("social_facility") in ("shelter", "outreach"):
        return "shelter"
    if emergency == "assembly_point":
        return "shelter"
    if amenity == "community_centre":
        return "community"
    if amenity in ("drinking_water", "water_point") or (
        tags.get("man_made") == "water_tap" and tags.get("drinking_water") == "yes"
    ):
        return "water"
    if amenity == "fuel":
        return "fuel"
    if emergency == "phone":
        return "phone"
    return None


def _address(tags) -> tuple[str, str, str]:
    street = " ".join(p for p in (tags.get("addr:housenumber", ""), tags.get("addr:street", "")) if p)
    city = tags.get("addr:city", "")
    postal = tags.get("addr:postcode", "").upper()
    return street, city, postal


class PlacesHandler(osmium.SimpleHandler):
    def __init__(self, province: str):
        super().__init__()
        self.province = province
        self.features: list[dict] = []

    def _add(self, osm_type: str, osm_id: int, tags, lon: float, lat: float) -> None:
        kind = classify(tags)
        if not kind:
            return
        if tags.get("disused:amenity") or tags.get("abandoned:amenity"):
            return
        name = tags.get("name") or tags.get("name:en") or tags.get("name:fr") or ""
        if not name and kind in ("hospital", "clinic", "pharmacy", "fire", "police", "shelter", "community"):
            # Unnamed places of these kinds are usually mapping fragments.
            if kind != "fire":
                return
        street, city, postal = _address(tags)
        props = {
            "id": f"osm-{osm_type}{osm_id}",
            "name": name,
            "kind": kind,
            "address": street,
            "city": city,
            "province": self.province,
            "postal": postal,
        }
        if tags.get("emergency") == "yes" and kind == "hospital":
            props["emergency"] = True
        for key in ("phone", "opening_hours"):
            if tags.get(key):
                props[key] = tags.get(key)
        self.features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]},
                "properties": props,
            }
        )

    def node(self, n):
        if n.tags and n.location.valid():
            self._add("n", n.id, n.tags, n.location.lon, n.location.lat)

    def way(self, w):
        if not w.tags or not classify(w.tags):
            return
        lons, lats = [], []
        for node in w.nodes:
            if node.location.valid():
                lons.append(node.location.lon)
                lats.append(node.location.lat)
        if lons:
            self._add("w", w.id, w.tags, sum(lons) / len(lons), sum(lats) / len(lats))


def extract_date(pbf: Path) -> str:
    """The extract's own date (Geofabrik writes it in the file header), else the file's date."""
    try:
        reader = osmium.io.Reader(str(pbf), osmium.osm.osm_entity_bits.NOTHING)
        stamp = reader.header().get("osmosis_replication_timestamp", "")
        reader.close()
        if stamp:
            return stamp[:10]
    except Exception:
        pass
    return date.fromtimestamp(pbf.stat().st_mtime).isoformat()


def build(pbf: Path, province: str, data_date: str) -> dict:
    handler = PlacesHandler(province)
    handler.apply_file(str(pbf), locations=True)
    en, fr = PROVINCES[province]
    return {
        "type": "FeatureCollection",
        "boreal": {
            "id": f"places-ca-{province.lower()}-osm",
            "title": {"en": f"Useful places: {en}", "fr": f"Lieux utiles : {fr}"},
            "source": "OpenStreetMap",
            "licence": "ODbL-1.0",
            "attribution": {
                "en": "© OpenStreetMap contributors (ODbL)",
                "fr": "© les contributeurs d'OpenStreetMap (ODbL)",
            },
            "data_date": data_date,
            "built": date.today().isoformat(),
            "origin": "CA",
        },
        "features": handler.features,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--pbf", required=True, type=Path, help="OpenStreetMap extract (.osm.pbf or .osm)")
    parser.add_argument("--province", required=True, choices=sorted(PROVINCES), help="two-letter code")
    parser.add_argument("--data-date", help="date of the extract, e.g. 2026-12-20 (default: read from the file)")
    parser.add_argument("--out", type=Path, default=Path("out"))
    args = parser.parse_args(argv)

    places = build(args.pbf, args.province, args.data_date or extract_date(args.pbf))
    args.out.mkdir(parents=True, exist_ok=True)
    target = args.out / f"places-ca-{args.province.lower()}-osm.geojson"
    target.write_text(json.dumps(places, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    counts: dict[str, int] = {}
    for f in places["features"]:
        counts[f["properties"]["kind"]] = counts.get(f["properties"]["kind"], 0) + 1
    print(f"wrote {target}: {len(places['features'])} places {dict(sorted(counts.items()))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
