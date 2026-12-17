"""Cut Anek down to what Pehra uses, so a farmer's phone downloads less (design section 9).

    cd web && uv run --no-project --with fonttools --with brotli python -I scripts/subset_fonts.py

Reads the variable fonts from node_modules/@fontsource-variable (run pnpm install first) and
writes src/assets/fonts/. Each font keeps its two axes, trimmed to the ranges the stylesheets
use: weight 500 to 800 for Devanagari (400 to 800 for Latin) and width 100% to 125%. Only the
Devanagari block and basic Latin are kept; other characters fall back to the phone's own font.
Every Devanagari conjunct stays, because farmers' and villages' names can need any of them.
Anek is under the SIL Open Font License 1.1, with no reserved font name; the licence is copied
next to the fonts.
"""

from __future__ import annotations

import io
import shutil
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

WEB = Path(__file__).resolve().parents[1]
SOURCE = WEB / "node_modules" / "@fontsource-variable"
OUT = WEB / "src" / "assets" / "fonts"

DEVANAGARI = [*range(0x0900, 0x0980), 0x200C, 0x200D, 0x20B9, 0x25CC]
# fontsource's "latin" range: basic Latin, Latin-1, general punctuation and a few symbols.
LATIN = [*range(0x0000, 0x0100), 0x0131, 0x0152, 0x0153, 0x02BB, 0x02BC, 0x02C6, 0x02DA, 0x02DC,
         0x0304, 0x0308, 0x0329, *range(0x2000, 0x2070), 0x20AC, 0x2122, 0x2191, 0x2193, 0x2212,
         0x2215, 0xFEFF, 0xFFFD]

FONTS = [
    # (source file, output name, unicodes, lowest weight)
    ("anek-devanagari/files/anek-devanagari-devanagari-wdth-normal.woff2", "anek-devanagari.woff2", DEVANAGARI, 500),
    ("anek-devanagari/files/anek-devanagari-latin-wdth-normal.woff2", "anek-devanagari-latin.woff2", LATIN, 500),
    ("anek-latin/files/anek-latin-latin-wdth-normal.woff2", "anek-latin.woff2", LATIN, 400),
]


def cut(source: Path, unicodes: list[int], lightest: int) -> bytes:
    font = instancer.instantiateVariableFont(TTFont(source), {"wght": (lightest, 800), "wdth": (100, 125)})
    # Reload before subsetting: the subsetter trips over tables the instancer left half-read.
    plain = io.BytesIO()
    font.flavor = None
    font.save(plain)
    plain.seek(0)
    font = TTFont(plain)
    options = subset.Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.notdef_outline = True
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=unicodes)
    subsetter.subset(font)
    woff2 = io.BytesIO()
    font.flavor = "woff2"
    font.save(woff2)
    return woff2.getvalue()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for source, name, unicodes, lightest in FONTS:
        data = cut(SOURCE / source, unicodes, lightest)
        (OUT / name).write_bytes(data)
        print(f"{name}: {len(data) // 1024} KB (from {(SOURCE / source).stat().st_size // 1024} KB)")
    shutil.copyfile(SOURCE / "anek-devanagari" / "LICENSE", OUT / "OFL.txt")


if __name__ == "__main__":
    main()
