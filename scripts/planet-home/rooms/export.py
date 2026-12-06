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
TYPE_AREA: dict[str, list[float]] = {
    'jupiter-a': [0.6, 0.35, 0.26, 0.22],
    'jupiter-b': [0.505, 0.39, 0.29, 0.22],
    'uranus-a': [0.51, 0.49, 0.22, 0.16],
    'uranus-b': [0.61, 0.38, 0.36, 0.14],
    'pluto-a': [0.515, 0.36, 0.22, 0.08],
    'pluto-b': [0.495, 0.235, 0.52, 0.15],
    'pluto-c': [0.5, 0.26, 0.5, 0.12],
    'pluto-d': [0.55, 0.38, 0.3, 0.1],
    'pluto-e': [0.5, 0.395, 0.5, 0.13],
    'pluto-f': [0.51, 0.31, 0.44, 0.08],
    'venus-f': [0.655, 0.402, 0.13, 0.064],
}
# Saturn: the top of the record floor, by eye on the sky picture
# displays that are not dark (an open book, a pedestal, a light canvas): always the type's own area
LIGHT = {'venus-f', 'jupiter-a', 'jupiter-b', 'uranus-a', 'uranus-b', 'pluto-a', 'pluto-b', 'pluto-c', 'pluto-d', 'pluto-e', 'pluto-f'}
FLOOR: dict[str, float] = {'saturn-a': 0.5, 'saturn-b': 0.52, 'saturn-c': 0.52, 'saturn-d': 0.52, 'saturn-e': 0.55, 'saturn-f': 0.52}
# measured wrongly (filled in after looking at the sheets): "<planet>-<type>-<colour>": [cx, cy, w, h]
FIX: dict[str, list[float]] = {}


def dark_area(path: Path) -> list[float] | None:
    """the blank display: the biggest flat, dark, near-rectangular patch in the upper 80% → [cx, cy, w, h] (a flat patch
    darker than 85, its local spread under 7; the patch must fill most of its box and be at least 0.6% of the picture)"""
    from scipy import ndimage
    im = Image.open(path).convert('L').resize((288, 512))
    g = np.asarray(im).astype(np.float32)
    h, w = g.shape
    mean = ndimage.uniform_filter(g, 5)
    spread = np.sqrt(np.maximum(ndimage.uniform_filter(g * g, 5) - mean * mean, 0))
    mask = (g < 85) & (spread < 7)
    mask[int(h * 0.8):] = False
    mask = ndimage.binary_opening(mask, iterations=1)
    lab, n = ndimage.label(mask)
    best, score = None, 0.0
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if sl is None:
            continue
        ys, xs = sl
        bw, bh = xs.stop - xs.start, ys.stop - ys.start
        area = (lab[sl] == i).sum()
        if area < w * h * 0.006 or bw < w * 0.08 or bh < h * 0.04:
            continue
        fill = area / (bw * bh)
        aspect = (bw / w * 9) / (bh / h * 16)
        if fill < 0.7 or not 0.45 < aspect < 2.4:
            continue
        # prefer big, filled and near the middle
        sc = area * fill * (1.2 - abs((xs.start + xs.stop) / 2 / w - 0.5))
        if sc > score:
            best, score = (xs.start, xs.stop - 1, ys.start, ys.stop - 1), sc
    if not best:
        return None
    x0, x1, y0, y1 = best
    return [round((x0 + x1 + 1) / 2 / w, 4), round((y0 + y1 + 1) / 2 / h, 4), round((x1 - x0 + 1) / w, 4), round((y1 - y0 + 1) / h, 4)]


def main():
    names = json.load(open(ROOT / 'scripts/planet-home/rooms/names.json'))
    areas, floors, have = {}, {}, set()
    for pl in PLANETS:
        (PUB / pl).mkdir(parents=True, exist_ok=True)
        for t in 'abcdef':
            base = f'{pl}-{t}'
            if pl == 'saturn':
                floors[base] = FLOOR.get(base, 0.58)
            for c in ['sky'] + [x for x in COLOURS if x != 'sky']:
                src = SRC / f'{base}-{c}.jpg'
                if not src.exists():
                    continue
                Image.open(src).convert('RGB').resize(STORED, Image.LANCZOS).save(PUB / pl / f'{t}-{c}.webp', quality=82, method=6)
                have.add(f'{base}-{c}')
                if pl == 'saturn':
                    continue
                k = f'{base}-{c}'
                a = FIX.get(k) or (TYPE_AREA[base] if base in LIGHT else dark_area(src)) or areas.get(f'{base}-sky') or TYPE_AREA.get(base)
                if a:
                    areas[k] = a
            if pl != 'saturn' and (base in TYPE_AREA or f'{base}-sky' in areas):
                areas[base] = TYPE_AREA[base] if base in LIGHT or f'{base}-sky' not in areas else areas[f'{base}-sky']
    RIG.write_text('{"areas": {\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(areas.items())) + '\n},\n"floors": ' + json.dumps(floors) + ',\n"have": ' + json.dumps(sorted(have)) + '}\n')
    NAMES_OUT.write_text(json.dumps(names, ensure_ascii=False, indent=1) + '\n')
    print(len(areas), 'areas;', sum(1 for _ in PUB.rglob('*.webp')), 'pictures')


def sheet(out: Path):
    rig = json.loads(RIG.read_text())
    names = json.load(open(ROOT / 'scripts/planet-home/rooms/names.json'))
    try:
        font = ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', 22)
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
