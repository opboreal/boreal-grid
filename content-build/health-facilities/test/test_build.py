"""Tests for the health facilities build. Run: python3 -m unittest test_build (from this folder)."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parent.parent / "common"))

import build  # noqa: E402


class BuildTest(unittest.TestCase):
    def test_normalise(self):
        facilities, warnings = build.normalise(build.read_rows(HERE / "fixture-odhf.csv"))
        self.assertEqual(len(facilities), 5)  # duplicate and unknown type dropped
        self.assertTrue(any("unknown facility type" in w for w in warnings))
        hosp = next(f for f in facilities if f["name"] == "Example General Hospital")
        self.assertEqual(hosp["kind"], "hospital")
        self.assertEqual(hosp["province"], "ON")
        self.assertEqual(hosp["city"], "Example Falls")
        self.assertEqual(hosp["address"], "100 Main Street")
        res = next(f for f in facilities if f["name"] == "Exemple Résidence")
        self.assertEqual(res["address"], "5 chemin du Lac, Saint-Exemple")
        self.assertEqual(res["kind"], "care-home")
        noloc = next(f for f in facilities if "No Location" in f["name"])
        self.assertIsNone(noloc["lat"])

    def test_full_build_with_zim(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            code = build.main(["--csv", str(HERE / "fixture-odhf.csv"), "--out", str(out),
                               "--data-date", "2020-06", "--zim", "--version", "2026-12"])
            self.assertEqual(code, 0)
            places = json.loads((out / "places-ca-health.geojson").read_text(encoding="utf-8"))
            self.assertEqual(len(places["features"]), 4)
            self.assertEqual(places["boreal"]["origin"], "CA")
            self.assertTrue((out / "site" / "p" / "QC.html").exists())
            self.assertFalse((out / "site" / "p" / "NU.html").exists())
            zim = out / "boreal_ca_health-facilities_2026-12.zim"
            from libzim.reader import Archive
            archive = Archive(str(zim))
            self.assertEqual(archive.main_entry.get_item().path, "index.html")
            data = bytes(archive.get_entry_by_path("data.js").get_item().content).decode("utf-8")
            self.assertIn("Centre hospitalier d'Exemple", data)
            page = bytes(archive.get_entry_by_path("p/ON.html").get_item().content).decode("utf-8")
            self.assertIn("Example Lake Nursing Station", page)
            self.assertIn("Licence du gouvernement ouvert", page)
            self.assertTrue(archive.has_fulltext_index)

    def test_search_js(self):
        script = HERE / "test_search.js"
        result = subprocess.run(["node", str(script)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
