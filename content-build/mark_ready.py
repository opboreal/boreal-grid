#!/usr/bin/env python3
"""Mark a built Op BOREAL pack ready in the catalog, and stage it for upload.

For one built file (a .zim from health-facilities or canada-ca, or a Places
.geojson from health-facilities or osm-places) this:

  1. finds its catalog entry by id (catalog/en|fr/kiwix-categories.json, or
     catalog/places.json for Places layers),
  2. sets status "ready", version, size_mb, sha256 and the content.opboreal.ca url,
     in both language files,
  3. copies the file to content-build/out/publish/zim|places/<versioned name>,
     ready for:  rsync -av --ignore-existing content-build/out/publish/ YOU@SERVER:/srv/opboreal-packs/

Run from the repository root:
  python3 content-build/mark_ready.py content-build/health-facilities/out/boreal_ca_health-facilities_2026-12.zim
  python3 content-build/mark_ready.py content-build/health-facilities/out/places-ca-health.geojson --version 2026-12
  python3 content-build/mark_ready.py FILE --check        (show what would change, write nothing)

Then commit the catalog change and publish as content-build/README.md says.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
BASE_URL = "https://content.opboreal.ca"
ZIM_NAME = re.compile(r"^(?P<id>[a-z0-9][a-z0-9_.-]*?)_(?P<version>\d{4}-\d{2})\.zim$")


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def size_mb(path: Path) -> float:
    return max(0.1, round(path.stat().st_size / (1024 * 1024), 1))


def _load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def _save(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def identify(file: Path, version: str | None) -> tuple[str, str, str]:
    """Return (kind, id, version) where kind is 'zim' or 'places'."""
    if file.suffix == ".zim":
        m = ZIM_NAME.match(file.name)
        if not m:
            raise SystemExit(f"{file.name}: expected <id>_<yyyy-mm>.zim, as the builders write it")
        return "zim", m.group("id"), version or m.group("version")
    if file.suffix == ".geojson":
        data = _load(file)
        layer_id = (data.get("boreal") or {}).get("id")
        if not layer_id:
            raise SystemExit(f"{file.name}: no boreal.id in the file; is it a Places layer?")
        if not data.get("features"):
            raise SystemExit(f"{file.name}: has no places in it; not publishing an empty layer")
        return "places", layer_id, version or date.today().strftime("%Y-%m")
    raise SystemExit(f"{file.name}: only .zim and .geojson files can be published")


def update_zim_entries(catalog: Path, pack_id: str, fields: dict, write: bool) -> int:
    found = 0
    for lang in ("en", "fr"):
        path = catalog / lang / "kiwix-categories.json"
        data = _load(path)
        for category in data["categories"]:
            for tier in category["tiers"]:
                for resource in tier["resources"]:
                    if resource.get("id") != pack_id:
                        continue
                    found += 1
                    resource["version"] = fields["version"]
                    resource["url"] = fields["url"]
                    resource["size_mb"] = fields["size_mb"]
                    resource["sha256"] = fields["sha256"]
                    resource.setdefault("boreal", {})["status"] = "ready"
        if write:
            _save(path, data)
    return found


def update_places_entry(catalog: Path, layer_id: str, fields: dict, write: bool) -> int:
    path = catalog / "places.json"
    data = _load(path)
    found = 0
    for layer in data["layers"]:
        if layer.get("id") != layer_id:
            continue
        found += 1
        layer["version"] = fields["version"]
        layer["url"] = fields["url"]
        layer["size_mb"] = fields["size_mb"]
        layer["sha256"] = fields["sha256"]
        layer["boreal"]["status"] = "ready"
    if write:
        _save(path, data)
    return found


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("file", type=Path, help="the built .zim or .geojson")
    parser.add_argument("--version", help="yyyy-mm (default: from the .zim name, or this month for a .geojson)")
    parser.add_argument("--catalog", type=Path, default=REPO / "catalog")
    parser.add_argument("--publish", type=Path, default=HERE / "out" / "publish")
    parser.add_argument("--check", action="store_true", help="show what would change; write nothing")
    args = parser.parse_args(argv)

    if not args.file.is_file():
        raise SystemExit(f"{args.file}: no such file")
    if args.version and not re.fullmatch(r"\d{4}-\d{2}", args.version):
        raise SystemExit("--version must look like 2026-12")

    kind, pack_id, version = identify(args.file, args.version)
    name = f"{pack_id}_{version}.{'zim' if kind == 'zim' else 'geojson'}"
    fields = {
        "version": version,
        "url": f"{BASE_URL}/{kind}/{name}",
        "size_mb": size_mb(args.file),
        "sha256": sha256_of(args.file),
    }

    write = not args.check
    if kind == "zim":
        found = update_zim_entries(args.catalog, pack_id, fields, write=False)
        if found != 2:
            raise SystemExit(f"{pack_id}: expected one entry in each language file, found {found}")
        if write:
            update_zim_entries(args.catalog, pack_id, fields, write=True)
    else:
        found = update_places_entry(args.catalog, pack_id, fields, write=False)
        if found != 1:
            raise SystemExit(f"{pack_id}: not in catalog/places.json (found {found})")
        if write:
            update_places_entry(args.catalog, pack_id, fields, write=True)

    target = args.publish / kind / name
    if write:
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists() and sha256_of(target) != fields["sha256"]:
            raise SystemExit(
                f"{target} already exists with different content. A published name never changes: "
                "use a new --version."
            )
        shutil.copyfile(args.file, target)

    verb = "Would set" if args.check else "Set"
    print(f"{verb} {pack_id} ready: version {version}, {fields['size_mb']} MB, sha256 {fields['sha256'][:12]}…")
    print(f"  url    {fields['url']}")
    print(f"  upload {target}{'  (not copied: --check)' if args.check else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
