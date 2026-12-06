#!/usr/bin/env python3
"""
The personal rooms (client 2026-12-06; mkqueue.py) → the app.

  design/cast/rooms/<planet>-<type>-<colour>.jpg  → apps/web/public/planets/rooms/<planet>/<type>-<colour>.webp (720×1280)
  each picture's display measured                 → apps/web/lib/player/planetRoomsRig.json
      areas:  "<planet>-<type>-<colour>": [cx, cy, w, h]  (fractions of the 9:16 box) — the blank near-black screen / frame /
              case found on the picture; where it is not found (a light open book, a pedestal) the type's own, by eye (TYPE_AREA)
      floors: "saturn-<type>": the top of the record floor (fraction of the height) the kororins hop on, by eye
  the type names                                  → apps/web/lib/player/planetRoomsNames.json

  python3 scripts/planet-home/rooms/export.py [--sheet OUTDIR]   (--sheet: one sheet per planet, types × colours, the areas drawn)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / 'design/cast/rooms'
PUB = ROOT / 'apps/web/public/planets/rooms'
RIG = ROOT / 'apps/web/lib/player/planetRoomsRig.json'
NAMES_OUT = ROOT / 'apps/web/lib/player/planetRoomsNames.json'
STORED = (720, 1280)
COLOURS = ['red', 'orange', 'yellow', 'green', 'sky', 'blue', 'purple', 'pink', 'white', 'black']
PLANETS = ['saturn', 'jupiter', 'uranus', 'venus', 'neptune', 'pluto']
# by eye on the sky picture (cx, cy, w, h): the types whose display is not a dark blank (the open books, the pedestal),
# and the fallback of every type
TYPE_AREA: dict[str, list[float]] = {}
# Saturn: the top of the record floor, by eye on the sky picture
FLOOR: dict[str, float] = {}
# measured wrongly (filled in after looking at the sheets): "<planet>-<type>-<colour>": [cx, cy, w, h]
FIX: dict[str, list[float]] = {}


def dark_area(path: Path) -> list[float] | None:
    """the biggest near-black rectangle in the upper 75% → [cx, cy, w, h]"""
    im = Image.open(path).convert('L').resize((288, 512))
    g = np.asarray(im).astype(np.float32)
    h, w = g.shape
    dark = g < 42
    top = dark[: int(h * 0.75)]
    best = None
    for thr in (0.55, 0.45, 0.35):
        cols = top.mean(0)
        xs = np.where(cols > thr * max(cols.max(), 1e-6))[0]
        if len(xs) < w * 0.18:
            continue
        runs, start = [], xs[0]
        for p, q in zip(xs, xs[1:]):
            if q != p + 1:
                runs.append((start, p))
                start = q
        runs.append((start, xs[-1]))
        x0, x1 = max(runs, key=lambda r: r[1] - r[0])
        if x1 - x0 < w * 0.18:
            continue
        rows = dark[: int(h * 0.8), x0:x1 + 1].mean(1)
        ys = np.where(rows > 0.6)[0]
        if len(ys) < h * 0.06:
            continue
        runs, start = [], ys[0]
        for p, q in zip(ys, ys[1:]):
            if q > p + 2:
                runs.append((start, p))
                start = q
        runs.append((start, ys[-1]))
        y0, y1 = max(runs, key=lambda r: r[1] - r[0])
        if y1 - y0 < h * 0.06:
            continue
        best = (x0, x1, y0, y1)
        break
    if not best:
        return None
    x0, x1, y0, y1 = best
    # a little inside the edge (the frame's glow)
    return [round((x0 + x1 + 1) / 2 / w, 4), round((y0 + y1 + 1) / 2 / h, 4), round((x1 - x0 + 1) / w * 0.98, 4), round((y1 - y0 + 1) / h * 0.98, 4)]


def main():
    names = json.load(open(ROOT / 'scripts/planet-home/rooms/names.json'))
    areas, floors = {}, {}
    for pl in PLANETS:
        (PUB / pl).mkdir(parents=True, exist_ok=True)
        for t in 'abcdef':
            base = f'{pl}-{t}'
            if pl == 'saturn':
                floors[base] = FLOOR.get(base, 0.58)
            for c in COLOURS:
                src = SRC / f'{base}-{c}.jpg'
                if not src.exists():
                    continue
                Image.open(src).convert('RGB').resize(STORED, Image.LANCZOS).save(PUB / pl / f'{t}-{c}.webp', quality=82, method=6)
                if pl == 'saturn':
                    continue
                k = f'{base}-{c}'
                a = FIX.get(k) or (None if base in TYPE_AREA else dark_area(src)) or TYPE_AREA.get(base)
                if a:
                    areas[k] = a
            if pl != 'saturn' and base in TYPE_AREA:
                areas[base] = TYPE_AREA[base]
    RIG.write_text(json.dumps({'areas': areas, 'floors': floors}, indent=1) + '\n')
    NAMES_OUT.write_text(json.dumps(names, ensure_ascii=False, indent=1) + '\n')
    print(len(areas), 'areas;', sum(1 for _ in PUB.rglob('*.webp')), 'pictures')


def sheet(out: Path):
    rig = json.loads(RIG.read_text())
    names = json.load(open(ROOT / 'scripts/planet-home/rooms/names.json'))
    try:
        font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 22)
    except OSError:
        font = ImageFont.load_default()
    tw, th = 135, 240
    for pl in PLANETS:
        S = Image.new('RGB', (40 + 10 * (tw + 6), 40 + 6 * (th + 34)), (14, 14, 20))
        d = ImageDraw.Draw(S)
        d.text((10, 6), f'{pl}: 6 types × 10 colours (yellow box = where a work goes; Saturn: the floor line)', fill=(255, 220, 120), font=font)
        for i, t in enumerate('abcdef'):
            base = f'{pl}-{t}'
            y = 40 + i * (th + 34)
            d.text((10, y + th + 4), f'{t} {names.get(base, "")}', fill=(230, 230, 230), font=font)
            for j, c in enumerate(COLOURS):
                p = PUB / pl / f'{t}-{c}.webp'
                if not p.exists():
                    continue
                x = 40 + j * (tw + 6)
                S.paste(Image.open(p).convert('RGB').resize((tw, th)), (x, y))
                if pl == 'saturn':
                    fy = rig['floors'].get(base, 0.58)
                    d.line([(x, y + fy * th), (x + tw, y + fy * th)], fill=(255, 220, 0), width=2)
                else:
                    a = rig['areas'].get(f'{base}-{c}') or rig['areas'].get(base)
                    if a:
                        cx, cy, w, h = a
                        d.rectangle([x + (cx - w / 2) * tw, y + (cy - h / 2) * th, x + (cx + w / 2) * tw, y + (cy + h / 2) * th], outline=(255, 220, 0), width=2)
        S.save(out / f'rooms-final-{pl}.png')
        print(out / f'rooms-final-{pl}.png')


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--sheet':
        sheet(Path(sys.argv[2]))
    else:
        main()
