"""Run: python3 -m unittest test_strip (from this folder)."""
import sys, tempfile, unittest
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parent.parent / "common"))
import strip_symbols  # noqa: E402
from zimpack import pack_folder, png_square  # noqa: E402
from libzim.reader import Archive  # noqa: E402

class StripTest(unittest.TestCase):
    def test_blanks_symbols_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            site = tmp / "site"
            assets = site / "www.canada.ca" / "etc" / "designs" / "canada" / "wet-boew" / "assets"
            assets.mkdir(parents=True)
            (assets / "sig-blk-en.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h9"/></svg>')
            (assets / "wmms-blk.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1h9"/></svg>')
            (assets / "logo-other.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"><circle r="3"/></svg>')
            page = site / "www.canada.ca" / "en" / "get-prepared.html"
            page.parent.mkdir(parents=True)
            page.write_text("<html><head><title>Get prepared</title></head><body><img src='../etc/designs/canada/wet-boew/assets/sig-blk-en.svg'>Make a plan</body></html>")
            src = pack_folder(site, tmp / "in.zim", main_path="www.canada.ca/en/get-prepared.html",
                              metadata={"Name": "t", "Title": "t", "Description": "t", "Creator": "t",
                                        "Publisher": "t", "Date": "2026-12-23"},
                              illustration_png=png_square((0, 0, 0)), language="eng")
            listed = strip_symbols.strip(src, tmp / "x.zim", list_only=True)
            self.assertEqual(sorted(Path(p).name for p in listed), ["sig-blk-en.svg", "wmms-blk.svg"])
            out = tmp / "out.zim"
            blanked = strip_symbols.strip(src, out)
            self.assertEqual(len(blanked), 2)
            a = Archive(str(out))
            base = "www.canada.ca/etc/designs/canada/wet-boew/assets/"
            self.assertEqual(bytes(a.get_entry_by_path(base + "sig-blk-en.svg").get_item().content), strip_symbols.BLANK_SVG)
            self.assertIn(b"circle", bytes(a.get_entry_by_path(base + "logo-other.svg").get_item().content))
            self.assertIn(b"Make a plan", bytes(a.get_entry_by_path("www.canada.ca/en/get-prepared.html").get_item().content))
            self.assertEqual(a.main_entry.get_item().path, "www.canada.ca/en/get-prepared.html")
            self.assertEqual(a.get_metadata("Language"), b"eng")

if __name__ == "__main__":
    unittest.main()
