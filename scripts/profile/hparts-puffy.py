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
CONTOURS = {'round': {}, 'wide': dict(sx=1.12, sy=1.12, cheek=0.17, yc=450.0, fore=0.80), 'slim': dict(sx=1.08, sy=1.08, cheek=-0.05, yc=490.0, ys=70.0, fore=0.93, chin=20.0)}   # round 3 presets (kept as the comparison heads: puffy, puffy-wide, puffy-slim)
# round 4: the unified MOCHI head (HP_CONTOUR=mochi, use with HP_BASE=nog HP_GL=...): head scale 1.45 about the face centre, forehead compressed, target silhouette = a wide plump dumpling (two superellipse halves: domed crown nu 2.0, round full lower cheeks nl 2.5), short rounded chin; the body below the collar fades back to identity (y0 540 .. y1 720)
_MOCHI = dict(earScale=1.25, sx=1.45, sy=1.45, y0=540.0, y1=720.0, fore=0.42, yf=330.0, fw=90.0, chin=-8.0, x0=165.0, x1=215.0, xa=35.0, tgt=dict(top=150, wy=455, bot=605, rx=330, nu=2.0, nl=2.5, f0=560, f1=610))
CONTOURS['mochi'] = dict(_MOCHI)
CONTOURS['mochi-s'] = dict(_MOCHI, sx=1.3, sy=1.3, fore=0.5, fw=80.0, tgt=dict(top=170, wy=450, bot=592, rx=292, nu=2.0, nl=2.5, f0=560, f1=610))
CONTOURS['mochi-xl'] = dict(_MOCHI, sx=1.6, sy=1.6, fore=0.36, fw=100.0, tgt=dict(top=135, wy=460, bot=620, rx=365, nu=2.0, nl=2.5, f0=560, f1=610))
CONTOURS['mochi-m'] = dict(_MOCHI, sx=1.38, sy=1.38, fore=0.46, tgt=dict(top=160, wy=452, bot=598, rx=340, nu=2.0, nl=2.4, f0=560, f1=610))
# round 5: 'mochi3d' = the unified head MATCHED to the 3D human (head width 0.354 x figure height, head height 0.313 x figure height, lens 0.226 x head width, lens line at 0.58 of the head height): scale ~1.1 about the face centre, glasses at the ORIGINAL size (lens / head = the 3D and the animals' ratio)
CONTOURS['mochi3d'] = dict(_MOCHI, sx=1.10, sy=1.10, fore=0.85, fw=90.0, earScale=1.0, cid='mochi', gld='B', glp={'A': '0.80', 'B': '0.92', 'C': '1.05,0,-4', 'D': '1.2,0,-12', 'E': '0.92,0,0,16,2'}, tgt=dict(top=150, wy=430, bot=572, rx=232, nu=2.0, nl=2.6, f0=505, f1=560))
P.update(CONTOURS[os.environ.get('HP_CONTOUR', 'round')])
P.update(json.loads(os.environ.get('HP_P', '{}')))   # round 4: parameter overrides for contour tuning, e.g. HP_P='{"yc":470,"ys":120}'
if len(sys.argv) > 3: P['sx'] = float(sys.argv[3])
if len(sys.argv) > 4: P['sy'] = float(sys.argv[4])
if len(sys.argv) > 5: P['cheek'] = float(sys.argv[5])
if len(sys.argv) > 6: P['fore'] = float(sys.argv[6])
W, H = 1024, 1536
def tw(y): u = np.clip((y - P['y0']) / (P['y1'] - P['y0']), 0, 1); return 0.5 * (1 + np.cos(np.pi * u))
def sstep(a, lo, hi): u = np.clip((a - lo) / (hi - lo), 0, 1); return u * u * (3 - 2 * u)
def kx(x, y):
    # round 4 'mochi': ys2 = lower sigma of the cheek bump (default = ys, symmetric); xa = ramp start on the lower face rows (default = x0): the widening may start nearer the centre below the lens band (y > 450) where nothing round has to stay untouched
    dx = x - P['cx']; ys2 = P.get('ys2', P['ys']); sig = np.where(y < P['yc'], P['ys'], ys2)
    a = P['x0'] + (P.get('xa', P['x0']) - P['x0']) * sstep(y, 448, 480); b = a + (P['x1'] - P['x0'])
    if 'tgt' in P:
        # target-silhouette mode: K(y) (table KT, built below from the target half-width profile) widens / narrows the OUTER part of every row; the ramp starts outside the lens rim on lens rows, nearer the centre on the crown and lower face rows
        hw = np.interp(y, YS_H, HW_H); a2 = np.minimum(P['x0'] + (P.get('xa', P['x0']) - P['x0']) * sstep(y, 448, 480), 0.62 * hw); b2 = np.minimum(a2 + (P['x1'] - P['x0']), 0.97 * hw)
        b2 = np.maximum(b2, a2 + 8); return (1 + (P['sx'] - 1) * tw(y)) * (1 + (np.interp(y, YS_K, KT) - 1) * sstep(np.abs(dx), a2, b2))
    return 1 + (P['sx'] - 1) * tw(y) + P['cheek'] * np.exp(-((y - P['yc']) / sig) ** 2) * (1 - sstep(y, P['yj0'], P['yj1'])) * sstep(np.abs(dx), a, b)
def fy0(y): return y + (P['sy'] - 1) * (y - P['cy']) * tw(y) + P['chin'] * sstep(y, 440, 545) * (1 - sstep(y, 565, 650))
YS = np.arange(-300, H + 300, 0.5)
# optional forehead compression (fore < 1): the slope above yf is reduced (smoothly) and integrated from the face centre, so the lens band is untouched
_sl = np.gradient(fy0(YS), YS) * (1 - (1 - P['fore']) * sstep(P['yf'] - YS, 0, P['fw']))
_c = int(np.searchsorted(YS, P['cy'])); FY = np.concatenate([P['cy'] - np.cumsum(_sl[:_c][::-1] * 0.5)[::-1], P['cy'] + np.cumsum(_sl[_c:] * 0.5) - _sl[_c] * 0.5])
FY = FY[:len(YS)]; FY = np.where(YS > P['y1'] + 5, YS, FY)
def fy(y): return np.interp(y, YS, FY)

# ---- target silhouette (round 4): src head half-width per row from the label map (skin / blush / ink / edge ring), target = two superellipse halves
YS_H = np.arange(100, 700, 1.0); HW_H = np.full(len(YS_H), 150.0); YS_K = YS_H; KT = np.ones(len(YS_H))
if 'tgt' in P:
    _lb = np.asarray(Image.open(src + '/base.region.png').convert('RGB'))[..., 0] // 16; _sk = np.isin(_lb, [7, 8, 9, 10, 13]); _hw = np.zeros(len(YS_H))
    for i, yy in enumerate(YS_H):
        xs = np.nonzero(_sk[int(yy), 250:780])[0]; _hw[i] = (xs.max() - xs.min()) / 2 if len(xs) > 20 else 0
    HW_H = ndi.gaussian_filter1d(np.where(_hw > 0, _hw, np.nan) if False else _hw, 2)
    T = P['tgt']   # dict: top, wy (widest row), bot, rx, nu, nl
    def target(yd):
        t = np.where(yd < T['wy'], (T['wy'] - yd) / (T['wy'] - T['top']), (yd - T['wy']) / (T['bot'] - T['wy'])); n = np.where(yd < T['wy'], T['nu'], T['nl']); t = np.clip(np.abs(t), 0, 1)
        return T['rx'] * np.clip(1 - t ** n, 0, 1) ** (1 / n)
    _y = YS_H; _yd = np.interp(_y, YS, FY); _bs = 1 + (P['sx'] - 1) * tw(_y); K = target(_yd) / np.maximum(HW_H * _bs, 1.0)
    # rows without a clear head edge (above the crown / at the neck) keep K = 1; the chin rows follow the target but fade out below `bot`
    K = np.clip(K, 0.55, 1.9); _v = np.nonzero(HW_H > 90)[0]; K[:_v[0]] = K[_v[0]]   # above the crown (rows without a head edge) hold the first valid K: a jump to 1 there made hair tips shoot out sideways (flat spikes at the crown corners)
    K = np.where(HW_H > 40, K, np.where(np.arange(len(K)) < _v[0], K, 1.0)); K = np.where(_yd > T['bot'] - 2, 1.0, K); fade = sstep(_y, T.get('f0', 525), T.get('f1', 565)); K = 1 + (K - 1) * (1 - fade)   # the hood collar starts at y ~ 560: it must not be pulled out
    KT = ndi.gaussian_filter1d(K, T.get('smooth', 5)); print('K(y) @ 200,260,320,400,440,480,520,540:', [round(float(np.interp(v, _y, KT)), 2) for v in (200, 260, 320, 400, 440, 480, 520, 540)])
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
    res = sharpen(np.dstack([np.clip(col, 0, 255), al]).astype(np.uint8)); return res, (x0, y0)
def sharpen(rgba, amt=None, sigma=1.1):
    """round 4 (free): the warp upsamples by ~1.12 and softens the line art (~12 %).  Alpha-normalised unsharp mask on the colour channels only (alpha untouched), amount `amt` (HP_SHARP, default 0.35, 0 = off);
    halo guard: the result is clamped to the min / max of the 3x3 neighbourhood of the warped colour so no light / dark ring appears next to an edge."""
    amt = float(os.environ.get('HP_SHARP', '0.35')) if amt is None else amt
    if amt <= 0: return rgba
    f = rgba.astype(np.float32); a = f[..., 3] / 255; m = a > 0.02
    w = ndi.gaussian_filter(a, sigma) + 1e-4; out = f.copy()
    for c in range(3):
        ch = f[..., c]; bl = ndi.gaussian_filter(ch * a, sigma) / w; v = ch + amt * (ch - bl)
        lo = ndi.minimum_filter(np.where(m, ch, 255), 3); hi = ndi.maximum_filter(np.where(m, ch, 0), 3); out[..., c] = np.where(m, np.clip(v, lo, hi), ch)
    return np.clip(out, 0, 255).astype(np.uint8)
def trim(rgba, off):
    ys, xs = np.nonzero(rgba[..., 3] > 0)
    if not len(xs): return rgba, off
    return rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1], (off[0] + int(xs.min()), off[1] + int(ys.min()))
def save(rgba, path, q=88, cap_kb=None):
    # P1: parts are capped at 55 KB (QA gate 60): lower the colour / alpha quality step by step until the file fits
    for qq, aq in ((q, 95), (80, 90), (72, 85), (64, 80), (56, 72)):
        Image.fromarray(rgba, 'RGBA').save(path, quality=qq, alpha_quality=aq, method=6)
        if cap_kb is None or os.path.getsize(path) / 1024 <= cap_kb: break

def mochi_finish(B, ob):
    """round 4 (free): (1) fur-like soft outline: short, thin, outward strokes in the outline colour along the head silhouette (the animals' heads end in fur, the human head ended in a hard line); (2) plump shading: a soft ambient-occlusion darkening toward the outline and a faint highlight on the cheeks / forehead (multiplicative on skin pixels, so the per-tone gradient map keeps working).
    Also builds the warped label map (nearest) and gives the fur strokes label 10 (skin edge ring) so they are recoloured per skin tone."""
    lb = np.asarray(Image.open(src + ('/base.nog.region.png' if _NOG else '/base.region.png')).convert('RGB')); lw, ol = warp(lb[:700, :, 0], (0, 0), label=True); lw = np.stack([lw] * 3, -1); L = lb.copy(); L[:700] = 0; L[ol[1]:ol[1] + lw.shape[0], ol[0]:ol[0] + lw.shape[1]] = lw; L[700:] = lb[700:]
    lab = L[..., 0] // 16; B = B.copy(); a = B[..., 3].astype(np.float32) / 255
    skin = np.isin(lab, [7, 9, 10]) & (a > 0.5)
    if os.environ.get('HP_SHADE', '1' if 'tgt' in P else '0') == '1':
        head = (a > 0.5); head[560:] = False; d = ndi.distance_transform_edt(head)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); f = 1 - float(os.environ.get('HP_AO', '0.07')) * np.exp(-d / 30.0)
        hl = lambda cx, cy, sx_, sy_, k: k * np.exp(-(((xx - cx) / sx_) ** 2 + ((yy - cy) / sy_) ** 2))
        cxh = P['cx']; f = f * (1 + hl(cxh - 150, 470, 70, 45, 0.035) + hl(cxh + 150, 470, 70, 45, 0.035) + hl(cxh, 285, 110, 60, 0.025))
        for c in range(3): ch = B[..., c].astype(np.float32); B[..., c] = np.where(skin, np.clip(ch * f, 0, 255), ch).astype(np.uint8)
    if os.environ.get('HP_FUZZ', '1' if 'tgt' in P else '0') == '1':
        rng = np.random.default_rng(1234); head = (a > 0.5) & np.isin(lab, [9, 10, 7]); head[548:] = False
        er = ndi.binary_erosion(head, iterations=1); ring = head & ~er; ys, xs = np.nonzero(ring)
        ab = ndi.gaussian_filter(a, 3.0); gy, gx = np.gradient(ab)
        prob = float(os.environ.get('HP_FUZZ_P', '0.34')); out = B.astype(np.float32); lout = L.copy()
        for y, x in zip(ys, xs):
            if rng.random() > prob: continue
            nx, ny = -gx[y, x], -gy[y, x]; nn = np.hypot(nx, ny)
            if nn < 1e-4: continue
            ang = np.arctan2(ny, nx) + rng.uniform(-0.6, 0.6); ln = rng.uniform(4, 10); a0 = rng.uniform(0.5, 0.9); drift = rng.uniform(-0.07, 0.07) + 0.025   # slight downward droop
            col = B[y, x, :3].astype(np.float32); px, py = float(x), float(y)
            for st in range(int(ln)):
                px += np.cos(ang); py += np.sin(ang); ang += drift; al = a0 * (1 - st / ln) ** 1.3
                ix, iy = int(np.floor(px)), int(np.floor(py)); fx, fy_ = px - ix, py - iy
                for ddx, ddy, w in ((0, 0, (1 - fx) * (1 - fy_)), (1, 0, fx * (1 - fy_)), (0, 1, (1 - fx) * fy_), (1, 1, fx * fy_)):
                    X, Y = ix + ddx, iy + ddy
                    if 0 <= X < W and 0 <= Y < H and a[Y, X] < 0.5:
                        v = al * w * 1.6
                        if v > out[Y, X, 3] / 255: out[Y, X, :3] = col; out[Y, X, 3] = min(255, v * 255); lout[Y, X] = 160
        B = np.clip(out, 0, 255).astype(np.uint8); L = lout
    return B, L
os.makedirs(out + '/parts', exist_ok=True)
cat = json.load(open(src + '/catalog.json')); gm = json.load(open(src + '/glasses.meta.json'))
# base + label map (full canvas; only rows < y1 change, the rest is copied)
_NOG = os.environ.get('HP_BASE') == 'nog'   # round 4: healed base without the baked-in sunglasses (hparts-glasses-heal.py) -> the glasses sprite can be resized / moved
b = np.asarray(Image.open(src + ('/base.nog.webp' if _NOG else '/base.webp')).convert('RGBA')); wb, ob = warp(b[:700], (0, 0)); B = b.copy(); B[:700] = 0
B[ob[1]:ob[1] + wb.shape[0], ob[0]:ob[0] + wb.shape[1]] = wb; B[700:] = b[700:]
# rows 650..700 are identity (t = 0) so the seam is invisible; the warped crop covers the whole head
B, L_ = mochi_finish(B, ob)  # round 4: fur-like outline + plump shading (no-op with HP_FUZZ=0 HP_SHADE=0)
save(B, out + '/base.webp', 92)
L = L_
Image.fromarray(L).save(out + '/base.region.png', optimize=True)
g = np.asarray(Image.open(src + '/glasses.webp').convert('RGBA'))
GL_PATTERNS = P.get('glp') or {'A': '0.9', 'B': '1.0', 'C': '1.15,0,-6', 'D': '1.3,0,-22', 'E': '1.15,0,-4,24,2'}   # round 4 glasses patterns: lens scale (on top of the head scale), dx, dy, extra lens gap, extra rim px
def gl_make(spec):
    # glasses pattern: HP_GL="scale,dx,dy,gap,rim" (scale of the lens diameter on top of the head scale sx, dx / dy canvas px after the warp, gap = extra px between the lenses (bridge stretched), rim = extra rim px).  Similarity placement (NOT the head warp): the lenses stay exactly round and symmetric.
    gs_, gdx, gdy, ggap, grim = [float(v) for v in (spec.split(',') + ['0', '0', '0', '0'])[:5]]
    ga = g.astype(np.float32).copy(); a_ = ga[..., 3:4] / 255
    if grim:   # thicker / thinner rim: grow the alpha of the non-dark (gold) pixels outward, colour from the nearest gold pixel
        gold = (ga[..., 3] > 128) & (ga[..., :3].mean(-1) > 110); idx_ = ndi.distance_transform_edt(~gold, return_distances=False, return_indices=True)
        grown = ndi.distance_transform_edt(~gold) <= grim; near = ga[idx_[0], idx_[1]]; newp = grown & (ga[..., 3] < 128)
        ga[newp, :3] = near[newp, :3]; ga[newp, 3] = 255; a_ = ga[..., 3:4] / 255
    if ggap:   # wider / narrower lens spacing: stretch the bridge strip (between the lenses), lens halves move apart
        gw0 = ga.shape[1]; c = gw0 // 2; s0, s1 = c - 16, c + 16; strip = ga[:, s0:s1]; ns = int(round((s1 - s0) + ggap))
        strip2 = np.asarray(Image.fromarray(strip.astype(np.uint8), 'RGBA').resize((ns, ga.shape[0]), Image.BICUBIC), np.float32)
        ga = np.concatenate([ga[:, :s0], strip2, ga[:, s1:]], 1); a_ = ga[..., 3:4] / 255
    pm = np.concatenate([ga[..., :3] * a_, ga[..., 3:4]], -1); sc = P['sx'] * gs_; h0, w0 = ga.shape[:2]; nw, nh = int(round(w0 * sc)), int(round(h0 * sc))
    big = np.stack([np.asarray(Image.fromarray(pm[..., c_]).resize((nw, nh), Image.LANCZOS)) for c_ in range(4)], -1); al_ = np.clip(big[..., 3:4], 0, 255)
    col_ = np.where(al_ > 1, big[..., :3] / np.maximum(al_ / 255, 1e-3), 0); gw = np.dstack([np.clip(col_, 0, 255), al_]).astype(np.uint8)
    c0 = (gm['offset'][0] + gm['size'][0] / 2, gm['offset'][1] + gm['size'][1] / 2); cx_, cy_ = F(np.array([c0[0]]), np.array([c0[1]]))
    og = (int(round(float(cx_[0]) - nw / 2 + gdx)), int(round(float(cy_[0]) - nh / 2 + gdy))); gw = sharpen(gw, 0.2)

    return gw, og
if os.environ.get('HP_GL'): gw, og = gl_make(os.environ['HP_GL'])
else: gw, og = trim(*warp(g, tuple(gm['offset'])))
save(gw, out + '/glasses.webp', 92)
json.dump({'offset': list(og), 'size': [gw.shape[1], gw.shape[0]]}, open(out + '/glasses.meta.json', 'w'))
GLP = {}
if os.environ.get('HP_PATTERNS') == '1':
    for k_, sp_ in GL_PATTERNS.items():
        gp, op = gl_make(sp_); save(gp, f'{out}/glasses-{k_}.webp', 92); json.dump({'offset': list(op), 'size': [gp.shape[1], gp.shape[0]]}, open(f'{out}/glasses-{k_}.meta.json', 'w')); GLP[k_] = {'file': f'glasses-{k_}.webp', 'meta': f'glasses-{k_}.meta.json', 'spec': sp_}
ncat = json.loads(json.dumps(cat)); ncat['note'] = 'E1 round 3 puffy-head bake (hparts-puffy.py), params in "warp"'
ncat['earScale'] = P.get('earScale', 1.0); ncat['warp'] = P; ncat['contour'] = P.get('cid', os.environ.get('HP_CONTOUR', 'round'))
if GLP: ncat['glasses'] = {'default': os.environ.get('HP_GL_DEFAULT', P.get('gld', 'C')), 'patterns': GLP, 'note': 'round 4: spec.glasses = A..E picks glasses-<id>.webp + meta (same base, pure similarity placement of the sprite); absent = default (= glasses.webp)'}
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
