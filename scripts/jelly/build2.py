"""
Mercury jelly v2 (lab 2026-12-16): the jelly-only picture (design/style-ac/jelly2/art/jelly2/jelly-<k>.alpha.png) is cut
into bell + tentacle atlas exactly like build.py; the vehicle-free seated riders (design/style-ac/jelly2/art/jelly2/
rider-pN.png, background already removed) are trimmed and MEASURED: size (alpha box) and seat (where the hips rest).
Writes apps/web/public/lab/mercury-jelly2 (jelly.webp, jelly-lit.webp, jelly-tents.webp, rider-pN.webp, defs.json).

  python3 scripts/jelly/build2.py a        (jelly variant a or b)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import build as B  # noqa: E402

ROOT = B.ROOT
SRC = ROOT / 'design/style-ac/jelly2/art/jelly2'
OUT = ROOT / 'apps/web/public/lab/mercury-jelly2'


def strips(im, bell, n=11):
    """the skirt cut into n butted vertical strips (the generated tentacles touch and cross, so one-per-tentacle cuts
    chop them; strips that move with a soft phase difference read as the same ribbons). Mask = the picture's alpha."""
    a = np.asarray(im.getchannel('A')) > 40
    h, w = a.shape
    y0 = max(0, bell[1] + bell[3] - int(bell[3] * 0.12))
    cols = np.where(a[y0 + int(bell[3] * 0.15):].any(axis=0))[0]
    x0, x1 = int(cols.min()), int(cols.max()) + 1
    edges = np.linspace(x0, x1, n + 1).round().astype(int)
    out = []
    for i in range(n):
        xa = max(0, edges[i] - (2 if i else 0))
        xb = min(w, edges[i + 1] + (2 if i < n - 1 else 0))
        m = np.zeros_like(a)
        m[y0:, xa:xb] = a[y0:, xa:xb]
        ys, xs = np.where(m)
        if ys.size < 40:
            continue
        by1 = int(ys.max()) + 2
        out.append({'mask': m, 'box': [int(xa), int(y0), int(xb - xa), int(by1 - y0)]})
    return out


def jelly(variant):
    im = Image.open(SRC / f'jelly-{variant}.alpha.png').convert('RGBA')
    bbox = im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    m = 12
    im = im.crop((max(0, bbox[0] - m), max(0, bbox[1] - m), min(im.width, bbox[2] + m), min(im.height, bbox[3] + m)))
    im = im.resize((B.W, round(im.height * B.W / im.width)), Image.LANCZOS)
    al = np.asarray(im.getchannel('A')).copy()
    al[al < 18] = 0
    im.putalpha(Image.fromarray(al))
    bell, rim, _ = B.cut(im, 'jelly')
    tents = strips(im, bell)
    tat, tdefs = B.atlas(im, tents)
    tat.save(OUT / 'jelly-tents.webp', 'WEBP', quality=84, method=6)
    im.save(OUT / 'jelly.webp', 'WEBP', quality=84, method=6)
    B.lit(im).save(OUT / 'jelly-lit.webp', 'WEBP', quality=80, method=6)
    # the seat: the top of the bell, centred (the dip where a rider sits): the topmost alpha row's x-centre, a little down
    a = np.asarray(im.getchannel('A')) > 40
    top = int(np.where(a.any(axis=1))[0][0])
    cols = np.where(a[top + 6])[0]
    seat = {'x': float((cols.min() + cols.max()) / 2), 'y': float(top + bell[3] * 0.12)}
    return {'id': 'jelly', 'src': 'jelly.webp', 'lit': 'jelly-lit.webp', 'w': im.width, 'h': im.height, 'bell': bell, 'rim': rim,
            'tat': 'jelly-tents.webp', 'tents': tdefs, 'seat': seat, 'ja': 'クラゲ'}


def rider(p):
    im = Image.open(p).convert('RGBA')
    al = np.asarray(im.getchannel('A')).copy()
    # keep the biggest blob only (the cut can leave specks)
    from scipy import ndimage
    lab, n = ndimage.label(al > 40)
    if n > 1:
        sizes = ndimage.sum(al > 40, lab, range(1, n + 1))
        keep = 1 + int(np.argmax(sizes))
        al = np.where(lab == keep, al, 0)
    al[al < 30] = 0
    im.putalpha(Image.fromarray(al.astype(np.uint8)))
    bb = im.getchannel('A').getbbox()
    im = im.crop(bb)
    H = 420
    im = im.resize((round(im.width * H / im.height), H), Image.LANCZOS)
    a = np.asarray(im.getchannel('A')) > 40
    h, w = a.shape
    widths = a.sum(axis=1).astype(float)
    sm = np.convolve(widths, np.ones(9) / 9, mode='same')
    # the seat (hips): below the torso/arms, where the legs start to come forward — take the widest smoothed row in
    # the 50..78 % band (thighs + hands on knees), clamp to it. The feet end the picture (dangling).
    lo, hi = int(h * 0.5), int(h * 0.78)
    seat_y = lo + int(np.argmax(sm[lo:hi]))
    xs = np.where(a[seat_y])[0]
    return im, {'w': w, 'h': h, 'seatY': seat_y, 'seatX': float((xs.min() + xs.max()) / 2), 'bodyW': float(xs.max() - xs.min())}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    d = jelly(sys.argv[1] if len(sys.argv) > 1 else 'a')
    riders = []
    for p in sorted(SRC.glob('rider-p*.png')):
        if p.name.endswith('.alpha.png'):
            continue
        im, meta = rider(p)
        name = p.stem
        im.save(OUT / f'{name}.webp', 'WEBP', quality=88, method=6)
        riders.append({'id': name, 'src': f'{name}.webp', **meta})
        print(name, meta)
    (OUT / 'defs.json').write_text(json.dumps({'jelly': d, 'riders': riders}, ensure_ascii=False))
    print('jelly', d['w'], d['h'], 'bell', d['bell'], 'tents', len(d['tents']), 'seat', d['seat'])


if __name__ == '__main__':
    main()
