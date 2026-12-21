# Repaint the Moon Bati's back / sides in the pastel front gradient and give each wing its own front-colour texture (front = back).
#   python3 bati-repaint.py <work dir>   (work/ from `bati-repaint.mjs dump`)   writes work/body.jpg (atlas + gradient strip), work/body-geo.json, work/wingL.png, work/wingR.png, work/wing-uv.json
import json, sys, numpy as np
from PIL import Image, ImageFilter
W = sys.argv[1]
geo = json.load(open(f'{W}/geo.json'))
atlas = np.array(Image.open(f'{W}/atlas.jpg').convert('RGB')).astype(np.float32)
H, Wd = atlas.shape[:2]

def tris(g):
    P = np.array(g['pos'], np.float32).reshape(-1, 3); N = np.array(g['nor'], np.float32).reshape(-1, 3); U = np.array(g['uv'], np.float32).reshape(-1, 2)
    I = np.array(g['idx']).reshape(-1, 3); return P, N, U, I

def smooth(x, e0, e1):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def bary(px, py, a, b, c):
    d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-12: return None
    l1 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / d
    l2 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / d
    return l1, l2, 1 - l1 - l2

# ---- body: the front stays as painted; every triangle that does not face the front (sides, back, the stretched unseen-view panels, inverted ones) is
# re-mapped to a gradient strip appended under the atlas: the front body's own pastel gradient by height, with soft brush mottling
P, N, U, I = tris(geo['body'])
ymin, ymax = P[:, 1].min(), P[:, 1].max()
ctr = np.array([0.0, (ymin + ymax) * 0.45, 0.0])
def facing(t):
    a, b, c = P[t]; n = np.cross(b - a, c - a); ln = np.linalg.norm(n)
    if ln < 1e-12: return 0.0, 0.0
    n = n / ln; cen = (a + b + c) / 3
    if np.dot(n, cen - ctr) < 0: n = -n          # inverted triangles: point the normal away from the body centre
    return float(n[2]), float(np.linalg.norm(cen - ctr))
fz = np.array([facing(t)[0] for t in I])
def area3(t): a, b, c = P[t]; return 0.5 * np.linalg.norm(np.cross(b - a, c - a))
def area2(t): a, b, c = U[t]; return abs(0.5 * ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])))
dens = np.array([area2(t) / max(area3(t), 1e-9) for t in I])  # texture area per surface area: tiny = a smeared (stretched) triangle
med = np.median(dens)
side = (fz < 0.30) | (dens < 0.25 * med)
# front colour per height: the front triangles' texture, sampled in uv space (dark eyes / mouth and the saturated blush rejected, median per height bin)
lum_all = atlas @ np.array([0.299, 0.587, 0.114], np.float32) / 255
mxa, mna = atlas.max(2), atlas.min(2); sata = (mxa - mna) / (mxa + 1e-6)
rows = []
for t, sd in zip(I, side):
    if sd: continue
    uv = U[t] * [Wd, H]
    x0, x1 = int(max(0, np.floor(uv[:, 0].min()))), int(min(Wd - 1, np.ceil(uv[:, 0].max())))
    y0, y1 = int(max(0, np.floor(uv[:, 1].min()))), int(min(H - 1, np.ceil(uv[:, 1].max())))
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    b = bary(gx, gy, uv[0], uv[1], uv[2])
    if b is None: continue
    m = (b[0] >= 0) & (b[1] >= 0) & (b[2] >= 0)
    sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
    ok = m & (lum_all[sl] > 0.6) & (sata[sl] < 0.42)
    if ok.sum() == 0: continue
    yy = (b[0] * P[t[0], 1] + b[1] * P[t[1], 1] + b[2] * P[t[2], 1])[ok]
    rows.append(np.concatenate([yy[:, None], atlas[sl][ok]], 1))
R = np.concatenate(rows); yn_s = np.clip((R[:, 0] - ymin) / (ymax - ymin), 0, 1)
bins = np.linspace(0, 1, 15); cols = []
for i in range(14):
    s_ = (yn_s >= bins[i]) & (yn_s < bins[i + 1] + 1e-6)
    cols.append(np.median(R[s_, 1:], 0) if s_.sum() > 40 else (cols[-1] if cols else np.array([245, 205, 208.])))
cols = np.array(cols); k = np.array([1, 2, 1], float) / 4
cols = np.stack([np.convolve(np.pad(cols[:, c], 1, mode='edge'), k, 'valid') for c in range(3)], 1)
centers = (bins[:-1] + bins[1:]) / 2
SH = 128; SW = Wd
yv = 1 - (np.arange(SH) + 0.5) / SH                      # strip row -> height 0..1 (top row = top of Bati)
strip = np.stack([np.interp(yv, centers, cols[:, c]) for c in range(3)], -1)[:, None, :].repeat(SW, 1)
rng = np.random.default_rng(7)
nz_ = np.array(Image.fromarray((rng.random((SH // 2, SW // 16) ) * 255).astype(np.uint8)).resize((SW, SH), Image.BICUBIC).filter(ImageFilter.GaussianBlur(4)), np.float32) / 255 - 0.5
strip = np.clip(strip * (1 + 0.10 * nz_[..., None]), 0, 255)
new = np.zeros((H + SH, Wd, 3), np.float32); new[:H] = atlas; new[H:] = strip
Image.fromarray(np.clip(new + 0.5, 0, 255).astype(np.uint8)).save(f'{W}/body.jpg', quality=90)
# body uv: front triangles keep their uv (v scaled into the taller atlas); side triangles get strip coordinates (u from x/z so the mottling varies around the body)
Un = U.copy(); Un[:, 1] = Un[:, 1] * H / (H + SH)
ref = np.array(geo['body']['uv'], np.float32).reshape(-1, 2) * 0
# vertices are shared between front and side triangles: split by giving side triangles their own vertex copies
newP, newN, newU, newI = list(P), list(N), list(Un), []
cache = {}
for t, sd in zip(I, side):
    if not sd: newI.append(list(t)); continue
    tri = []
    for vi in t:
        if vi not in cache:
            p = P[vi]; yn = np.clip((p[1] - ymin) / (ymax - ymin), 0, 1)
            u = (0.5 + 0.9 * (p[0] * 0.8 + p[2] * 0.6)) % 1.0
            vrow = (H + (1 - yn) * (SH - 1) + 0.5) / (H + SH)
            newP.append(p); newN.append(N[vi]); newU.append(np.array([u, vrow], np.float32)); cache[vi] = len(newP) - 1
        tri.append(cache[vi])
    newI.append(tri)
json.dump({'pos': np.array(newP).reshape(-1).tolist(), 'nor': np.array(newN).reshape(-1).tolist(), 'uv': np.array(newU).reshape(-1).tolist(), 'idx': np.array(newI).reshape(-1).tolist()}, open(f'{W}/body-geo.json', 'w'))
# ---- wings: own texture from the FRONT faces, planar xy uv, so the back (and edges) show the same colours
res = {}
wuv = {}
for nm in ('wingL', 'wingR'):
    Pw, Nw, Uw, Iw = tris(geo[nm])
    xy = Pw[:, :2]; x0, x1, y0, y1 = xy[:, 0].min(), xy[:, 0].max(), xy[:, 1].min(), xy[:, 1].max()
    S = 256; sx = (S - 6) / max(x1 - x0, 1e-6); sy = (S - 6) / max(y1 - y0, 1e-6); s = min(sx, sy)
    pl = np.stack([3 + (xy[:, 0] - x0) * s, 3 + (y1 - xy[:, 1]) * s], 1)  # planar pixel coords (y down)
    wuv[nm] = (pl / S).astype(np.float32).reshape(-1).tolist()
    tex = np.zeros((S, S, 3), np.float32); got = np.zeros((S, S), bool); sil = np.zeros((S, S), bool)
    for t in Iw:
        n = Nw[t].mean(0); frontf = n[2] > 0.25
        a = pl[t]
        bx0, bx1 = int(max(0, np.floor(a[:, 0].min()))), int(min(S - 1, np.ceil(a[:, 0].max())))
        by0, by1 = int(max(0, np.floor(a[:, 1].min()))), int(min(S - 1, np.ceil(a[:, 1].max())))
        gx, gy = np.meshgrid(np.arange(bx0, bx1 + 1) + 0.5, np.arange(by0, by1 + 1) + 0.5)
        b = bary(gx, gy, a[0], a[1], a[2])
        if b is None: continue
        m = (b[0] >= -0.01) & (b[1] >= -0.01) & (b[2] >= -0.01)
        sl = (slice(by0, by1 + 1), slice(bx0, bx1 + 1)); sil[sl] |= m
        if not frontf: continue
        u = (b[0][..., None] * Uw[t[0]] + b[1][..., None] * Uw[t[1]] + b[2][..., None] * Uw[t[2]]) * [Wd, H]
        ix = np.clip(u[..., 0].astype(int), 0, Wd - 1); iy = np.clip(u[..., 1].astype(int), 0, H - 1)
        c = atlas[iy, ix]
        tex[sl][m] = c[m]; got[sl][m] = True
    # fill silhouette pixels with no front sample from the nearest sampled ones, then spread a little past the silhouette (bilinear safety)
    img = tex.copy(); known = got.copy()
    for _ in range(40):
        if known.all() or not (sil & ~known).any(): break
        k2 = np.zeros_like(known); acc = np.zeros_like(img); cnt = np.zeros(known.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                sh = np.roll(np.roll(known, dy, 0), dx, 1); sc = np.roll(np.roll(img, dy, 0), dx, 1)
                acc += sc * sh[..., None]; cnt += sh
        add = (~known) & (cnt > 0)
        img[add] = acc[add] / cnt[add][:, None]; known |= add
    Image.fromarray(np.clip(img + 0.5, 0, 255).astype(np.uint8)).save(f'{W}/{nm}.png')
json.dump(wuv, open(f'{W}/wing-uv.json', 'w'))
print('repainted: side tris', int(side.sum()), 'of', len(I))
