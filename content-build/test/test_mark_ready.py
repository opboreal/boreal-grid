"""Run: python3 -m unittest discover -s content-build/test (from the repository root)."""
import hashlib, json, shutil, sys, tempfile, unittest
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import mark_ready  # noqa: E402

REPO = HERE.parent.parent

class MarkReadyTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.catalog = self.tmp / "catalog"
        shutil.copytree(REPO / "catalog", self.catalog)
        self.publish = self.tmp / "publish"

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def run_tool(self, *args):
        return mark_ready.main([*map(str, args), "--catalog", str(self.catalog), "--publish", str(self.publish)])

    def test_zim(self):
        f = self.tmp / "boreal_ca_health-facilities_2026-12.zim"
        f.write_bytes(b"x" * 300000)
        self.assertEqual(self.run_tool(f), 0)
        digest = hashlib.sha256(f.read_bytes()).hexdigest()
        for lang in ("en", "fr"):
            cats = json.loads((self.catalog / lang / "kiwix-categories.json").read_text(encoding="utf-8"))
            res = [r for c in cats["categories"] for t in c["tiers"] for r in t["resources"] if r["id"] == "boreal_ca_health-facilities"][0]
            self.assertEqual(res["boreal"]["status"], "ready")
            self.assertEqual(res["sha256"], digest)
            self.assertEqual(res["url"], "https://content.opboreal.ca/zim/boreal_ca_health-facilities_2026-12.zim")
            self.assertEqual(res["size_mb"], 0.3)
            self.assertEqual(res["boreal"]["origin"], "CA")
        self.assertTrue((self.publish / "zim" / f.name).exists())

    def test_places_and_check(self):
        f = self.tmp / "places-ca-health.geojson"
        f.write_text(json.dumps({"type": "FeatureCollection", "boreal": {"id": "places-ca-health"},
                                 "features": [{"type": "Feature"}]}), encoding="utf-8")
        before = (self.catalog / "places.json").read_text(encoding="utf-8")
        self.assertEqual(self.run_tool(f, "--version", "2026-12", "--check"), 0)
        self.assertEqual((self.catalog / "places.json").read_text(encoding="utf-8"), before)
        self.assertFalse(self.publish.exists())
        self.assertEqual(self.run_tool(f, "--version", "2026-12"), 0)
        layer = [l for l in json.loads((self.catalog / "places.json").read_text(encoding="utf-8"))["layers"] if l["id"] == "places-ca-health"][0]
        self.assertEqual(layer["boreal"]["status"], "ready")
        self.assertTrue((self.publish / "places" / "places-ca-health_2026-12.geojson").exists())
        # a published name never changes content
        f.write_text(json.dumps({"type": "FeatureCollection", "boreal": {"id": "places-ca-health"},
                                 "features": [{"type": "Feature"}, {"type": "Feature"}]}), encoding="utf-8")
        with self.assertRaises(SystemExit):
            self.run_tool(f, "--version", "2026-12")

    def test_refusals(self):
        bad = self.tmp / "something.zim"; bad.write_bytes(b"x")
        with self.assertRaises(SystemExit):
            self.run_tool(bad)
        unknown = self.tmp / "boreal_ca_nothing_2026-12.zim"; unknown.write_bytes(b"x")
        with self.assertRaises(SystemExit):
            self.run_tool(unknown)
        empty = self.tmp / "e.geojson"
        empty.write_text(json.dumps({"type": "FeatureCollection", "boreal": {"id": "places-ca-health"}, "features": []}))
        with self.assertRaises(SystemExit):
            self.run_tool(empty)

if __name__ == "__main__":
    unittest.main()
