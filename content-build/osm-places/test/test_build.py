"""Run: python3 -m unittest test_build (from this folder)."""
import json, sys, tempfile, unittest
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import build  # noqa: E402

class OsmPlacesTest(unittest.TestCase):
    def test_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(build.main(["--pbf", str(HERE / "fixture.osm"), "--province", "ON",
                                         "--data-date", "2026-12-20", "--out", tmp]), 0)
            data = json.loads((Path(tmp) / "places-ca-on-osm.geojson").read_text(encoding="utf-8"))
        kinds = sorted(f["properties"]["kind"] for f in data["features"])
        self.assertEqual(kinds, ["aed", "fire", "hospital", "pharmacy", "water"])  # cafe and unnamed clinic skipped
        hosp = next(f for f in data["features"] if f["properties"]["kind"] == "hospital")
        self.assertTrue(hosp["properties"]["emergency"])
        self.assertEqual(hosp["properties"]["address"], "100 Main Street")
        fire = next(f for f in data["features"] if f["properties"]["kind"] == "fire")
        self.assertAlmostEqual(fire["geometry"]["coordinates"][1], 48.7608, places=3)
        self.assertEqual(data["boreal"]["licence"], "ODbL-1.0")

if __name__ == "__main__":
    unittest.main()
