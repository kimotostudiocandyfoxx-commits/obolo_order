#!/usr/bin/env python3
"""
Client 2026-12-05 (水星の島, way (b)): the island bases (design/cast/island/island-<ship>.jpg, Seedream Pro, painted once)
brought into the app as apps/web/public/planets/mercury-ship/island/island-<ship>.webp (720×1280), plus a contact sheet
for checking them by eye:

  python3 -I scripts/planet-home/island-export.py [sheet.png]
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'design/cast/island'
OUT = ROOT / 'apps/web/public/planets/mercury-ship/island'


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    files = sorted(SRC.glob('island-*.jpg'))
    for f in files:
        im = Image.open(f).convert('RGB')
        # every island is 9:16; anything off is centre-cropped to it
        w, h = im.size
        tw = min(w, round(h * 9 / 16))
        th = round(tw * 16 / 9)
        im = im.crop(((w - tw) // 2, (h - th) // 2, (w - tw) // 2 + tw, (h - th) // 2 + th)).resize((720, 1280), Image.LANCZOS)
        im.save(OUT / f'{f.stem}.webp', 'WEBP', quality=86, method=6)
    if len(sys.argv) > 1:
        cols, W, H = 7, 240, 427
        rows = (len(files) + cols - 1) // cols
        sheet = Image.new('RGB', (cols * W, rows * (H + 22)), (10, 10, 20))
        d = ImageDraw.Draw(sheet)
        for i, f in enumerate(files):
            im = Image.open(OUT / f'{f.stem}.webp').convert('RGB').resize((W, H))
            x, y = (i % cols) * W, (i // cols) * (H + 22)
            sheet.paste(im, (x, y + 22))
            d.text((x + 4, y + 4), f.stem, fill=(255, 255, 255))
        sheet.save(sys.argv[1])
    print(len(files))


if __name__ == '__main__':
    main()
