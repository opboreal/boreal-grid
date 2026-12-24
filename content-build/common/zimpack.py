"""Pack a folder of static files into a ZIM file (Op BOREAL content builds).

Needs python-libzim:  python3 -m pip install libzim

Every file under the folder becomes an entry at its relative path. HTML files
are indexed for Kiwix's full-text search; the rest are stored as-is.
"""

from __future__ import annotations

import mimetypes
import struct
import zlib
from pathlib import Path

try:
    from libzim.writer import Creator, FileProvider, Hint, Item, StringProvider
except ImportError as exc:  # pragma: no cover - message for people running the build
    raise SystemExit(
        "python-libzim is missing. Install it with:  python3 -m pip install libzim"
    ) from exc

MIME_OVERRIDES = {
    ".js": "application/javascript",
    ".json": "application/json",
    ".geojson": "application/geo+json",
    ".svg": "image/svg+xml",
    ".css": "text/css",
    ".html": "text/html",
}


class _FileItem(Item):
    def __init__(self, path: str, title: str, mime: str, file_path: Path, front: bool):
        super().__init__()
        self._path, self._title, self._mime = path, title, mime
        self._file = file_path
        self._front = front

    def get_path(self) -> str:
        return self._path

    def get_title(self) -> str:
        return self._title

    def get_mimetype(self) -> str:
        return self._mime

    def get_contentprovider(self):
        return FileProvider(str(self._file))

    def get_hints(self):
        return {Hint.FRONT_ARTICLE: self._front}


def _html_title(file_path: Path, fallback: str) -> str:
    text = file_path.read_text(encoding="utf-8", errors="replace")
    start = text.find("<title>")
    end = text.find("</title>", start + 7)
    if start != -1 and end != -1:
        return text[start + 7 : end].strip()
    return fallback


def png_square(rgb: tuple[int, int, int], size: int = 48, cross: tuple[int, int, int] | None = None) -> bytes:
    """A plain square PNG (optionally with a centred cross) for the ZIM illustration."""
    rows = []
    bar = size // 6
    lo, hi = size // 2 - bar, size // 2 + bar
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            if cross and ((lo <= x < hi and size // 6 <= y < size - size // 6) or (lo <= y < hi and size // 6 <= x < size - size // 6)):
                row += bytes(cross)
            else:
                row += bytes(rgb)
        rows.append(bytes(row))
    raw = zlib.compress(b"".join(rows), 9)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", raw) + chunk(b"IEND", b"")


def pack_folder(
    folder: Path,
    out_file: Path,
    *,
    main_path: str,
    metadata: dict[str, str],
    illustration_png: bytes,
    language: str = "eng,fra",
) -> Path:
    """Write every file under `folder` into `out_file` (a .zim)."""
    folder = folder.resolve()
    out_file.parent.mkdir(parents=True, exist_ok=True)
    if out_file.exists():
        out_file.unlink()

    with Creator(str(out_file)).config_indexing(True, language.split(",")[0]) as creator:
        creator.set_mainpath(main_path)
        for key, value in metadata.items():
            creator.add_metadata(key, value)
        creator.add_metadata("Language", language)
        try:  # python-libzim 4: (content, width); 3.x: (size, content)
            creator.add_illustration(illustration_png, 48)
        except TypeError:
            creator.add_illustration(48, illustration_png)

        for file_path in sorted(p for p in folder.rglob("*") if p.is_file()):
            rel = file_path.relative_to(folder).as_posix()
            suffix = file_path.suffix.lower()
            mime = MIME_OVERRIDES.get(suffix) or mimetypes.guess_type(rel)[0] or "application/octet-stream"
            is_html = mime == "text/html"
            title = _html_title(file_path, rel) if is_html else rel
            creator.add_item(_FileItem(rel, title, mime, file_path, front=is_html))

    return out_file


def read_entry(zim_file: Path, path: str) -> bytes:
    """Read one entry back (used by the tests)."""
    from libzim.reader import Archive

    archive = Archive(str(zim_file))
    return bytes(archive.get_entry_by_path(path).get_item().content)


__all__ = ["pack_folder", "png_square", "read_entry", "StringProvider"]
