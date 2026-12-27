#!/usr/bin/env python3
"""E1 round 3: ear fit search (free).  usage: HP_ROOT=. hparts-earfit.py <human-parts dir (normal or puffy bake)> <targets.json from hparts-earfit-targets.mjs> <normal|puffy> [ear-fit.json to update]
For every 'behind' ear part (upright / round ears: cat rabbit wolf deer hamster koala) and every head situation, tries rotation (outwards positive) x outward shift x vertical shift about the root target and scores:
  dangling = visible ear pixels (alpha > .5, not covered by base / hair / cover) lying BELOW the lowest visible contact with the head silhouette (a free-hanging ear foot that does not join the hairline);
  floating penalty when the visible ear does not touch the silhouette; hidden-root requirement (>= 120 px of the part behind the head / hair); visible area kept >= 70 % of the untouched placement; small move prior.
Symmetric situations are fitted jointly for both ears (outward frame, mirrored); 'short' (side parting) per side.  The winners are written to ear-fit.json (table), not to bitmaps."""
import os, sys, json, itertools, numpy as np
from PIL import Image
from scipy import ndimage as ndi
R = os.environ.get('HP_ROOT', '.') + '/'
dirp, tgp, head = sys.argv[1], sys.argv[2], sys.argv[3]; fitp = sys.argv[4] if len(sys.argv) > 4 else None
earsdir = dirp + '/ears' if os.path.isdir(dirp + '/ears') else dirp + '/../ears'
W, H = 1024, 1536
cat = json.load(open(dirp + '/catalog.json')); TG = json.load(open(tgp)); meta = json.load(open(earsdir + '/ears.meta.json'))
EB = cat.get('earScale', 1.0)   # round 4: catalog-level ear scale (mochi head)
base = np.asarray(Image.open(dirp + '/base.webp').convert('RGBA'))[..., 3] > 128
def gear(pid):
    p = cat['parts'][pid]; a = np.asarray(Image.open(f"{dirp}/parts/{p['file']}").convert('RGBA'))[..., 3] > 128; m = np.zeros((H, W), bool); x, y = p['offset']; h, w = a.shape; m[y:y + h, x:x + w] = a[:H - y, :W - x][:h, :w]; return m
import re
ONLY = [a for a in sys.argv[5:] if not a.startswith('-')]   # optional: situations to (re)fit; default = every situation of the targets file that the table lacks
SIT = {'bald': None}
for pid in cat['parts']:
    if cat['parts'][pid].get('slot') in ('hair', 'cover'): SIT[re.sub(r'^(hair|cover)-', '', pid)] = pid
SIT = {k: v for k, v in SIT.items() if f'cat.{k}' in TG}
ASYM = {re.sub(r'^(hair|cover)-', '', p) for p, e in cat['parts'].items() if e.get('slot') in ('hair', 'cover') and e.get('sym') is False}
hc = cat.get('head', {}).get('c', [511, 366]); hr = cat.get('head', {}).get('r', [202, 201]); k = 215 / 202
yy, xx = np.mgrid[0:H, 0:W]; hm = base & (((xx - hc[0]) / (hr[0] * k)) ** 2 + ((yy - hc[1]) / (hr[1] * k)) ** 2 < 1) & (yy < hc[1] + 224)   # the compositor's headMask (what the QA 'floating' gate measures against)
SIL = {s: base | (gear(g) if g else False) for s, g in SIT.items()}
SILQ = {s: hm | (gear(g) if g else False) for s, g in SIT.items()}
DTQ = {s: ndi.distance_transform_edt(~m).astype(np.float32) for s, m in SILQ.items()}
DIL = {s: ndi.binary_dilation(m, iterations=2) for s, m in SIL.items()}
DT = {s: ndi.distance_transform_edt(~m).astype(np.float32) for s, m in SIL.items()}
SPR = {}
def sprite(f, trim, ramp):
    k = (f, trim, ramp)
    if k not in SPR:
        a = np.asarray(Image.open(f'{earsdir}/{f}.webp').convert('RGBA'))[..., 3].astype(np.float32) / 255
        if trim:
            h = a.shape[0]; y1 = h - trim
            for y in range(max(0, y1 - ramp), h): a[y] *= 0 if y >= y1 else (y1 - y) / ramp
        SPR[k] = a
    return SPR[k]
def band_of(a, trim, ramp):
    m = np.zeros_like(a); h = a.shape[0]; m[max(0, h - trim - ramp - 6):] = 1; return m
def place(a, rootPx, rot, side, T, band=None):
    """rotate alpha a clockwise by rot*(-1 if side L) deg about the sprite root, return (alpha, x0, y0) so the root lands on T"""
    th = rot * (-1 if side == 'L' else 1)
    if abs(th) > 1e-6:
        h, w = a.shape; im = Image.fromarray((a * 255).astype(np.uint8)).rotate(-th, resample=Image.BILINEAR, expand=True); b = np.asarray(im).astype(np.float32) / 255
        r = np.radians(th); c, s = np.cos(r), np.sin(r); vx, vy = rootPx[0] - w / 2, rootPx[1] - h / 2; root = (b.shape[1] / 2 + vx * c - vy * s, b.shape[0] / 2 + vx * s + vy * c)
    else: b, root = a, rootPx
    if band is not None:
        bb = np.asarray(Image.fromarray((band * 255).astype(np.uint8)).rotate(-th, resample=Image.BILINEAR, expand=True)).astype(np.float32) / 255 if abs(th) > 1e-6 else band
        return b, int(round(T[0] - root[0])), int(round(T[1] - root[1])), bb
    return b, int(round(T[0] - root[0])), int(round(T[1] - root[1]))
def scaled(a, bd, rootPx, sc):
    if sc == 1: return a, bd, rootPx
    h, w = a.shape; sz = (round(w * sc), round(h * sc))
    f = lambda m: np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize(sz, Image.BILINEAR)).astype(np.float32) / 255
    return f(a), f(bd), (rootPx[0] * sc, rootPx[1] * sc)
def score(parts, sit, rot, dx, dy, sc=1.0):
    tot = 0; info = []
    sil = SIL[sit]; dil = DIL[sit]
    for t in parts:
        sg = -1 if t['side'] == 'L' else 1
        a = sprite(t['file'], t['fit'].get('trim', 0), t['fit'].get('trimRamp', 12)); bd = band_of(a, t['fit'].get('trim', 0), t['fit'].get('trimRamp', 12)); a2, bd2, rp2 = scaled(a, bd, t['rootPx'], sc * EB); b, x0, y0, bdr = place(a2, rp2, rot, t['side'], (t['tx'] + dx * sg, t['ty'] + dy), bd2)
        h, w = b.shape; X0, Y0, X1, Y1 = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
        if X1 <= X0 or Y1 <= Y0: return 1e9, None
        e = b[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0] > 0.5; s = sil[Y0:Y1, X0:X1]; d = dil[Y0:Y1, X0:X1]
        vis = e & ~s; hid = (e & s).sum(); cn = vis & d; va = vis.sum()
        if DTQ[sit][Y0:Y1, X0:X1][b[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0] > 0.8].min() > 2.5: tot += 1e5; continue   # floating (QA gate: gap > 3 px to head / hair / cover)
        if cn.sum() < 12: tot += 1e5; continue
        # foot: the lowest visible pixels of an upright ear should TOUCH the silhouette (the ear's outer edge continues the head / hair outline); a gap = a floating foot
        foot = 0; bandvis = float(((bdr[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0] > 0.5) & (b[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0] > 0.12) & ~s).sum()) * 0.1 if t['fit'].get('trim') else 0
        v0 = t.get('_v0'); shrink = 0 if v0 is None else max(0, 0.88 * v0 - va) * 0.05
        pen = 0 if hid >= 120 else (120 - hid) * 3
        tot += bandvis + pen + shrink; info.append((round(bandvis, 1), int(hid), int(va)))
    return tot, info
res = {}; out = json.load(open(fitp)) if fitp and os.path.exists(fitp) else {}
out.setdefault(head, {})
for an in ('cat', 'rabbit', 'wolf', 'deer', 'hamster', 'koala'):
    for sit in SIT:
        parts = [dict(t) for t in TG[f'{an}.{sit}'] if t['mode'] == 'behind' and t['size'][0] * t['size'][1] > 6000]
        if ONLY and sit not in ONLY: continue
        if not ONLY and out.get(head, {}).get(an, {}).get(sit): continue
        groups = [parts] if sit not in ASYM else [[p] for p in parts]
        for g in groups:
            # reference visible area (no move)
            for t in g: t['_v0'] = None
            _, inf0 = score(g, sit, 0, 0, 0)
            for t, i0 in zip(g, inf0 or []): t['_v0'] = i0[2]
            best = None
            for rot, dx, dy, sc in itertools.product((0, 4, 8, 12), range(-38, -3, 6), range(-4, 21, 6), (1.0, 1.1, 1.2)):
                scr, info = score(g, sit, rot, dx, dy, sc)
                if scr >= 1e5: continue
                pr = 0.4 * abs(dx) + 0.4 * abs(dy) + 2.0 * abs(rot) + (0 if sc == 1.0 else 3)
                if best is None or scr + pr < best[0]: best = (scr + pr, scr, rot, dx, dy, info, sc)
            if best is None: print(an, sit, 'NO FIT'); continue
            print(f'{an:8s} {sit:7s} {[p["side"] for p in g]} rot {best[2]:3d} dx {best[3]:4d} dy {best[4]:4d} sc {best[6]}  dangling/hidden/visible {best[5]}')
            e = out[head].setdefault(an, {}).setdefault(sit, {})
            keys = ['all'] if len(g) > 1 else [g[0]['side']]
            for k in keys: e.setdefault(k, {}).update({'rot': best[2], 'dx': best[3], 'dy': best[4], 'scale': best[6]})
if fitp: json.dump(out, open(fitp, 'w'), indent=1)
