#!/usr/bin/env python3
"""Round 9 style measurements: hair vs skin / robe / animal fur on 390x844 dsf3 renders.
usage: measure.py <dir> [--json out.json]   dir has p<i>-full-0.png, p<i>-bald-0.png (same person without hair), a-<animal>-<colour>.png
All numbers on OKLab lightness L (0..1), chroma C (OKLab) of linear-light sRGB; 'dark' = fraction of pixels with L < 0.30.
Masks: hair = |full - bald| > 14 (any channel); skin = bald-render pixels in the head rows close to the median face colour; robe = coat pixels close to the median of a coat patch;
fur = non-background pixels of the animal head rows above the sunglasses band (the glasses / ink are excluded the same way for the human hair)."""
import sys, json, glob, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

def lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def oklab(rgb):
    r, g, b = [lin(rgb[..., i].astype(np.float64)) for i in range(3)]
    l = np.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); m = np.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); s = np.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return np.stack([0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s], -1)
def load(p): return np.asarray(Image.open(p).convert('RGB'))
def fg_mask(im):
    bg = im[2:6, 2:6].reshape(-1, 3).mean(0); return np.abs(im.astype(int) - bg).max(-1) > 10
def stats(lab, m):
    L = lab[..., 0][m]; C = np.hypot(lab[..., 1], lab[..., 2])[m]
    if L.size < 50: return None
    return dict(n=int(L.size), p1=float(np.percentile(L, 1)), p5=float(np.percentile(L, 5)), med=float(np.median(L)), p95=float(np.percentile(L, 95)), std=float(L.std()), C=float(C.mean()), dark=float((L < 0.30).mean()))
def grain(lab, m):
    L = lab[..., 0]; hp = L - ndi.gaussian_filter(L, 2.0); e = ndi.binary_erosion(m, iterations=4)
    return float(hp[e].std()) if e.sum() > 200 else None
def shade(lab, m):
    L = ndi.gaussian_filter(lab[..., 0], 6.0); e = ndi.binary_erosion(m, iterations=8)
    return float(np.percentile(L[e], 95) - np.percentile(L[e], 5)) if e.sum() > 200 else None
def edge(lab, m, fg):
    """outline presence: mean L of the band 1-3 px inside the silhouette minus the band 7-12 px inside (negative = darker rim = an outline); only pixels of mask m that lie on the silhouette"""
    d = ndi.distance_transform_edt(fg)
    on_sil = ndi.binary_dilation(~fg, iterations=14) & m
    b1 = on_sil & (d >= 1) & (d <= 3); b2 = on_sil & (d >= 7) & (d <= 12)
    if b1.sum() < 60 or b2.sum() < 60: return None
    L = lab[..., 0]; return float(L[b1].mean() - L[b2].mean())
def person(i, d):
    full = load(f'{d}/p{i}-full-0.png'); bald = load(f'{d}/p{i}-bald-0.png'); lf, lb = oklab(full), oklab(bald); fg = fg_mask(full)
    hair = (np.abs(full.astype(int) - bald.astype(int)).max(-1) > 14); hair = ndi.binary_opening(hair, iterations=1)
    H, W = fg.shape; rows = np.arange(H)[:, None] * np.ones((1, W))
    # face colour: median of the bald head cheek patch (rows 0.27..0.33 of H, centre columns)
    cy, cx = int(H * 0.285), W // 2
    patch = lb[cy - 20:cy + 20, cx - 60:cx + 60].reshape(-1, 3); med = np.median(patch, 0)
    skin = (np.linalg.norm(lb - med, axis=-1) < 0.05) & fg & (rows < H * 0.5) & ~hair
    # coat: median of a patch on the left chest (rows 0.55, x 0.30)
    ry, rx = int(H * 0.55), int(W * 0.30); rpatch = lb[ry - 15:ry + 15, rx - 15:rx + 15].reshape(-1, 3); rm = np.median(rpatch, 0)
    robe = (np.linalg.norm(lb - rm, axis=-1) < 0.04) & fg & (rows > H * 0.38) & (rows < H * 0.85)
    return dict(hair=(stats(lf, hair), grain(lf, hair), shade(lf, hair), edge(lf, hair, fg)), skin=(stats(lf, skin), grain(lf, skin), shade(lf, skin), edge(lf, skin, fg)), robe=(stats(lf, robe), grain(lf, robe), shade(lf, robe), edge(lf, robe, fg)))
def animal(p):
    im = load(p); lab = oklab(im); fg = fg_mask(im); H, W = fg.shape; rows = np.arange(H)[:, None] * np.ones((1, W))
    gl = (lab[..., 0] < 0.30) & (rows < H * 0.35) & (rows > H * 0.2); gr = np.where(gl.any(1))[0]; top = int(gr.min()) - 12 if gr.size else int(H * 0.2)
    fur = fg & (rows < top) & (lab[..., 0] < 0.97)
    ry, rx = int(H * 0.55), int(W * 0.30); rm = np.median(lab[ry - 15:ry + 15, rx - 15:rx + 15].reshape(-1, 3), 0)
    robe = (np.linalg.norm(lab - rm, axis=-1) < 0.04) & fg & (rows > H * 0.38) & (rows < H * 0.85)
    return dict(fur=(stats(lab, fur), grain(lab, fur), shade(lab, fur), edge(lab, fur, fg)), robe=(stats(lab, robe), grain(lab, robe), shade(lab, robe), edge(lab, robe, fg)))
def row(name, t):
    s, g, sh, e = t
    if s is None: return f'| {name} | - |'
    f = lambda v, k=3: '-' if v is None else f'{v:.{k}f}'
    return f"| {name} | {f(s['p1'])} | {f(s['p5'])} | {f(s['med'])} | {f(s['p95'])} | {f(s['std'])} | {f(s['C'])} | {s['dark']*100:.1f}% | {f(g, 4)} | {f(sh)} | {f(e, 4)} |"
if __name__ == '__main__':
    d = sys.argv[1]; res = {}
    print('| region | L p1 | L p5 | L med | L p95 | L std | chroma | dark<0.30 | grain | shade range | edge dL |'); print('|' + '---|' * 11)
    for i in sorted({int(os.path.basename(f)[1:].split('-')[0]) for f in glob.glob(f'{d}/p*-full-0.png')}):
        r = person(i, d); res[f'p{i}'] = r
        print(row(f'p{i} hair', r['hair'])); 
        if i == 0 or '--all' in sys.argv: print(row(f'p{i} skin', r['skin'])); print(row(f'p{i} robe', r['robe']))
    for f in sorted(glob.glob(f'{d}/a-*.png')):
        r = animal(f); n = os.path.basename(f)[2:-4]; res['a-' + n] = r; print(row(f'{n} fur', r['fur'])); print(row(f'{n} robe', r['robe']))
    if '--json' in sys.argv: json.dump(res, open(sys.argv[sys.argv.index('--json') + 1], 'w'), indent=1)
