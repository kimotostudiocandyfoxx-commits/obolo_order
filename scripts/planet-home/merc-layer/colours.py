"""The 12 x 10 angled empty-booth boats for the app: each colour (klein repaint of the design's GPT picture) gets the
design's OWN alpha, so the outline and the rig line up exactly; a colour whose drawing drifted from the design (shift or
changed shapes) is reported for a redo instead of being used.
  python3 scripts/planet-home/merc-layer/colours.py   → apps/web/public/planets/mercury-ship/lay/{boat,empty}-gNN-<colour>.webp
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter

RIG = json.load(open('design/cast/merc-layer/rig.json'))
SRC = 'design/cast/merc-layer'
OUT = 'apps/web/public/planets/mercury-ship/lay'
COLS = ['black', 'blue', 'green', 'orange', 'pink', 'purple', 'red', 'sky', 'white', 'yellow']
os.makedirs(OUT, exist_ok=True)


def edges(rgb, mask):
    g = np.array(Image.fromarray(rgb).convert('L').filter(ImageFilter.GaussianBlur(1.5))).astype(float)
    gx = np.zeros_like(g); gy = np.zeros_like(g)
    gx[:, 1:-1] = g[:, 2:] - g[:, :-2]
    gy[1:-1] = g[2:] - g[:-2]
    e = np.hypot(gx, gy) * mask
    return e


def shift_of(a, b):
    """the shift (dy, dx) that best lines b up with a (phase correlation)"""
    A = np.fft.fft2(a); B = np.fft.fft2(b)
    R = A * np.conj(B); R /= np.abs(R) + 1e-9
    r = np.abs(np.fft.ifft2(R))
    dy, dx = np.unravel_index(np.argmax(r), r.shape)
    h, w = a.shape
    return (dy if dy < h / 2 else dy - h, dx if dx < w / 2 else dx - w)


def ncc(a, b):
    a = a - a.mean(); b = b - b.mean()
    return float((a * b).sum() / (np.sqrt((a * a).sum() * (b * b).sum()) + 1e-9))


report = {}
for d, r in RIG.items():
    base = r['img'][:-4]                      # design/cast/merc-layer/lay-01-red
    bc = base.split('-')[-1]
    bp = Image.open(base + '.png').convert('RGBA').resize((1024, 1024), Image.LANCZOS)
    alpha = np.array(bp)[:, :, 3]
    inside = (np.array(Image.fromarray(alpha).filter(ImageFilter.MinFilter(9))) > 200).astype(float)
    base_rgb = np.array(Image.open(base + '.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS))
    be = edges(base_rgb, inside)
    for c in COLS:
        ship = f'g{d}-{c}'
        if c == bc:
            im = bp
            report[ship] = {'base': True}
        else:
            p = f'{SRC}/lay-{d}-{c}.jpg'
            if not os.path.exists(p):
                report[ship] = {'missing': True}
                continue
            rgb = np.array(Image.open(p).convert('RGB').resize((1024, 1024), Image.LANCZOS))
            ce = edges(rgb, inside)
            dy, dx = shift_of(be, ce)
            score = ncc(be, ce)
            ok = abs(dy) <= 3 and abs(dx) <= 3 and score >= 0.45
            report[ship] = {'shift': [int(dy), int(dx)], 'edge': round(score, 3), 'ok': ok}
            if not ok:
                continue
            im = Image.fromarray(np.dstack([rgb, alpha]), 'RGBA')
        im.save(f'{OUT}/boat-{ship}.webp', quality=84, alpha_quality=90, method=6)
        im.resize((512, 512), Image.LANCZOS).save(f'{OUT}/empty-{ship}.webp', quality=84, alpha_quality=90, method=6)

bad = {k: v for k, v in report.items() if not v.get('base') and not v.get('ok')}
json.dump(report, open(f'{SRC}/colours-check.json', 'w'), indent=1)
print('made', sum(1 for v in report.values() if v.get('base') or v.get('ok')), 'of', len(report))
print('redo/missing:', json.dumps(bad))
