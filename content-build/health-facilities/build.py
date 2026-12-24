#!/usr/bin/env python3
"""Build Op BOREAL's Canadian health facilities pack.

Input: Statistics Canada's Open Database of Healthcare Facilities (ODHF), the
English CSV from https://www.statcan.gc.ca/en/lode/databases/odhf
(Open Government Licence - Canada).

Output, in --out (default ./out):
  site/                      the static bilingual search pages
  boreal_ca_health-facilities_<date>.zim   the same pages as a Kiwix pack (with --zim)
  places-ca-health.geojson   map pins for the dashboard's Places layer

Run:  python3 build.py --csv ODHF_v1.1.csv --data-date 2020-06 --zim
See README.md in this folder.
"""

from __future__ import annotations

import argparse
import csv
import html
import json
import shutil
import sys
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "common"))

# Province or territory by Statistics Canada's PRuid.
PROVINCES = {
    "10": ("NL", "Newfoundland and Labrador", "Terre-Neuve-et-Labrador"),
    "11": ("PE", "Prince Edward Island", "Île-du-Prince-Édouard"),
    "12": ("NS", "Nova Scotia", "Nouvelle-Écosse"),
    "13": ("NB", "New Brunswick", "Nouveau-Brunswick"),
    "24": ("QC", "Quebec", "Québec"),
    "35": ("ON", "Ontario", "Ontario"),
    "46": ("MB", "Manitoba", "Manitoba"),
    "47": ("SK", "Saskatchewan", "Saskatchewan"),
    "48": ("AB", "Alberta", "Alberta"),
    "59": ("BC", "British Columbia", "Colombie-Britannique"),
    "60": ("YT", "Yukon", "Yukon"),
    "61": ("NT", "Northwest Territories", "Territoires du Nord-Ouest"),
    "62": ("NU", "Nunavut", "Nunavut"),
}
BY_CODE = {code: (code, en, fr) for code, en, fr in PROVINCES.values()}

# ODHF facility types and the Places kinds they map to.
KINDS = {
    "hospitals": "hospital",
    "ambulatory health care services": "clinic",
    "nursing and residential care facilities": "care-home",
}

ATTRIBUTION = (
    "Contains information licensed under the Open Government Licence – Canada. "
    "Source: Statistics Canada, The Open Database of Healthcare Facilities."
)
ATTRIBUTION_FR = (
    "Contient des informations visées par la Licence du gouvernement ouvert – Canada. "
    "Source : Statistique Canada, La Base de données ouverte sur les établissements de santé."
)


def read_rows(csv_path: Path) -> list[dict[str, str]]:
    raw = csv_path.read_bytes()
    for encoding in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            text = raw.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    reader = csv.DictReader(text.splitlines())
    rows = []
    for row in reader:
        rows.append({(k or "").strip().lower(): (v or "").strip() for k, v in row.items()})
    return rows


def _num(value: str) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number


def normalise(rows: list[dict[str, str]]) -> tuple[list[dict], list[str]]:
    """Turn ODHF rows into facility records. Returns (facilities, warnings)."""
    facilities, warnings = [], []
    seen = set()
    for row in rows:
        name = row.get("facility_name", "")
        if not name:
            continue
        kind = KINDS.get(row.get("odhf_facility_type", "").lower())
        if not kind:
            warnings.append(f"unknown facility type {row.get('odhf_facility_type')!r} for {name!r}; skipped")
            continue

        prov = PROVINCES.get(row.get("pruid", "")) or BY_CODE.get(row.get("province", "").upper())
        prov_code = prov[0] if prov else row.get("province", "").upper()

        street = " ".join(p for p in (row.get("street_no", ""), row.get("street_name", "")) if p)
        unit = row.get("unit", "")
        if unit and street:
            street = f"{unit}-{street}"
        city = row.get("city", "").title() if row.get("city", "").isupper() else row.get("city", "")
        if not street and row.get("source_format_str_address"):
            street = row["source_format_str_address"]

        lat, lon = _num(row.get("latitude", "")), _num(row.get("longitude", ""))
        if lat is None or lon is None or not (41 <= lat <= 84 and -142 <= lon <= -52):
            lat = lon = None

        key = (name.lower(), street.lower(), city.lower())
        if key in seen:
            continue
        seen.add(key)

        facilities.append(
            {
                "id": f"odhf-{row.get('index', len(facilities))}",
                "name": name,
                "kind": kind,
                "address": street,
                "city": city,
                "province": prov_code,
                "postal": row.get("postal_code", "").upper(),
                "lat": round(lat, 6) if lat is not None else None,
                "lon": round(lon, 6) if lon is not None else None,
            }
        )
    facilities.sort(key=lambda f: (f["province"], f["city"].lower(), f["name"].lower()))
    return facilities, warnings


def geojson(facilities: list[dict], data_date: str) -> dict:
    features = []
    for f in facilities:
        if f["lat"] is None:
            continue
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [f["lon"], f["lat"]]},
                "properties": {
                    "id": f["id"],
                    "name": f["name"],
                    "kind": f["kind"],
                    "address": f["address"],
                    "city": f["city"],
                    "province": f["province"],
                    "postal": f["postal"],
                },
            }
        )
    return {
        "type": "FeatureCollection",
        "boreal": {
            "id": "places-ca-health",
            "title": {"en": "Hospitals and health facilities", "fr": "Hôpitaux et établissements de santé"},
            "source": "Statistics Canada, The Open Database of Healthcare Facilities (ODHF)",
            "licence": "OGL-Canada-2.0",
            "attribution": {"en": ATTRIBUTION, "fr": ATTRIBUTION_FR},
            "data_date": data_date,
            "built": date.today().isoformat(),
            "origin": "CA",
        },
        "features": features,
    }


# ---------------------------------------------------------------- site pages

PROV_PAGE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title_en} / {title_fr}</title>
<link rel="stylesheet" href="../style.css"></head>
<body><main>
<p><a href="../index.html">&larr; Search / Recherche</a></p>
<h1>{title_en}<br><span lang="fr">{title_fr}</span></h1>
<p class="note">Data date / Données : {data_date}. Call 911 in an emergency. Confirm services by phone when you can. /
<span lang="fr">En cas d'urgence, composez le 911. Confirmez les services par téléphone si possible.</span></p>
{sections}
<footer><p>{attr_en}</p><p lang="fr">{attr_fr}</p></footer>
</main></body></html>
"""

KIND_LABELS = {
    "hospital": ("Hospitals", "Hôpitaux"),
    "clinic": ("Clinics and outpatient care", "Cliniques et soins ambulatoires"),
    "care-home": ("Long-term care and residential care", "Soins de longue durée et résidences"),
}


def write_site(facilities: list[dict], out_site: Path, data_date: str) -> None:
    if out_site.exists():
        shutil.rmtree(out_site)
    shutil.copytree(HERE / "site", out_site)

    compact = [
        [f["id"], f["name"], f["kind"], f["address"], f["city"], f["province"], f["postal"], f["lat"], f["lon"]]
        for f in facilities
    ]
    meta = {"data_date": data_date, "built": date.today().isoformat(), "count": len(facilities)}
    (out_site / "data.js").write_text(
        "window.BOREAL_FACILITIES = " + json.dumps(compact, ensure_ascii=False, separators=(",", ":")) + ";\n"
        "window.BOREAL_FACILITIES_META = " + json.dumps(meta) + ";\n",
        encoding="utf-8",
    )

    # One plain page per province or territory: works without JavaScript and
    # lets Kiwix's full-text search find a town or a facility name.
    prov_dir = out_site / "p"
    prov_dir.mkdir()
    for code, en, fr in sorted(PROVINCES.values()):
        items = [f for f in facilities if f["province"] == code]
        if not items:
            continue
        sections = []
        for kind, (label_en, label_fr) in KIND_LABELS.items():
            rows = [f for f in items if f["kind"] == kind]
            if not rows:
                continue
            lines = []
            for f in rows:
                addr = ", ".join(p for p in (f["address"], f["city"], f["postal"]) if p)
                lines.append(
                    f"<li><strong>{html.escape(f['name'])}</strong><br>{html.escape(addr)}</li>"
                )
            sections.append(
                f"<h2>{label_en} / <span lang=\"fr\">{label_fr}</span> ({len(rows)})</h2>\n<ul class=\"plain\">\n"
                + "\n".join(lines)
                + "\n</ul>"
            )
        (prov_dir / f"{code}.html").write_text(
            PROV_PAGE.format(
                title_en=f"Health facilities in {en}",
                title_fr=f"Établissements de santé – {fr}",
                data_date=html.escape(data_date),
                sections="\n".join(sections),
                attr_en=html.escape(ATTRIBUTION),
                attr_fr=html.escape(ATTRIBUTION_FR),
            ),
            encoding="utf-8",
        )

    provinces = [
        {"code": code, "en": en, "fr": fr}
        for code, en, fr in sorted(PROVINCES.values(), key=lambda p: p[1])
        if any(f["province"] == code for f in facilities)
    ]
    (out_site / "provinces.js").write_text(
        "window.BOREAL_PROVINCES = " + json.dumps(provinces, ensure_ascii=False) + ";\n", encoding="utf-8"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--csv", required=True, type=Path, help="ODHF CSV (English file)")
    parser.add_argument("--out", type=Path, default=Path("out"))
    parser.add_argument("--data-date", required=True, help="date of the data, e.g. 2020-06 for ODHF v1.1")
    parser.add_argument("--zim", action="store_true", help="also write the ZIM (needs python-libzim)")
    parser.add_argument("--version", default=date.today().strftime("%Y-%m"), help="pack version (default: this month)")
    args = parser.parse_args(argv)

    facilities, warnings = normalise(read_rows(args.csv))
    for w in warnings[:20]:
        print("warning:", w, file=sys.stderr)
    if not facilities:
        print("No facilities read: check the CSV and its column names.", file=sys.stderr)
        return 1

    args.out.mkdir(parents=True, exist_ok=True)
    site = args.out / "site"
    write_site(facilities, site, args.data_date)
    places = geojson(facilities, args.data_date)
    (args.out / "places-ca-health.geojson").write_text(
        json.dumps(places, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )

    counts = {k: sum(1 for f in facilities if f["kind"] == k) for k in KIND_LABELS}
    print(f"{len(facilities)} facilities ({counts}); {len(places['features'])} with a map location")

    if args.zim:
        from zimpack import pack_folder, png_square

        zim = args.out / f"boreal_ca_health-facilities_{args.version}.zim"
        pack_folder(
            site,
            zim,
            main_path="index.html",
            metadata={
                "Name": "boreal_ca_health-facilities",
                "Title": "Canadian health facilities",
                "Description": "Hospitals, clinics and care homes in Canada, searchable offline (EN/FR)",
                "LongDescription": (
                    "Op BOREAL pack built from Statistics Canada's Open Database of Healthcare Facilities. "
                    f"Data date {args.data_date}. " + ATTRIBUTION
                ),
                "Creator": "Statistics Canada",
                "Publisher": "Op BOREAL",
                "Date": date.today().isoformat(),
                "Tags": "_category:other;health;canada;boreal",
                "License": "OGL-Canada-2.0",
                "Source": "https://www.statcan.gc.ca/en/lode/databases/odhf",
            },
            illustration_png=png_square((0xC7, 0x43, 0x3C), cross=(0xFF, 0xFF, 0xFF)),
        )
        print(f"wrote {zim} ({zim.stat().st_size / 1e6:.1f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
