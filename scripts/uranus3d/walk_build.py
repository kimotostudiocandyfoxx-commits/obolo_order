"""
天王星の「歩いてショッピングする旅」3D lab (client 2026-12-14): turns the painted pictures in
design/style-ac/uranus-walk3d/art/uwalk/ into the lab's assets (apps/web/public/lab/uranus-walk3d) and layout.json.

- stalls: finds each stall's EMPTY cream display board (the work is shown there) — the biggest light, low-saturation,
  opaque blob in the middle of the picture — and writes its box (fractions x, y, w, h);
- sky: the panorama as it is; the haze colour = the median of the band just above its horizon;
- floor / lamp / bunting / planter: as they are (webp), cards keep their alpha.
Run from the repo root: python3 scripts/uranus3d/walk_build.py
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

ART = 'design/style-ac/uranus-walk3d/art/uwalk'
OUT = 'apps/web/public/lab/uranus-walk3d'
os.makedirs(OUT, exist_ok=True)


def load2x(name):
    """the 2× upscale (Runware) with the painting's own alpha enlarged under it; the plain picture if not made yet"""
    up = os.path.join(ART, name + '-2x.jpg')
    if not os.path.exists(up):
        return load(name)
    big = Image.open(up).convert('RGB')
    a = load(name).getchannel('A').resize(big.size, Image.LANCZOS)
    big.putalpha(a)
    return big


def load(name):
    for ext in ('.alpha.png', '.png', '.jpg'):
        p = os.path.join(ART, name + ext)
        if os.path.exists(p):
            return Image.open(p).convert('RGBA')
    sys.exit(f'missing {name}')


def save(im, name, q=86):
    im.save(os.path.join(OUT, name), 'WEBP', quality=q, method=6)


def trim(im):
    """the card cut to its painted area (alpha bbox) with a few px margin"""
    a = np.array(im)[:, :, 3]
    ys, xs = np.where(a > 8)
    if not len(xs):
        return im
    m = 4
    return im.crop((max(0, xs.min() - m), max(0, ys.min() - m), min(im.width, xs.max() + m + 1), min(im.height, ys.max() + m + 1)))


def board_of(im):
    px = np.array(im).astype(np.float32) / 255
    rgb, a = px[:, :, :3], px[:, :, 3]
    mx, mn = rgb.max(2), rgb.min(2)
    light = (mx > 0.76) & ((mx - mn) < 0.3) & (a > 0.9)
    h, w = light.shape
    # only the middle of the stall (the back wall), never the awning or the counter's front
    zone = np.zeros_like(light)
    zone[int(h * 0.18):int(h * 0.75), int(w * 0.12):int(w * 0.88)] = True
    light &= zone
    light = ndimage.binary_opening(light, iterations=2)
    lab, n = ndimage.label(light)
    if not n:
        return None
    sizes = ndimage.sum(light, lab, range(1, n + 1))
    # the board: a big, nearly rectangular blob (it fills most of its bounding box)
    best, bestS = 0, -1.0
    for k in range(1, n + 1):
        ys, xs = np.where(lab == k)
        bb = (xs.max() - xs.min() + 1) * (ys.max() - ys.min() + 1)
        fill = sizes[k - 1] / bb
        sc = sizes[k - 1] * (fill ** 3)
        if sc > bestS:
            best, bestS = k, sc
    k = best
    ys, xs = np.where(lab == k)
    box = [xs.min() / w, ys.min() / h, (xs.max() - xs.min() + 1) / w, (ys.max() - ys.min() + 1) / h]
    return [round(v, 4) for v in box], int(sizes[k - 1])


lay = {'stalls': [], 'minis': [], 'clouds': []}
for s in 'abcd':
    im = trim(load2x(f'stall-{s}'))
    # the board is found on the painting as painted (the upscale's finer grain can merge it with the awning)
    b = board_of(trim(load(f'stall-{s}')))
    if not b:
        print(f'stall-{s}: no board found, skipped')
        continue
    box, area = b
    print(f'stall-{s}: {im.size} board {box} ({area} px)')
    save(im, f'stall-{s}.webp')
    lay['stalls'].append({'src': f'stall-{s}.webp', 'board': box, 'aspect': round(im.width / im.height, 4)})

sky = load('sky').convert('RGB')
save(sky, 'sky.webp', 84)
arr = np.array(sky).astype(np.float32)
hz = int(sky.height * 0.6)
band = arr[hz - int(sky.height * 0.08):hz + int(sky.height * 0.04)].reshape(-1, 3)
# the haze is the light of the cloud tops along the horizon: the brighter half of that band
lum = band.mean(1)
c = band[lum >= np.median(lum)].mean(0).astype(int)
lay['sky'] = 'sky.webp'
lay['haze'] = '#%02x%02x%02x' % tuple(c)
print('haze', lay['haze'])

save(load('floor').convert('RGB'), 'floor.webp', 84)
lay['floor'] = 'floor.webp'
for n in ('lamp', 'bunting', 'planter'):
    im = trim(load2x(n) if n == 'lamp' else load(n))
    save(im, f'{n}.webp')
    lay[n] = {'src': f'{n}.webp', 'aspect': round(im.width / im.height, 4)}

for i in range(1, 9):
    p = f'apps/web/public/ac/sample/uranus/p{i}.webp'
    im = Image.open(p)
    lay['minis'].append({'src': f'/ac/sample/uranus/p{i}.webp', 'aspect': round(im.width / im.height, 4)})
for i in range(8):
    im = Image.open(f'apps/web/public/lab/uranus3d/cs{i}.webp')
    lay['clouds'].append({'src': f'/lab/uranus3d/cs{i}.webp', 'aspect': round(im.width / im.height, 4)})

json.dump(lay, open(os.path.join(OUT, 'layout.json'), 'w'), ensure_ascii=False, indent=1)
print('layout written')
