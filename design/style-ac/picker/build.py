#!/usr/bin/env python3
"""The planet picker's nine globes (client 2026-12-16): design/style-ac/picker/art/picker/<id>.alpha.png (painted with a
transparent background by the UI-art workflow, design/style-ac-picker-queue.json) → apps/web/public/planet-picker/<id>.webp:
cut to the painted planet (rings included), centred on a square with an even margin so every planet's GLOBE reads the
same size in the ring, 768 px, WebP with alpha. Also the sheet of the nine (design/style-ac/picker/sheet.jpg).
  python3 design/style-ac/picker/build.py            (from the repository root)
"""
import os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
SRC = os.path.join(HERE, 'art', 'picker')
OUT = os.path.join(ROOT, 'apps', 'web', 'public', 'planet-picker')
IDS = ['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto']
JA = {'moon': 'Moon', 'mercury': 'Mercury', 'venus': 'Venus', 'mars': 'Mars', 'jupiter': 'Jupiter', 'saturn': 'Saturn', 'uranus': 'Uranus', 'neptune': 'Neptune', 'pluto': 'Pluto'}
SIZE = 768
MARGIN = 0.04  # of the square, each side


def planet(pid):
    im = Image.open(os.path.join(SRC, f'{pid}.alpha.png')).convert('RGBA')
    a = im.split()[3].point(lambda v: 255 if v > 24 else 0)
    box = a.getbbox()
    if not box:
        raise SystemExit(f'{pid}: empty picture')
    cut = im.crop(box)
    side = max(cut.size)
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.paste(cut, ((side - cut.width) // 2, (side - cut.height) // 2))
    inner = round(SIZE * (1 - 2 * MARGIN))
    sq = sq.resize((inner, inner), Image.LANCZOS)
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(sq, ((SIZE - inner) // 2, (SIZE - inner) // 2))
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    made = []
    for pid in IDS:
        p = os.path.join(SRC, f'{pid}.alpha.png')
        if not os.path.exists(p):
            print('missing', pid)
            continue
        im = planet(pid)
        im.save(os.path.join(OUT, f'{pid}.webp'), 'WEBP', quality=86, method=6)
        made.append((pid, im))
        print(pid, os.path.getsize(os.path.join(OUT, f'{pid}.webp')) // 1024, 'KB')
    if made:
        t = 300
        sheet = Image.new('RGB', (t * len(made), t), (20, 15, 34))
        for k, (pid, im) in enumerate(made):
            s = im.resize((t, t), Image.LANCZOS)
            sheet.paste(s, (k * t, 0), s)
        sheet.save(os.path.join(HERE, 'sheet.jpg'), quality=88)


if __name__ == '__main__':
    sys.exit(main())
