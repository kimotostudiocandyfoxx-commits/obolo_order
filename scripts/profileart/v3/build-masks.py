# Region masks of a v3 body (neutral robe) in its own UV space, from the 3D position of every texel + its colour; same region ids as the 2D default avatars (profile-default/<a>.region.png):
# A = robe, trim, boot (cuffs, laces, sole line); B = ear inside, forehead, cheek; C = blush (empty: the blush is a face mark), tail. Soft edges, opaque RGB PNG.
#   python3 build-masks.py <animal> <unrigged body.glb> <outdir> [preview.png]
# The albedo is only READ. The robe's source chroma is written as 0 = "neutral cloth": the shader then gives the tint's own chroma / hue (no amplified noise of a grey).
import sys, json, os, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *; from scipy.spatial import cKDTree; from scipy.ndimage import binary_dilation, gaussian_filter, distance_transform_edt
A, SRC, OUT = sys.argv[1:4]; g = read(SRC); P, U, I = g['P'], g['U'], g['I']; S = 1024; im = Image.open(io.BytesIO(g['img'])).convert('RGB'); T = np.asarray(im.resize((S, S), 3) if im.size[0] != S else im).astype(float)
# ---- texel -> surface point / normal
pos = np.zeros((S, S, 3)); nrm = np.zeros((S, S, 3)); cov = np.zeros((S, S), bool); FN = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); FN /= np.maximum(1e-12, np.linalg.norm(FN, axis=1))[:, None]
for t, f in enumerate(I):
    q = U[f] * S - .5; x0, y0 = np.floor(q.min(0) - .6).astype(int); x1, y1 = np.ceil(q.max(0) + .6).astype(int); X, Y = np.meshgrid(np.arange(max(0, x0), min(S, x1 + 1)), np.arange(max(0, y0), min(S, y1 + 1)))
    if not X.size: continue
    a, b, c = q; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-9: continue
    l1 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d; l2 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d; l3 = 1 - l1 - l2; e = -.35; m = (l1 > e) & (l2 > e) & (l3 > e)
    if not m.any(): continue
    l = np.clip(np.stack([l1[m], l2[m], l3[m]], 1), 0, 1); l /= l.sum(1)[:, None]; pos[Y[m], X[m]] = l @ P[f]; nrm[Y[m], X[m]] = FN[t]; cov[Y[m], X[m]] = 1
ty, tx = np.where(cov); p = pos[cov]; n = nrm[cov]; c = T[cov]; R, G, B = c.T; lum = c @ [.3, .59, .11]; rb = R - B; tree = cKDTree(p)
x, y, z = p.T; ax = np.abs(x)
# ---- arm frame (A pose): shoulder -> paw tip, as in rig/armfit.mjs
paw = [];
for sg in (1, -1): k = (sg * P[:, 0] > .15) & (P[:, 1] > .33) & (P[:, 1] < .62) & (np.abs(P[:, 2]) < .25); q = P[k]; q = q[np.argsort(-sg * q[:, 0])][:max(8, int(.02 * k.sum()))]; paw.append(np.abs(q.mean(0)) * [1, 1, 0] + [0, 0, q[:, 2].mean()])
tip = np.mean(paw, 0); sh = np.array([.165, .63, tip[2]]); ad = (tip - sh) / np.linalg.norm(tip - sh); rel = np.stack([ax, y, z], 1) - sh; s = rel @ ad; dr = np.linalg.norm(rel - s[:, None] * ad, axis=1); arm = (ax > .15) & (dr < .12) & (y < .62)
# chin: going down the middle of the face the surface drops back to the neck; the robe never reaches above it
mid = ax < .012; prof = [(yy, z[mid & (np.abs(y - yy) < .003)].max() if (mid & (np.abs(y - yy) < .003)).any() else -1) for yy in np.arange(.80, .58, -.004)]; zf = max(v for _, v in prof); chin = next(yy for yy, v in prof if v < zf - .055 and yy < .74) + .004
# ---- colours
cool = (rb < 11) & (G - R > -8); tan = (rb > 24) & (rb < 92) & (lum > 150) & (lum < 236) & (R - G > 6) & (R - G < 52); cream = (lum > 215) & (rb >= 9) & (rb < 75); dark = (lum < 112) & (np.abs(rb) < 50); body = (y > .185) & (y < chin)
NB = tree.query_ball_point(p, .010, return_length=True, workers=2)
def dens(m): o = np.zeros(len(p)); i = np.where(m)[0]; t = cKDTree(p[i]); o[:] = t.query_ball_point(p, .010, return_length=True, workers=2); return o / np.maximum(1, NB)
fur_rb = {'dog': 62, 'deer': 62, 'hamster': 62}.get(A, 92); core0 = body & tan & (rb < fur_rb) & (rb > (38 if A == 'sheep' else 0)); core = core0 & (dens(core0) > .36)
# the pearl clasp: the landmark of the front (the V of the neck above it, the tassels below)
gm = (ax < .035) & (z > .05) & (y < chin - .03) & (y > chin - .13) & (R - G > 32) & (R - B < 75) & (R > 190); yc = float(np.median(y[gm]))
# cuff end along the arm: from the middle of the lattice outwards until it no longer fills the sleeve's outer side
ts = np.arange(.12, .30, .005); fr = np.array([core[k].mean() if (k := arm & (np.abs(s - t) < .004) & (dr > .03)).sum() > 30 else 0 for t in ts]); i = int(np.argmax(fr)); 
while i + 1 < len(ts) and fr[i + 1] > .55 * fr.max(): i += 1
cuff = ts[i] + .012; rs_ = np.median(dr[arm & core & (np.abs(s - cuff + .02) < .01)])
white = cool & (np.abs(rb) < 11) & (lum > 120)
hand = arm & (dr < .075) & (s < np.linalg.norm(tip - sh) + .03) & ((s > cuff) | ((s > cuff - .035) & (dr < rs_ - .012) & ~(white & (lum > 185)))); core &= ~hand
# tail: fur beyond the robe's back surface
tail = np.zeros(len(p), bool); last = -.13
if A not in ('koala', 'fox', 'dog', 'cat'):
    for yy in np.arange(.50, .0, -.01):
        row = np.abs(y - yy) < .006; rk = row & (ax > .095) & (ax < .125) & (z < 0) & cool & (lum > 150); zb = np.percentile(z[rk], 4) if yy > .22 and rk.sum() > 15 else last; last = zb; tail |= row & (ax < .1) & (z < zb - .004)
    tail &= ~white | (y < .19); sel = np.where((ax < .11) & (z < -.08) & (y < .5))[0]; t = cKDTree(p[sel]); f = tail[sel].astype(float)
    for _ in range(3): _, ii = t.query(p[sel], k=40); f = (f[ii].mean(1) > .5).astype(float)
    tail[sel] = f > .5
# the opening between the two front trims (shirt, trousers, wool), row by row
op = np.full(len(p), .02); e = .02
for yy in np.arange(.50, .17, -.006):
    row = np.abs(y - yy) < .0035; k = row & core & (z > .07) & (ax < .12)
    if k.sum() > 6: e = np.percentile(ax[k], 4)
    op[row] = e
inside = (ax < op - .004) & (y < yc - .09) & ~core & (z > -.05); below = (y < .24) & (lum < 150)
tassel = (ax < .085) & (y > yc - .115) & (y < yc + .03) & (z > .05) & (rb > 15)
neck = (ax < .018 + .87 * (y - yc - .028)) & (y > yc + .02) & (rb > 6) & (z > -.03)
if A in ('wolf', 'koala'): neck |= (ax < .018 + .87 * (y - yc - .028)) & (y > yc + .02) & (B - R > 12)
dt = cKDTree(p[core]).query(p, k=1)[0]; edge = body & cream & (dt < .012) & ~hand & ~tail & ~neck & ~tassel
# ---- labels: in the body zone everything that is not something else is robe cloth (also its dark folds)
lab = np.zeros(len(p), int); lab[body] = 1; lab[core | edge] = 2; lab[(inside & ~white) | (below & (dt > .012)) | neck | hand | tail | tassel] = 0
lab[(inside & dark)] = 0; lab[(y > chin - .014) & (n[:, 1] < -.25)] = 0
low = y <= .185; cu = low & (rb < 15) & (lum > 120) & (lum < 250) & ~tail & (z > -.13); lab[low] = 0; lab[cu & (dens(cu) > .3)] = 3
if A == 'hamster': lab[(y < .15) & (y > .04) & (rb > 48) & (lum > 120) & (z > 0)] = 3
keep0 = tassel | neck | hand | tail
# ---- vote: every open texel, then two smoothing rounds, neighbours on the same side of the surface only
def vote(lb, sel, k):
    return np.concatenate([vote1(lb, q, k) for q in np.array_split(sel, max(1, len(sel) // 60000))])
def vote1(lb, sel, k):
    dd, ii = tree.query(p[sel], k=k); same = (n[ii] * n[sel][:, None]).sum(-1) > .2; w = same / (dd + .002); dc = np.abs(lum[ii] - lum[sel][:, None]) ; w = w * np.exp(-dc / 60); o = np.zeros((len(ii), 9)); L = lb[ii]
    for r in range(9): o[:, r] = (w * (L == r)).sum(1)
    return o
for it in range(2): sel = np.where((body | low) & ~keep0)[0]; o = vote(lab, sel, 20); lab[sel] = o.argmax(1)
# ---- head marks that live in the fur
H = y > chin; hs = {}
if A == 'wolf': hs[4] = H & (y > .84) & (rb > 52) & (R > G + 14) & (lum > 95) & (z > -.02)
if A == 'dog': hs[4] = H & (y > .82) & (R - G > 78) & (B > G - 22)
if A == 'cat': hs[4] = H & (y > .8) & (R - G > 14) & (B - G > 18); hs[5] = H & (B - R > -4) & (G < R + 3) & (lum < 226) & (ax < .13) & (y > .82) & (z > -.4) ; hs[6] = H & (B - R > -4) & (lum < 226) & (ax >= .09) & (y < .86)
if A == 'rabbit': hs[4] = H & (y > .8) & (R - G > 48) & (lum > 120)
if A == 'hamster': hs[4] = H & (y > .77) & (ax > .1) & (lum > 205) & (n[:, 2] > .15)
if A == 'koala': hs[4] = H & (y > .7) & (R - G > 9) & (B - G > -6) & (lum > 150) & (ax > .185) & (n[:, 2] > .05) & (y < .93)
if A == 'deer': hs[4] = H & (y > .78) & (G > R + 2) & (ax > .12); hs[5] = H & (lum > 196) & (ax < .15) & (y > .835) & (y < .93); hs[6] = H & (lum > 190) & (ax > .1) & (y > .715) & (y < .86) & (n[:, 1] > -.2) & (dt > 0)
if A == 'sheep': hs[4] = H & (R - G > 62) & (lum > 130) & (ax > .17) & (y < .9)
if A == 'fox': hs[4] = H & (B - R > 22) & (y > .76)
for k, m in hs.items(): lab[m] = k
if A == 'cat': lab[tail & (B - R > -2) & (lum < 232)] = 8
if hs: sel = np.where(H)[0]; o = vote(lab, sel, 10); o[:, 0] *= 1.0; lab[sel] = o.argmax(1)
if A == 'deer':  # spots only: the cream muzzle and brows are not spots -> small blobs
    for k in (5, 6):
        ii = np.where(lab == k)[0]
        if len(ii):
            tr = cKDTree(p[ii]); big = tr.query_ball_point(p[ii], .02, return_length=True); al = tree.query_ball_point(p[ii], .02, return_length=True); lab[ii[big / al > .42]] = 0
# ---- maps
def plane(k): m = np.zeros((S, S)); m[ty, tx] = (lab == k); return m
ci = distance_transform_edt(~cov, return_distances=False, return_indices=True); out = {k: gaussian_filter(plane(k)[ci[0], ci[1]], .8) for k in (1, 2, 3, 4, 5, 6, 8)}; MS = 1024
def save(name, ks): a = np.stack([out.get(k, np.zeros((S, S))) for k in ks], -1); Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype('uint8')).save(f'{OUT}/{A}.{name}.png', optimize=True)
os.makedirs(OUT, exist_ok=True); save('maskA', (1, 2, 3)); save('maskB', (4, 5, 6)); save('maskC', (7, 8, 9))
def oklab(c):
    c = c / 255; c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); l, m, s_ = np.cbrt(c @ np.array([[.4122214708, .2119034982, .0883024619], [.5363325363, .6806995451, .2817188376], [.0514459929, .1073969566, .6299787005]])).T
    return np.stack([.2104542553 * l + .793617785 * m - .0040720468 * s_, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s_, .0259040371 * l + .7827717662 * m - .808675766 * s_], 1)
st = {}; names = {1: 'robe', 2: 'trim', 3: 'boot', 4: 'ear', 5: 'forehead', 6: 'cheek', 8: 'tail'}
for k, nm in names.items():
    m = lab == k
    if m.sum() < 25: continue
    o = oklab(c[m]); v = o[:, 0] > np.percentile(o[:, 0], 50) - .28; o = o[v].mean(0); C = float(np.hypot(o[1], o[2])); st[nm] = dict(L=round(float(o[0]), 4), C=0 if k in (1, 3) else round(C, 4), h=round(float(np.degrees(np.arctan2(o[2], o[1])) % 360), 2), texels=int(m.sum()))
json.dump(dict(animal=A, v3=1, atlas=[S, S], maskSize=MS, outline=dict(lo=.5, hi=.36), stats=st), open(f'{OUT}/{A}.stats.json', 'w'), indent=1); print(A, 'cuff', round(float(cuff), 3), 'chin', round(float(chin), 3), 'clasp', round(yc, 3), {k: (v['L'], v['C'], v['texels']) for k, v in st.items()})
if len(sys.argv) > 4:  # label colours as a texture on the same mesh
    CL = np.array([[90, 90, 90], [230, 60, 60], [255, 215, 40], [50, 210, 255], [255, 110, 255], [255, 255, 255], [110, 255, 110], [0, 0, 0], [150, 110, 255]]); L = np.zeros((S, S), int); L[ty, tx] = lab; L = L[ci[0], ci[1]]; v = CL[L] * .72 + T.mean(-1, keepdims=True) * .28; b = io.BytesIO(); Image.fromarray(np.clip(v, 0, 255).astype('uint8')).save(b, 'PNG'); write(sys.argv[4], P, g['N'], U, I, b.getvalue(), 'image/png')
