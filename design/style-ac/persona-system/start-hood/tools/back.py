"""
client 2026-12-14: the start look's BACK view (rides, over-the-shoulder shots, the walk to the rocket), shared by every
member: the hood body painted once from behind (out/back-b, GPT-Image, no face), its hood-colour mask (the deep-red robe
and hood, never the cream trim or the boots), then one web picture per hood colour, recoloured exactly like the front
(shared p7Recolour: the W3C 'color' blend at the mask's weight, 90 % on the cloth):
  apps/web/public/look/p7/back/kh/<accent>.webp — a square cut-out like every back view (1024, the figure about 94 % of
  its height, 3 % margin at the top, centred). ¥0 per member.
run: python3 design/style-ac/persona-system/start-hood/tools/back.py   (from the repository root)
"""
import json
import os
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[5]
OUT = ROOT / 'design/style-ac/persona-system/start-hood/out'
WEB = ROOT / 'apps/web/public/look/p7/back/kh'
SRC = os.environ.get('BACK', 'back-b')

# shared/src/persona7.ts P7_ACCENTS (おまかせ = the painted red)
ACCENTS = {'auto': None, 'teal': '#1f9e9a', 'crimson': '#b3203a', 'amber': '#d98e1f', 'emerald': '#1f9a5a', 'cobalt': '#2f55c8', 'violet': '#7b3fc4', 'rose': '#d9578f', 'silver': '#b8bcc6'}


def lab(bgr):
    L = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    return np.dstack([L[..., 0] * 100 / 255, L[..., 1] - 128, L[..., 2] - 128])


def robe(bgr, alpha):
    """the hood colour's mask on the back: every warm-red velvet pixel (its orange rim light, its dark folds), closed and
    filled inside the robe's envelope; never the cream trim, the boots or the trousers"""
    L = lab(bgr)
    C = np.hypot(L[..., 1], L[..., 2])
    hue = (np.degrees(np.arctan2(L[..., 2], L[..., 1])) + 360) % 360
    sil = alpha > 128
    warm = (hue < 72) | (hue > 345)
    core = sil & (C > 16) & ((hue < 50) | (hue > 345)) & (L[..., 0] > 5)
    env = cv2.morphologyEx(core.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    env = cv2.morphologyEx(env, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
    n, lb, st, _ = cv2.connectedComponentsWithStats((1 - env).astype(np.uint8))
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < 5000:
            env[lb == i] = 1
    n, lb, st, _ = cv2.connectedComponentsWithStats(env)
    big = np.zeros_like(env)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] > 5000:
            big[lb == i] = 1
    env = big.astype(bool) & sil
    trim = cv2.dilate((((L[..., 0] > 42) & (C < 30)) | ((L[..., 0] > 50) & (hue > 66) & (hue < 110))).astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    velvet = env & ((warm & (C > 8)) | ((C > 9) & (L[..., 0] < 32) & ((hue < 50) | (hue > 345)))) & ~trim
    keep = cv2.morphologyEx(velvet.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lb, st, _ = cv2.connectedComponentsWithStats((1 - keep).astype(np.uint8))
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < 300:
            keep[lb == i] = 1
    keep = keep.astype(bool) & env & ~trim
    band = cv2.dilate(env.astype(np.uint8), np.ones((15, 15), np.uint8)).astype(bool)
    keep = keep | (band & (alpha > 16) & ~trim & warm & (C > 8))
    acc = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 1.1)
    acc = (np.clip(acc, 0, 1) * 0.9 * 255).astype(np.uint8)
    acc[alpha < 16] = 0
    return acc


def recolour(rgb, mask, hexc):
    """shared p7Recolour (SetLum(Cs, Lum(Cb)) with ClipColor), at the mask's weight — same numbers as the server/browser"""
    if hexc is None:
        return rgb.copy()
    cs = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
    px = rgb.astype(np.float32)
    lum = lambda a: 0.3 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2]
    ls = 0.3 * cs[0] + 0.59 * cs[1] + 0.11 * cs[2]
    d = lum(px) - ls
    c = cs[None, None, :] + d[..., None]
    l = lum(c)[..., None]
    mn = c.min(axis=2, keepdims=True)
    mx = c.max(axis=2, keepdims=True)
    with np.errstate(divide='ignore', invalid='ignore'):
        c = np.where(mn < 0, l + (c - l) * l / (l - mn), c)
        c = np.where(mx > 255, l + (c - l) * (255 - l) / (mx - l), c)
    c = np.nan_to_num(c)
    k = (mask.astype(np.float32) / 255)[..., None]
    return np.clip(np.round(px * (1 - k) + c * k), 0, 255).astype(np.uint8)


def square(rgba):
    """the figure about 94 % of a 1024 square, 3 % margin at the top, centred (like every back view's cut-out)"""
    a = rgba[..., 3]
    ys, xs = np.where(a > 8)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    fig = rgba[y0:y1, x0:x1]
    s = 1024 * 0.94 / fig.shape[0]
    fig = cv2.resize(fig, (max(1, round(fig.shape[1] * s)), round(fig.shape[0] * s)), interpolation=cv2.INTER_AREA)
    out = np.zeros((1024, 1024, 4), np.uint8)
    top = round(1024 * 0.03)
    left = (1024 - fig.shape[1]) // 2
    out[top:top + fig.shape[0], left:left + fig.shape[1]] = fig
    return out


def main():
    rgba = cv2.imread(str(OUT / f'{SRC}.alpha.png'), cv2.IMREAD_UNCHANGED)
    bgr, alpha = rgba[..., :3], rgba[..., 3]
    acc = robe(bgr, alpha)
    cv2.imwrite(str(OUT / 'back.accent.png'), acc)
    WEB.mkdir(parents=True, exist_ok=True)
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    for name, hexc in ACCENTS.items():
        px = recolour(rgb, acc, hexc)
        out = square(np.dstack([cv2.cvtColor(px, cv2.COLOR_RGB2BGR), alpha]))
        cv2.imwrite(str(WEB / f'{name}.webp'), out, [cv2.IMWRITE_WEBP_QUALITY, 88])
    json.dump({'src': SRC, 'mask_px': int((acc > 128).sum())}, open(OUT / 'back.json', 'w'))
    print('back', SRC, int((acc > 128).sum()), 'px masked;', len(ACCENTS), 'colours')


if __name__ == '__main__':
    main()
