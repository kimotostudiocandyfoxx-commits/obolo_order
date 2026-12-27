#!/usr/bin/env python3
"""E1 round 3: 'puffy head' = one smooth warp F applied to EVERY layer (base, region map, glasses, hair / beard / cover parts), baked offline into <out>/.
usage: HP_ROOT=. hparts-puffy.py <human-parts dir> <out dir> [sx sy cheek]      (free, no model; ~10 s)
Forward map F (canvas px, head centre cx,cy):   dst_x = cx + dx*(1 + (sx-1)*t(y) + cheek*bY(y)*bX(|dx|)),   dst_y = y + (sy-1)*(y-cy)*t(y)
  t(y)  = 1 above y0, cosine fall to 0 at y1 (the neck / hood and everything below stay untouched, so the robe is NOT warped),
  bY    = smoothstep ramp that starts below the lens band (cheek / jaw line), gaussian bump (yc, ys) faded out between yj0 and yj1 so the hood collar is not widened; bX = smoothstep(|dx|, x0, x1) starts OUTSIDE the lens rims (lens half width 173) so the lenses stay round, bX = smoothstep(|dx|) so the lens band and the omega mouth stay unstretched.
The same F is applied to the whole sprite stack, so registration is exact.  Sampling is the inverse map (fixed-point iteration), cubic on premultiplied RGBA, nearest on the label map.
Also writes catalog.json (new offsets / sizes + head ellipse of the warped base) and glasses.meta.json.  Ears are not warped (animal art keeps its own size); see compositor ear-fit table."""
import os, sys, json, numpy as np
from PIL import Image
from scipy import ndimage as ndi
R = os.environ.get('HP_ROOT', '.') + '/'
src, out = sys.argv[1], sys.argv[2]
P = dict(cx=511.0, cy=400.0, y0=500.0, y1=650.0, sx=1.12, sy=1.12, cheek=0.065, yc=440.0, ys=95.0, x0=160.0, x1=210.0, yj0=525.0, yj1=600.0, fore=0.84, yf=335.0, fw=90.0, chin=0.0)
# contour presets (round = the default puffy head); HP_CONTOUR=round|wide|slim. All keep sx == sy (lenses stay round) and only differ in jaw width (cheek), chin length (chin) and forehead (fore).
CONTOURS = {'round': {}, 'wide': dict(sx=1.12, sy=1.12, cheek=0.17, yc=450.0, fore=0.80), 'slim': dict(sx=1.08, sy=1.08, cheek=-0.05, yc=490.0, ys=70.0, fore=0.93, chin=20.0)}
P.update(CONTOURS[os.environ.get('HP_CONTOUR', 'round')])
if len(sys.argv) > 3: P['sx'] = float(sys.argv[3])
if len(sys.argv) > 4: P['sy'] = float(sys.argv[4])
if len(sys.argv) > 5: P['cheek'] = float(sys.argv[5])
if len(sys.argv) > 6: P['fore'] = float(sys.argv[6])
W, H = 1024, 1536
def tw(y): u = np.clip((y - P['y0']) / (P['y1'] - P['y0']), 0, 1); return 0.5 * (1 + np.cos(np.pi * u))
def sstep(a, lo, hi): u = np.clip((a - lo) / (hi - lo), 0, 1); return u * u * (3 - 2 * u)
def kx(x, y): dx = x - P['cx']; return 1 + (P['sx'] - 1) * tw(y) + P['cheek'] * np.exp(-((y - P['yc']) / P['ys']) ** 2) * (1 - sstep(y, P['yj0'], P['yj1'])) * sstep(np.abs(dx), P['x0'], P['x1'])
def fy0(y): return y + (P['sy'] - 1) * (y - P['cy']) * tw(y) + P['chin'] * sstep(y, 440, 545) * (1 - sstep(y, 565, 650))
YS = np.arange(-300, H + 300, 0.5)
# optional forehead compression (fore < 1): the slope above yf is reduced (smoothly) and integrated from the face centre, so the lens band is untouched
_sl = np.gradient(fy0(YS), YS) * (1 - (1 - P['fore']) * sstep(P['yf'] - YS, 0, P['fw']))
_c = int(np.searchsorted(YS, P['cy'])); FY = np.concatenate([P['cy'] - np.cumsum(_sl[:_c][::-1] * 0.5)[::-1], P['cy'] + np.cumsum(_sl[_c:] * 0.5) - _sl[_c] * 0.5])
FY = FY[:len(YS)]; FY = np.where(YS > P['y1'] + 5, YS, FY)
def fy(y): return np.interp(y, YS, FY)
def F(x, y): return P['cx'] + (x - P['cx']) * kx(x, y), fy(y)
def inv_y(yd): return np.interp(yd, FY, YS)
def inv(xd, yd):
    ys = inv_y(yd); xs = xd.copy()
    for _ in range(12): xs = P['cx'] + (xd - P['cx']) / kx(xs, ys)
    return xs, ys
def warp(rgba, off, label=False):
    """rgba: HxWx4 uint8 sprite at canvas offset off=(x,y) -> (sprite, offset) after F"""
    h, w = rgba.shape[:2]; X0, Y0 = off
    xs = np.concatenate([np.linspace(X0, X0 + w, 60), np.full(60, X0), np.full(60, X0 + w), np.linspace(X0, X0 + w, 60)]); ys = np.concatenate([np.full(60, Y0), np.linspace(Y0, Y0 + h, 60), np.linspace(Y0, Y0 + h, 60), np.full(60, Y0 + h)])
    fx, fyy = F(xs, ys); x0 = max(0, int(np.floor(fx.min())) - 2); x1 = min(W, int(np.ceil(fx.max())) + 3); y0 = max(0, int(np.floor(fyy.min())) - 2); y1 = min(H, int(np.ceil(fyy.max())) + 3)
    gy, gx = np.mgrid[y0:y1, x0:x1].astype(float); sx_, sy_ = inv(gx + 0.5, gy + 0.5); sx_ -= X0 + 0.5; sy_ -= Y0 + 0.5   # pixel centres
    if label:
        o = ndi.map_coordinates(rgba.astype(np.float32), [sy_, sx_], order=0, mode='constant', cval=0); return o.astype(np.uint8), (x0, y0)
    f = rgba.astype(np.float32); a = f[..., 3:4] / 255; pm = np.concatenate([f[..., :3] * a, f[..., 3:4]], -1)
    o = np.stack([ndi.map_coordinates(pm[..., c], [sy_, sx_], order=3, mode='constant', cval=0, prefilter=True) for c in range(4)], -1)
    al = np.clip(o[..., 3], 0, 255); col = np.where(al[..., None] > 1, o[..., :3] / np.maximum(al[..., None] / 255, 1e-3), 0)
    res = np.dstack([np.clip(col, 0, 255), al]).astype(np.uint8); return res, (x0, y0)
def trim(rgba, off):
    ys, xs = np.nonzero(rgba[..., 3] > 0)
    if not len(xs): return rgba, off
    return rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1], (off[0] + int(xs.min()), off[1] + int(ys.min()))
def save(rgba, path, q=88, cap_kb=None):
    # P1: parts are capped at 55 KB (QA gate 60): lower the colour / alpha quality step by step until the file fits
    for qq, aq in ((q, 95), (80, 90), (72, 85), (64, 80), (56, 72)):
        Image.fromarray(rgba, 'RGBA').save(path, quality=qq, alpha_quality=aq, method=6)
        if cap_kb is None or os.path.getsize(path) / 1024 <= cap_kb: break
os.makedirs(out + '/parts', exist_ok=True)
cat = json.load(open(src + '/catalog.json')); gm = json.load(open(src + '/glasses.meta.json'))
# base + label map (full canvas; only rows < y1 change, the rest is copied)
b = np.asarray(Image.open(src + '/base.webp').convert('RGBA')); wb, ob = warp(b[:700], (0, 0)); B = b.copy(); B[:700] = 0
B[ob[1]:ob[1] + wb.shape[0], ob[0]:ob[0] + wb.shape[1]] = wb; B[700:] = b[700:]
# rows 650..700 are identity (t = 0) so the seam is invisible; the warped crop covers the whole head
save(B, out + '/base.webp', 92)
lb = np.asarray(Image.open(src + '/base.region.png').convert('RGB')); lw, ol = warp(lb[:700, :, 0], (0, 0), label=True); lw = np.stack([lw] * 3, -1); L = lb.copy(); L[:700] = 0; L[ol[1]:ol[1] + lw.shape[0], ol[0]:ol[0] + lw.shape[1]] = lw; L[700:] = lb[700:]
Image.fromarray(L).save(out + '/base.region.png', optimize=True)
g = np.asarray(Image.open(src + '/glasses.webp').convert('RGBA')); gw, og = trim(*warp(g, tuple(gm['offset']))); save(gw, out + '/glasses.webp', 92)
json.dump({'offset': list(og), 'size': [gw.shape[1], gw.shape[0]]}, open(out + '/glasses.meta.json', 'w'))
ncat = json.loads(json.dumps(cat)); ncat['note'] = 'E1 round 3 puffy-head bake (hparts-puffy.py), params in "warp"'; ncat['warp'] = P; ncat['contour'] = os.environ.get('HP_CONTOUR', 'round')
for k, p in cat['parts'].items():
    im = np.asarray(Image.open(f"{src}/parts/{p['file']}").convert('RGBA')); w2, o2 = trim(*warp(im, tuple(p['offset']))); save(w2, f"{out}/parts/{p['file']}", 88, 55)
    p2 = ncat['parts'][k]; p2['offset'] = list(o2); p2['size'] = [w2.shape[1], w2.shape[0]]; p2['gates'] = {**p['gates'], 'webpKB': round(os.path.getsize(f"{out}/parts/{p['file']}") / 1024, 1)}
# head ellipse of the warped bald head (skin alpha above the chin line) -> compositor anchors ears on it
al = B[..., 3] > 128
rows = [(y, np.nonzero(al[y])[0]) for y in range(100, 560)]; rows = [(y, xs) for y, xs in rows if len(xs)]
top = rows[0][0]; wid = max((xs.max() - xs.min(), y) for y, xs in rows)
chin = min(range(500, 600), key=lambda y: (np.ptp(np.nonzero(al[y])[0]) if len(np.nonzero(al[y])[0]) else 9999))   # narrowest row = neck
bw = wid[0]; ycen = (top + chin) / 2
# head ellipse in the convention of the round-2 constants (centre 511,366 / radii 202,201 for the unwarped base = measured width 406, height 375, centre y 352)
ncat['head'] = {'c': [511, round(366 + ycen - 352)], 'r': [round(202 * bw / 406), round(201 * (chin - top) / 375)], 'top': int(top), 'chin': int(chin), 'width': int(bw), 'widthY': int(wid[1])}
json.dump(ncat, open(out + '/catalog.json', 'w'), indent=1); print(json.dumps(ncat['head']), P)
