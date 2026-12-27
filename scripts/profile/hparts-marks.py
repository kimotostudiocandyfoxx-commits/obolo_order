#!/usr/bin/env python3
"""P1 skin marks, drawn PROCEDURALLY (free, no model: skin marks must not re-render the face).  Writes parts/mark-<id>.webp = white RGBA, alpha = strength, on the normal head canvas,
and adds catalog entries (slot 'mark', kind darken|lighten, k).  The puffy bake warps them like every other part; the compositor tints them from the skin tone (OKLab) and clips them to skin pixels (label 9).
usage: python3 scripts/profile/hparts-marks.py   (deterministic, seeded)"""
import json, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
HP = 'design/concepts/moon/human-parts'; W, H = 1024, 1536
rng = np.random.default_rng(20261228)
LENS = [(420, 397), (607, 397)]
def guard():
    yy, xx = np.mgrid[0:H, 0:W]; g = np.zeros((H, W), bool)
    for cx, cy in LENS: g |= ((xx - cx) / 84) ** 2 + ((yy - cy) / 82) ** 2 <= 1
    g[384:414, 330:700] = True; g[444:494, 462:566] = True   # lens rims / arms, omega mouth
    return g
G = guard()
def canvas(): return Image.new('L', (W, H), 0)
def finish(im, blur=0.8): a = np.asarray(im.filter(ImageFilter.GaussianBlur(blur)), float) / 255; a[G] = 0; return np.clip(a, 0, 1)
def dots(pts, rmin, rmax, amin=0.55, amax=0.95):
    im = canvas(); d = ImageDraw.Draw(im)
    for x, y in pts: r = rng.uniform(rmin, rmax); d.ellipse((x - r, y - r, x + r, y + r), fill=int(255 * rng.uniform(amin, amax)))
    return finish(im, 0.9)
def curve(d, pts, w, a=255):
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]): d.line((x0, y0, x1, y1), fill=a, width=w)
def arc(cx, cy, rx, ry, a0, a1, n=24): t = np.radians(np.linspace(a0, a1, n)); return list(zip(cx + rx * np.cos(t), cy + ry * np.sin(t)))
def blobs(centres, thr, noise_s=14, noise_k=0.5, seed=0):
    r = np.random.default_rng(seed); f = np.zeros((H, W))
    yy, xx = np.mgrid[0:H, 0:W]
    for cx, cy, rx, ry in centres: f += np.exp(-(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2))
    f0 = f.copy(); n = ndi.gaussian_filter(r.standard_normal((H, W)), noise_s); n /= n.std(); f = f + noise_k * 0.35 * n
    return np.clip((f - thr) / 0.12, 0, 1) * (f0 > 0.2)
M = {}
# freckles: cheeks under the lenses + nose bridge
pts = []
for cx, cy in ((395, 448), (628, 448)):
    while len(pts) < 24 + (len(pts) > 24) * 0:
        break
for cx, cy, rx, ry, n in ((395, 450, 60, 28, 26), (628, 450, 60, 28, 26), (511, 428, 30, 12, 9)):
    k = 0
    while k < n:
        x, y = rng.normal(cx, rx * 0.5), rng.normal(cy, ry * 0.5)
        if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1 and not any(((x - lx) / 84) ** 2 + ((y - ly) / 82) ** 2 < 1 for lx, ly in LENS): pts.append((x, y)); k += 1
TINT = {'freckles': {'L': 0.80, 'C': 1.25, 'addC': 0.02, 'dh': -6}, 'moles': {'L': 0.45, 'C': 0.8}, 'agelines': {'L': 0.80}, 'birthmark': {'L': 0.86, 'C': 1.35, 'addC': 0.015, 'dh': 8}, 'vitiligo': {'toL': 0.975, 'k': 0.62, 'C': 0.3}}
M['freckles'] = ('darken', 0.9, dots(pts, 2.4, 4.6))
# moles / beauty marks
M['moles'] = ('darken', 1.0, dots([(560, 519), (660, 440), (352, 341)], 4.2, 5.6, 0.95, 1.0))
# age lines: forehead, under-eye, smile lines, crow's feet
im = canvas(); d = ImageDraw.Draw(im)
for y, rx, ry in ((262, 112, 10), (286, 96, 9), (310, 74, 7)): curve(d, arc(511, y + ry * 2.2, rx, ry * 2.2, 205, 335), 3)
for cx in (420, 607):
    curve(d, arc(cx, 440, 46, 16, 30, 150), 2)
    curve(d, arc(cx, 452, 34, 12, 35, 145), 2)
for sg in (-1, 1):
    curve(d, [(511 + sg * 62, 436), (511 + sg * 78, 456), (511 + sg * 82, 480), (511 + sg * 74, 502)], 3)
    curve(d, [(511 + sg * 188, 352), (511 + sg * 172, 344)], 2); curve(d, [(511 + sg * 192, 372), (511 + sg * 170, 372)], 2); curve(d, [(511 + sg * 190, 390), (511 + sg * 172, 398)], 2) if False else None
M['agelines'] = ('darken', 0.75, finish(im, 1.1) * 0.8)
# vitiligo: irregular depigmented patches (forehead left, chin right, cheek right, temple left)
v = blobs([(440, 245, 40, 26), (474, 262, 26, 18), (572, 508, 30, 18), (596, 494, 20, 15), (650, 452, 30, 22), (672, 428, 17, 14), (352, 452, 22, 26)], 0.55, seed=3)
v[G] = 0; M['vitiligo'] = ('lighten', 0.95, ndi.gaussian_filter(v, 1.0))
# birthmark: one soft café-au-lait patch on the right cheek / jaw + a small one at the left temple
b = blobs([(640, 486, 34, 22), (664, 470, 20, 16), (356, 318, 14, 11)], 0.62, noise_s=10, seed=7); b[G] = 0
M['birthmark'] = ('darken', 0.6, ndi.gaussian_filter(b, 0.9) * 0.85)
cat = json.load(open(f'{HP}/catalog.json'))
for k, (kind, strength, a) in M.items():
    ys, xs = np.nonzero(a > 0.01); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    rgba = np.dstack([np.full(a.shape, 255), np.full(a.shape, 255), np.full(a.shape, 255), (a * 255).round()]).astype(np.uint8)[y0:y1, x0:x1]
    Image.fromarray(rgba, 'RGBA').save(f'{HP}/parts/mark-{k}.webp', quality=90, alpha_quality=95, method=6)
    import os; kb = os.path.getsize(f'{HP}/parts/mark-{k}.webp') / 1024
    cat['parts'][f'mark-{k}'] = {'slot': 'mark', 'offset': [int(x0), int(y0)], 'size': [int(x1 - x0), int(y1 - y0)], 'file': f'mark-{k}.webp', 'kind': kind, 'k': strength, 'tint': TINT[k], 'sym': False, 'p1': True, 'gates': {'webpKB': round(kb, 1)}}
    print(k, kind, (int(x0), int(y0), int(x1 - x0), int(y1 - y0)), round(kb, 1), 'KB')
json.dump(cat, open(f'{HP}/catalog.json', 'w'), indent=1)
