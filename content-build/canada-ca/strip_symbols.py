#!/usr/bin/env python3
"""Copy a ZIM, blanking the Government of Canada's official symbols.

canada.ca's terms let anyone reproduce its pages for non-commercial use, but
not the Canada wordmark, the Arms of Canada or the flag symbol, which need
written permission even for non-commercial use. Every canada.ca page carries
the wordmark and the flag signature in its header and footer, so a zimit crawl
picks them up. This tool writes a new ZIM where those image files are replaced
by a blank image of the same type. Pages keep their layout; the symbols are gone.

Run:  python3 strip_symbols.py in.zim out.zim
      python3 strip_symbols.py in.zim out.zim --list   (only list what would be blanked)
Needs python-libzim:  python3 -m pip install libzim
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

try:
    from libzim.reader import Archive
    from libzim.writer import Creator, Hint, Item, StringProvider
except ImportError as exc:  # pragma: no cover
    raise SystemExit("python-libzim is missing. Install it with:  python3 -m pip install libzim") from exc

# File names used by canada.ca's design system (WET/GCWeb) for the symbols:
# sig-*  = the Government of Canada signature (flag symbol and name)
# wmms-* = the Canada wordmark
# plus anything named for the Arms or the flag.
DEFAULT_PATTERN = r"(^|/)(sig-[^/]*|wmms[^/]*|[^/]*(arms|armoiries|flag|drapeau|wordmark|mot-symbole)[^/]*)\.(svg|png|gif|jpe?g|webp)$"

BLANK_SVG = b'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'
# 1x1 transparent PNG
BLANK_PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d4948445200000001000000010806000000"
    "1f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a6e90000000049454e44ae426082"
)


class _Copy(Item):
    def __init__(self, path, title, mime, content: bytes, front: bool):
        super().__init__()
        self._p, self._t, self._m, self._c, self._f = path, title, mime, content, front

    def get_path(self):
        return self._p

    def get_title(self):
        return self._t

    def get_mimetype(self):
        return self._m

    def get_contentprovider(self):
        return StringProvider(self._c)

    def get_hints(self):
        return {Hint.FRONT_ARTICLE: self._f, Hint.COMPRESS: not self._m.startswith("image/")}


def blank_for(mime: str) -> bytes:
    return BLANK_SVG if "svg" in mime else BLANK_PNG


def _entries(archive: Archive):
    for i in range(archive.entry_count):  # user entries only (content namespace)
        yield (archive.get_entry_by_id(i) if hasattr(archive, "get_entry_by_id") else archive._get_entry_by_id(i))


def strip(in_zim: Path, out_zim: Path, pattern: str = DEFAULT_PATTERN, list_only: bool = False) -> list[str]:
    archive = Archive(str(in_zim))
    rx = re.compile(pattern, re.IGNORECASE)
    blanked: list[str] = []

    if list_only:
        for entry in _entries(archive):
            if not entry.is_redirect and rx.search(entry.path):
                blanked.append(entry.path)
        return blanked

    if out_zim.exists():
        out_zim.unlink()
    lang = archive.get_metadata("Language").decode("utf-8") if "Language" in archive.metadata_keys else "eng"
    with Creator(str(out_zim)).config_indexing(True, lang.split(",")[0]) as creator:
        try:
            creator.set_mainpath(archive.main_entry.get_item().path)
        except RuntimeError:
            pass
        for key in archive.metadata_keys:
            if key.startswith("Illustration_") or key == "Counter":
                continue
            creator.add_metadata(key, archive.get_metadata(key))
        for size in archive.get_illustration_sizes():
            png = bytes(archive.get_illustration_item(size).content)
            try:
                creator.add_illustration(png, size)
            except TypeError:
                creator.add_illustration(size, png)

        redirects = []
        for entry in _entries(archive):
            if entry.is_redirect:
                redirects.append((entry.path, entry.title, entry.get_redirect_entry().path))
                continue
            item = entry.get_item()
            mime = item.mimetype
            content = bytes(item.content)
            if rx.search(entry.path) and mime.startswith("image/"):
                content = blank_for(mime)
                blanked.append(entry.path)
            creator.add_item(_Copy(entry.path, entry.title, mime, content, front=mime == "text/html"))
        for path, title, target in redirects:
            add = getattr(creator, "add_redirection", None) or creator.add_redirect
            add(path, title, target, {Hint.FRONT_ARTICLE: False})
    return blanked


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("in_zim", type=Path)
    parser.add_argument("out_zim", type=Path, nargs="?")
    parser.add_argument("--pattern", default=DEFAULT_PATTERN, help="regular expression for symbol file paths")
    parser.add_argument("--list", action="store_true", help="only list the files that would be blanked")
    args = parser.parse_args(argv)
    if not args.list and not args.out_zim:
        parser.error("give an output file, or --list")
    blanked = strip(args.in_zim, args.out_zim or Path("unused.zim"), args.pattern, args.list)
    for path in blanked:
        print(("would blank: " if args.list else "blanked: ") + path)
    print(f"{len(blanked)} symbol file(s) {'found' if args.list else 'blanked'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
