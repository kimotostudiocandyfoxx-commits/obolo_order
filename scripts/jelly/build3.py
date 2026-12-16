"""
Mercury jelly v3: the ten painted master jellies (design/style-ac/jelly3/art/jelly3/<name>.alpha.png, transparent
background, from design/style-ac-jelly3-queue.json) are trimmed, measured (the bell box, the seat on top) and written
with a brighter copy for the breathing light; the sample riders (design/style-ac/jelly3/art/jelly3/r-<char>-<pose>.png,
background already removed, from design/style-ac-jelly3r-queue.json) are trimmed, the biggest blob kept, measured
(where the hips rest, the body width there) and given a draw scale per pose.
Writes apps/web/public/mercury-jelly (<name>.webp, <name>-lit.webp, r-<char>-<pose>.webp, defs.json).

  python3 scripts/jelly/build3.py
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

import build as B  # noqa: E402  (same folder)

ROOT = B.ROOT
SRC = ROOT / 'design/style-ac/jelly3/art/jelly3'
OUT = ROOT / 'apps/web/public/mercury-jelly'
# a pose's draw size against the standard sitter (lying or curled poses are drawn a little smaller so the head stays the same size)
SCALE = {'wave': 1.0, 'cheer': 1.0, 'peace': 1.0, 'cross': 0.9, 'hug': 0.86, 'chin': 0.95, 'lie': 0.8}
# where the hips rest, as a share of the picture (x, y) and the body width there as a share of the picture's width;
# measured by eye on each pose's pictures (the widest-row rule only suits sitting poses)
SEAT = {'wave': (0.5, 0.70, 0.62), 'cheer': (0.5, 0.74, 0.5), 'peace': (0.5, 0.70, 0.62), 'cross': (0.5, 0.84, 0.7),
        'hug': (0.5, 0.86, 0.6), 'chin': (0.5, 0.72, 0.62), 'lie': (0.42, 0.80, 0.55)}


def design(p: Path):
    name = p.name.replace('.alpha.png', '')
    im = Image.open(p).convert('RGBA')
    bbox = im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    m = 12
    im = im.crop((max(0, bbox[0] - m), max(0, bbox[1] - m), min(im.width, bbox[2] + m), min(im.height, bbox[3] + m)))
    im = im.resize((B.W, round(im.height * B.W / im.width)), Image.LANCZOS)
    al = np.asarray(im.getchannel('A')).copy()
    al[al < 18] = 0
    im.putalpha(Image.fromarray(al))
    bell, rim, _ = B.cut(im, name)
    im.save(OUT / f'{name}.webp', 'WEBP', quality=84, method=6)
    B.lit(im).save(OUT / f'{name}-lit.webp', 'WEBP', quality=80, method=6)
    a = np.asarray(im.getchannel('A')) > 40
    top = int(np.where(a.any(axis=1))[0][0])
    cols = np.where(a[top + 6])[0]
    seat = {'x': float((cols.min() + cols.max()) / 2), 'y': float(top + bell[3] * 0.12)}
    return {'id': name, 'src': f'{name}.webp', 'lit': f'{name}-lit.webp', 'w': im.width, 'h': im.height, 'bell': bell, 'seat': seat}


def rider(p: Path):
    im = Image.open(p).convert('RGBA')
    al = np.asarray(im.getchannel('A')).copy()
    lab, n = ndimage.label(al > 40)
    if n > 1:
        sizes = ndimage.sum(al > 40, lab, range(1, n + 1))
        al = np.where(lab == 1 + int(np.argmax(sizes)), al, 0)
    al[al < 30] = 0
    im.putalpha(Image.fromarray(al.astype(np.uint8)))
    im = im.crop(im.getchannel('A').getbbox())
    H = 420
    im = im.resize((round(im.width * H / im.height), H), Image.LANCZOS)
    pose = p.stem.split('-')[-1]
    sx, sy, bw = SEAT[pose]
    return im, {'w': im.width, 'h': im.height, 'seatX': im.width * sx, 'seatY': im.height * sy, 'bodyW': im.width * bw, 'pose': pose, 'char': p.stem.split('-')[1], 'scale': SCALE[pose]}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    import sys
    # `build3.py riders`: only the riders again (the designs' cut is slow); the designs stay as in defs.json
    keep = (OUT / 'defs.json').exists() and sys.argv[1:] == ['riders']
    designs = json.loads((OUT / 'defs.json').read_text())['designs'] if keep else [design(p) for p in sorted(SRC.glob('*.alpha.png'))]
    riders = []
    for p in sorted(SRC.glob('r-*.png')):
        if p.name.endswith('.alpha.png'):
            continue
        im, meta = rider(p)
        im.save(OUT / f'{p.stem}.webp', 'WEBP', quality=88, method=6)
        riders.append({'id': p.stem, 'src': f'{p.stem}.webp', **meta})
    (OUT / 'defs.json').write_text(json.dumps({'designs': designs, 'riders': riders}, ensure_ascii=False))
    print(len(designs), 'designs', len(riders), 'riders')


if __name__ == '__main__':
    main()
