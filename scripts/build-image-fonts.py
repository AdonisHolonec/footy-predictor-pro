"""Builds the fonts drawn into preview images from the web fonts in public/fonts.

The image renderer reads neither woff2 nor variable fonts, so each style becomes its own
static TTF with its own family name. Needs: pip install fonttools brotli
Run from the repository root: python3 scripts/build-image-fonts.py
"""
import os
import tempfile

from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

OUT = "server-utils/publicPages/fonts"
STYLES = {"Text": (24, 600, 100), "Bold": (96, 800, 100), "Condensed": (96, 800, 75)}

# The data provider writes "Oţelul" with the old cedilla letters; the font has only the
# correct comma ones. Point the old codes at them, in the web font too.
web = "public/fonts/bricolage-grotesque-latin-ext.woff2"
font = TTFont(web)
aliases = {0x0162: 0x021A, 0x0163: 0x021B}
if any(old not in font.getBestCmap() for old in aliases):
    for table in font["cmap"].tables:
        if table.isUnicode() and hasattr(table, "cmap"):
            table.cmap.update({old: table.cmap[new] for old, new in aliases.items() if new in table.cmap})
    font.save(web)

for style, (opsz, wght, wdth) in STYLES.items():
    parts = []
    for subset in ("latin", "latin-ext"):
        font = TTFont(f"public/fonts/bricolage-grotesque-{subset}.woff2")
        font = instantiateVariableFont(font, {"opsz": opsz, "wght": wght, "wdth": wdth})
        font.flavor = None
        for table in ("GSUB", "GDEF", "STAT"):  # not needed for plain text, and they do not merge
            if table in font:
                del font[table]
        part = os.path.join(tempfile.mkdtemp(), f"{subset}.ttf")
        font.save(part)
        parts.append(part)
    font = Merger().merge(parts)
    family = f"Footy {style}"
    font["name"].names = [n for n in font["name"].names if n.nameID in (0, 13, 14)]
    for name_id, value in {1: family, 2: "Regular", 4: family, 6: family.replace(" ", "")}.items():
        font["name"].setName(value, name_id, 3, 1, 0x409)
    font["OS/2"].usWeightClass, font["OS/2"].usWidthClass = 400, 5
    font["OS/2"].fsSelection, font["head"].macStyle = 0x40, 0
    font.save(f"{OUT}/Footy-{style}.ttf")
