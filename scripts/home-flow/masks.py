"""Client 2026-12-13 (ホームは動画をやめる): one RGB flow mask per home, from the old cinemagraph masks and sky masks.
R = slow drift (sky, clouds, aurora), G = falling water (flows down), B = shimmer (wet floor, sea, light rays).
Usage: python3 scripts/home-flow/masks.py  (reads apps/web/public/ac/motion as of 0cf8a917 — restore it with
`git checkout 0cf8a917 -- apps/web/public/ac/motion` first — writes apps/web/public/ac/flow)"""
import os
import numpy as np
from PIL import Image, ImageFilter

PUB = 'apps/web/public/ac'
W, H = 360, 540
HZ = {'moon': 0.56, 'saturn': 0.5, 'jupiter': 0.7, 'mercury': 0.42, 'mars': 0.58, 'venus': 0.64, 'uranus': 0.62, 'pluto': 0.68, 'neptune': 0.68}
LOOP = {'moon': 'moon-2', 'mars': 'mars-2', 'saturn': 'saturn-1', 'jupiter': 'jupiter-1', 'mercury': 'mercury-1', 'venus': 'venus-1', 'uranus': 'uranus-1', 'pluto': 'pluto-1', 'neptune': 'neptune-1'}


def ld(path, alpha_moving=False):
    im = Image.open(path)
    a = im.getchannel('A') if alpha_moving else im.convert('L')
    a = np.asarray(a.resize((W, H), Image.BILINEAR), float) / 255
    return 1 - a if alpha_moving else a


def soft(x, r=2):
    return np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)), float) / 255


ys = np.linspace(0, 1, H)[:, None] * np.ones((1, W))
for p, loop in LOOP.items():
    mv = ld(f'{PUB}/motion/{loop}-mask.png', alpha_moving=True)
    hz = HZ[p]
    up = np.clip((hz + 0.03 - ys) / 0.06, 0, 1)  # 1 above the horizon, soft
    sky_path = f'{PUB}/motion/{p}-sky.png'
    if p == 'mars':
        R = ld(sky_path)
        G = mv
        B = np.clip((ys - hz) / 0.08, 0, 1) * 0.8 * (1 - G)
    elif p == 'moon':
        R = ld(sky_path)
        G = np.zeros_like(mv)
        B = np.clip(mv - R, 0, 1)
    else:
        R = mv * up
        G = np.zeros_like(mv)
        B = mv * (1 - up)
    R, G, B = soft(R), soft(G, 1), soft(B, 3)
    out = np.stack([R, G, B], -1)
    Image.fromarray((np.clip(out, 0, 1) * 255).astype('uint8'), 'RGB').save(f'{PUB}/flow/{p}.png', optimize=True)
    print(p, [round(float(c.mean()), 3) for c in (R, G, B)], os.path.getsize(f'{PUB}/flow/{p}.png'))
