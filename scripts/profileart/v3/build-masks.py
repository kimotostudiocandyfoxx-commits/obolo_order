# Region masks of a v3 body (neutral robe) in its own UV space, from the 3D position of every texel + its colour; same region ids as the 2D default avatars (profile-default/<a>.region.png):
# A = robe, trim, boot (cuffs, laces, sole line); B = ear inside, forehead, cheek; C = blush (empty: the blush is a face mark), tail. Soft edges, opaque RGB PNG.
#   python3 build-masks.py <animal> <unrigged body.glb> <outdir> [preview.png]
# The albedo is only READ. The robe's source chroma is written as 0 = "neutral cloth": the shader then gives the tint's own chroma / hue (no amplified noise of a grey).
import sys, json, os, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *; from scipy.spatial import cKDTree; from scipy.ndimage import binary_dilation, binary_opening, gaussian_filter, distance_transform_edt
A, SRC, OUT = sys.argv[1:4]; g = read(SRC); P, U, I = g['P'], g['U'], g['I']; im = Image.open(io.BytesIO(g['img'])).convert('RGB'); SW, SH = im.size; T = np.asarray(im).astype(float); GR = g['j']['materials'][0].get('extras', {}).get('graft')
# ---- texel -> surface point / normal
pos = np.zeros((SH, SW, 3)); nrm = np.zeros((SH, SW, 3)); cov = np.zeros((SH, SW), bool); gr = np.zeros((SH, SW), bool); FN = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); FN /= np.maximum(1e-12, np.linalg.norm(FN, axis=1))[:, None]
for t, f in enumerate(I):
    q = U[f] * [SW, SH] - .5; x0, y0 = np.floor(q.min(0) - .6).astype(int); x1, y1 = np.ceil(q.max(0) + .6).astype(int); X, Y = np.meshgrid(np.arange(max(0, x0), min(SW, x1 + 1)), np.arange(max(0, y0), min(SH, y1 + 1)))
    if not X.size: continue
    a, b, c = q; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-9: continue
    l1 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d; l2 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d; l3 = 1 - l1 - l2; e = -.35; m = (l1 > e) & (l2 > e) & (l3 > e)
    ins = (l1 > -1e-3) & (l2 > -1e-3) & (l3 > -1e-3); m &= ins | ~cov[Y, X]  # the margin outside a triangle only fills texels no other triangle owns (it must never overwrite a neighbour's position)
    if not m.any(): continue
    l = np.clip(np.stack([l1[m], l2[m], l3[m]], 1), 0, 1); l /= l.sum(1)[:, None]; pos[Y[m], X[m]] = l @ P[f]; nrm[Y[m], X[m]] = FN[t]; cov[Y[m], X[m]] = 1; gr[Y[m], X[m]] = GR is not None and f[0] >= GR['v0']
ty, tx = np.where(cov); p = pos[cov]; n = nrm[cov]; c = T[cov]; GT = gr[cov]; R, G, B = c.T; lum = c @ [.3, .59, .11]; rb = R - B; tree = cKDTree(p)
x, y, z = p.T; ax = np.abs(x)
# ---- arm frame (A pose): shoulder -> paw tip, as in rig/armfit.mjs
paw = [];
for sg in (1, -1): k = (np.arange(len(P)) < (GR['v0'] if GR else 1e9)) & (sg * P[:, 0] > .15) & (P[:, 1] > .33) & (P[:, 1] < .62) & (np.abs(P[:, 2]) < .25); q = P[k]; q = q[np.argsort(-sg * q[:, 0])][:max(8, int(.02 * k.sum()))]; paw.append(np.abs(q.mean(0)) * [1, 1, 0] + [0, 0, q[:, 2].mean()])
tip = np.mean(paw, 0); sh = np.array([.10, .585, tip[2]]); ad = (tip - sh) / np.linalg.norm(tip - sh); rel = np.stack([ax, y, z], 1) - sh; s = rel @ ad; dr = np.linalg.norm(rel - s[:, None] * ad, axis=1); arm = (ax > .125) & (dr < .10) & (y < .60) & ~((ax < .165) & (y < .36))
# chin: going down the middle of the face the surface drops back to the neck; the robe never reaches above it
mid = ax < .012; prof = [(yy, z[mid & (np.abs(y - yy) < .003)].max() if (mid & (np.abs(y - yy) < .003)).any() else -1) for yy in np.arange(.80, .58, -.004)]; zf = max(v for _, v in prof); chin = next(yy for yy, v in prof if v < zf - .055 and yy < .74) + .004
# ---- colours
cool = (rb < 11) & (G - R > -8); tan = (rb > 24) & (rb < 92) & (lum > 150) & (lum < 236) & (R - G > 6) & (R - G < 52); cream = (lum > 215) & (rb >= 9) & (rb < 75); dark = (lum < 112) & (np.abs(rb) < 50); body = (y > .185) & (y < chin)
NB = tree.query_ball_point(p, .010, return_length=True, workers=2)
def dens(m): o = np.zeros(len(p)); i = np.where(m)[0]; t = cKDTree(p[i]); o[:] = t.query_ball_point(p, .010, return_length=True, workers=2); return o / np.maximum(1, NB)
fur_rb = {'dog': 86, 'deer': 82, 'hamster': 90}.get(A, 92); core0 = body & tan & (rb < fur_rb) & (rb > (38 if A == 'sheep' else 0)); core = core0 & (dens(core0) > .36)
# the pearl clasp: the landmark of the front (the V of the neck above it, the tassels below)
gm = (ax < .035) & (z > .05) & (y < chin - .03) & (y > chin - .13) & (R - G > 32) & (R - B < 75) & (R > 190); yc = float(np.median(y[gm]))
core &= ~((y > .30) & (((y < yc + .01) & (ax > .105 - .16 * np.clip(y - .30, 0, .25))) | ((y < yc - .03) & (z < -.04))) & ~(arm & (s > .135)))  # no trim under the arms: the tan there is fold shading
# the cuff: its rim is a slanted circle round the arm. Per side, the end of the tan lattice by angle round the arm axis, as a robust a + b cos + c sin fit (and the lattice radius the same way); the paw = outward facing surface past the rim or inside the sleeve
white = cool & (np.abs(rb) < 11) & (lum > 120); e1 = np.cross(ad, [0, 0, 1.]); e1 /= np.linalg.norm(e1); e2 = np.cross(ad, e1); rx = rel - s[:, None] * ad; th = np.arctan2(rx @ e2, rx @ e1); nn = n * np.stack([np.sign(x), 0 * x + 1, 0 * x + 1], 1); outw = (nn * rx).sum(1) / np.maximum(dr, 1e-6) > -.15
hand = np.zeros(len(p), bool); cuffs = []
for sg in (1, -1):
    k = arm & ~GT & (sg * x > 0) & core & (s > .12) & (dr > .03) & outw; F = lambda t: np.stack([0 * t + 1, np.cos(t), np.sin(t)], 1); bn = np.floor((th + np.pi) / (2 * np.pi) * 36).astype(int); Q = []
    for b_ in range(36):
        q = k & (bn == b_)
        if q.sum() < 25: continue
        h_, ed = np.histogram(s[q], np.arange(.12, .34, .004)); h_ = np.convolve(h_, [.25, .5, .25], 'same'); i_ = int(np.argmax(h_[:32])); e_ = i_;
        while e_ + 1 < len(h_) and h_[e_ + 1] > .3 * h_[i_]: e_ += 1
        u_ = q & (np.abs(s - ed[e_]) < .03); Q.append((-np.pi + (b_ + .5) / 36 * 2 * np.pi, ed[e_] + .004, np.median(dr[u_])))
    Q = np.array(Q); w_ = np.ones(len(Q))
    for _ in range(12): M = F(Q[:, 0]) * w_[:, None]; c0 = np.linalg.lstsq(M, Q[:, 1] * w_, rcond=None)[0]; r_ = np.abs(F(Q[:, 0]) @ c0 - Q[:, 1]); w_ = 1 / np.sqrt(1 + (r_ / .006) ** 2)
    M = F(Q[:, 0]) * w_[:, None]; c1 = np.linalg.lstsq(M, Q[:, 2] * w_, rcond=None)[0]; f_ = F(th); se = f_ @ c0; re = f_ @ c1; cuffs.append([len(Q), *np.round([*c0, *c1, np.median(r_)], 3)])
    core &= ~(arm & (sg * x > 0) & (s < se - .06) & (y < yc + .03)); hand |= arm & (sg * x > 0) & ((s > se + (-.008 if A == 'sheep' else .008)) | (outw & (s > se - .05) & (dr < re - (.003 if A == 'sheep' else .011))))
if os.environ.get('DBG'): print('cuff fits', cuffs)
q = np.where(arm & outw & ~hand & (s > cuffs[0][1] - .05))[0]; _, ii = tree.query(p[q], k=90, workers=2); hand[q] = hand[ii].mean(1) > .5; cuff = cuffs[0][1]; core &= ~hand
# tail: fur beyond the robe's back surface
# short tails that belong to the body: what stands out of the robe's straight back line (z at height y, measured in the side view), inside the tail's own width / height
TL = {'rabbit': (.38, -.105, .235, .056, .262, .40), 'deer': (.30, -.125, -.222, .050, .298, .47), 'sheep': (.325, -.122, -.27, .056, .315, .47), 'hamster': (.276, -.158, -.25, .039, .198, .29)}; tail = np.zeros(len(p), bool)
if A in TL and GR is None: y0, z0, sl, rw, ya, yb = TL[A]; dep = z0 - abs(sl) * (y0 - y) + 1.2 * x * x - z; tail = (ax < rw) & (y > ya) & (y < yb) & ((dep > .012) | ((dep > -.003) & ((rb > (60 if A == 'hamster' else 22)) | ((lum < 165) & (rb > 12) & (A != 'hamster'))))) & (z < 0)
# the opening between the two front trims (shirt, trousers, wool), row by row
op = np.full(len(p), .02); e = .02
for yy in np.arange(.50, .17, -.006):
    row = np.abs(y - yy) < .0035; k = row & core & (z > .07) & (ax < .12)
    if k.sum() > 6: e = np.percentile(ax[k], 4)
    op[row] = e
inside = (ax < op - .004) & (y < yc - .035) & ~core & (z > -.05); inside |= (A == 'sheep') & (z > -.05) & (y < .495) & (y > .3) & (ax < .034 * np.clip((.50 - y) / .15, 0, 1)); below = (y < .24) & (lum < 150)
box = (ax < .085) & (y > yc - .125) & (y < yc - .012) & (z > .05); gold = box & (rb > max(50, .68 * np.percentile(rb[box], 92))) & (lum > 110); gi = np.where(gold)[0]; bi = np.where(box)[0]; tassel = np.zeros(len(p), bool); tassel[bi] = cKDTree(p[gi]).query_ball_point(p[bi], .012, return_length=True) > .24 * np.array(cKDTree(p[bi]).query_ball_point(p[bi], .012, return_length=True)); tassel &= rb > 20; core &= ~tassel  # the gold of the cords only, not the lattice or the cloth beside it
neck = (ax < .018 + .87 * (y - yc - .028)) & (y > yc + .02) & (rb > 6) & (z > -.03)
if A in ('wolf', 'koala'): neck |= (ax < .018 + .87 * (y - yc - .028)) & (y > yc + .02) & (B - R > 12)
if A in ('dog', 'deer', 'hamster'): neck |= (y > yc + .03) & (ax < .10) & (rb > 50) & (dens(core0) < .5) & ~core & (z > -.05)  # coloured throat fur that runs under the hood
dt = cKDTree(p[core]).query(p, k=1)[0]; edge = body & cream & (dt < .012) & ~hand & ~tail & ~neck & ~tassel
tail |= GT; core &= ~GT; edge &= ~GT; inside &= ~GT; below &= ~GT; tassel &= ~GT; neck &= ~GT
# ---- labels: in the body zone everything that is not something else is robe cloth (also its dark folds)
lab = np.zeros(len(p), int); lab[body] = 1; lab[core | edge] = 2; lab[(inside & (~white | (A == 'sheep'))) | (below & (dt > .012)) | neck | hand | tail | tassel] = 0
lab[(inside & dark)] = 0; lab[(y > chin - .014) & (n[:, 1] < -.25)] = 0
low = y <= .185; lab[low] = 0; rs = rb.copy(); li = np.where((y < .2) & ~GT)[0]; rs[li] = np.median(rb[tree.query(p[li], k=40, workers=2)[1]], 1); bt = (y > .105) & (y < .178) & ~GT & ~tail & (lum > 170); cr = np.percentile(rs[(y > .05) & (y < .10) & ~GT & (lum > 200)], 50)
h_ = [np.median(rs[bt & (np.abs(y - t) < .004)]) if (bt & (np.abs(y - t) < .004)).sum() > 40 else 99 for t in np.arange(.108, .176, .004)]; cg = min(h_); cuY = .108 + .004 * int(np.argmin(h_)); cu = low & (rs < cg + .45 * (cr - cg)) & (lum > 130) & ~tail & ~GT & (np.abs(y - cuY) < .032) & (z > -.13); lab[cu & (dens(cu) > .3)] = 3
gemz = (np.hypot(x, y - yc) < .027) & (z > .05) & ((rb > 18) | (np.hypot(x, y - yc) < .021)); lab[gemz] = 0; keep0 = tassel | neck | hand | tail | gemz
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
if A == 'cat': hs[4] = H & (y > .8) & (R - G > 14) & (B - G > 18); st_ = H & (B - R > -11) & (lum < 236) & (lum > 120); hs[5] = st_ & (ax < .078) & (y > .8); hs[6] = st_ & (ax >= .09) & (y < .86)
if A == 'rabbit': hs[4] = H & (y > .8) & (R - G > 48) & (lum > 120)
if A == 'hamster': hs[4] = H & (y > .815 + .25 * np.clip(.165 - ax, 0, .1)) & (ax > .11) & (lum > 205) & (n[:, 2] > .15)
if A == 'koala': hs[4] = H & (y > .7) & (R - G > 9) & (B - G > -6) & (lum > 150) & (ax > .185) & (n[:, 2] > .05) & (y < .93)
if A == 'deer': hs[4] = H & (y > .78) & (G > R + 2) & (ax > .12); hs[5] = H & (lum > 196) & (ax < .15) & (y > .835) & (y < .93); hs[6] = H & (lum > 190) & (ax > .1) & (y > .715) & (y < .86) & (n[:, 1] > -.2) & (dt > 0)
if A == 'sheep': hs[4] = H & (R - G > 62) & (lum > 130) & (ax > .17) & (y < .9)
if A == 'fox': hs[4] = H & (B - R > 22) & (y > .76)
for k, m in hs.items(): lab[m] = k
if A == 'cat': lab[tail & (B - R > -11) & (lum < 236) & (lum > 120)] = 8
if A == 'fox': lab[GT & (B - R > 20)] = 8
if hs: sel = np.where(H)[0]; o = vote(lab, sel, 10); o[:, 0] *= 1.0; lab[sel] = o.argmax(1)
if A == 'deer':  # spots only: the cream muzzle and brows are not spots -> small blobs
    for k in (5, 6):
        ii = np.where(lab == k)[0]
        if len(ii):
            tr = cKDTree(p[ii]); big = tr.query_ball_point(p[ii], .02, return_length=True); al = tree.query_ball_point(p[ii], .02, return_length=True); lab[ii[big / al > .42]] = 0
# ---- maps
def plane(k): m = np.zeros((SH, SW)); m[ty, tx] = (lab == k); return m
ci = distance_transform_edt(~cov, return_distances=False, return_indices=True); sst = lambda v, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((v - lo) / (hi - lo), 0, 1))
# soft weights from the painted colour itself (no cut lines): inside the trim band cloth grey = robe, the cream borders stay cream, the tan lattice takes the trim tint; cuffs / laces / sole line by how grey they are
W8 = {k: (lab == k).astype(float) for k in (1, 2, 3, 4, 5, 6, 8)}; zone = (lab == 1) | (lab == 2); near = np.where(dt < .046)[0]; _, ii = tree.query(p[near], k=32, workers=2); rs[near] = np.median(rb[ii], 1)  # the cream's warmth without its grain: a clean edge along the painted border
band = 1 - sst(dt, .034, .042); clo = np.median(rb[(lab == 1) & (lum > 200)]); cre = np.median(rb[edge & (lum > 225)]); print('cloth', clo, 'cream', cre); ntas = cKDTree(p[tassel]).query(p, k=1, distance_upper_bound=.03)[0] < .016; warm = np.where(ntas, sst(rs, 27, 36), sst(rs, clo + .4 * (cre - clo), clo + .68 * (cre - clo))) * band; latt = sst(-lum, -238, -221) * sst(rb, 17, 27)
W8[1] = zone * (1 - warm); W8[2] = zone * warm * latt
near3 = cKDTree(p[lab == 3]).query(p, k=1, distance_upper_bound=.012)[0] < .01; lowz = (y < .19) & ~GT & ~keep0; W8[3] = lowz * near3 * (1 - sst(rs, cg + .32 * (cr - cg), cg + .68 * (cr - cg))) * sst(lum, 105, 135)
# laces and the line round the sole: where the 2D region picture has them, placed by the cuff of the same foot (front view)
web = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../apps/web'); S2 = json.load(open(web + '/lib/animal3d/v3/faceTable.json')); rp = f'{web}/public/profile-default/{A}.region.png'
bo = lowz & (y < .11) & (y > .003); pl = [np.median(lum[bo & (np.abs(y - t) < .002) & (np.abs(n[:, 1]) < .6)]) for t in np.arange(.02, .065, .002)]; st0 = .02 + .002 * int(np.argmin(pl)); a_, b_ = (.0, st0 - .004) if A == 'dog' else (.30 * st0, .72 * st0); W8[3] = np.maximum(W8[3], (lowz & (n[:, 1] > -.6)) * sst(y, a_ - .0015, a_ + .0015) * (1 - sst(y, b_ - .0015, b_ + .0015)))
if os.path.exists(rp):
    r2 = np.round((np.asarray(Image.open(rp).convert('L')).astype(int) - 20) / 26).astype(int) == 3; r2[:1100] = 0; r2 = binary_dilation(r2, iterations=1); H2, W2 = r2.shape; cxm = W2 / 2
    for sg in (1, -1):
        half = np.zeros_like(r2); half[:, (slice(int(cxm), None) if sg > 0 else slice(0, int(cxm)))] = 1; q = r2 & half; rows = q.sum(1); top = np.where(rows > 60)[0][0]; e_ = top
        while rows[e_ + 1] > .55 * rows[top:top + 40].max(): e_ += 1
        cu2 = np.where(q[top:e_].any(0))[0]; x0, x1 = np.percentile(np.where(q[top:e_])[1], [1, 99]); m3 = (lab == 3) & (sg * x > 0) & (n[:, 2] > 0); X0, X1 = np.percentile(x[m3], [1, 99]); Y1 = np.percentile(y[m3], 2); k2 = (X1 - X0) / (x1 - x0); la = q.copy(); la[:e_ + 3] = 0; la[e_ + 78:] = 0
        if A == 'sheep': la[e_ + 42:] = 0; la = binary_opening(la, iterations=3)
        if A == 'hamster': la[:] = 0  # its laces are painted on the body: taken by colour below
        sf = np.where(lowz & (sg * x > 0) & (n[:, 2] > .05) & (y > st0 + .01) & (y < Y1 + .004))[0]; px_ = (x0 + (x[sf] - X0) / k2); py_ = e_ + (Y1 - y[sf]) / k2; g_ = gaussian_filter(la.astype(float), 1.2); from_ = g_[np.clip(py_.round().astype(int), 0, H2 - 1), np.clip(px_.round().astype(int), 0, W2 - 1)]; W8[3][sf] = np.maximum(W8[3][sf], sst(from_, .25, .7))
if A == 'hamster': W8[3] = np.maximum(W8[3], ((y > .05) & (y < .125) & (z > 0) & ~GT) * sst(rb, 48, 66) * sst(lum, 90, 120))
if os.environ.get('DBG'): print('boot cream', cr, 'cuff grey', cg, 'sole', st0)
def plane(k): m = np.zeros((SH, SW)); m[ty, tx] = W8[k]; return m
out = {k: gaussian_filter(plane(k)[ci[0], ci[1]], .6) for k in W8}
def save(name, ks): a = np.stack([out.get(k, np.zeros((SH, SW))) for k in ks], -1); Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype('uint8')).save(f'{OUT}/{A}.{name}.png', optimize=True)
os.makedirs(OUT, exist_ok=True); save('maskA', (1, 2, 3)); save('maskB', (4, 5, 6)); save('maskC', (7, 8, 9))
def oklab(c):
    c = c / 255; c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); l, m, s_ = np.cbrt(c @ np.array([[.4122214708, .2119034982, .0883024619], [.5363325363, .6806995451, .2817188376], [.0514459929, .1073969566, .6299787005]])).T
    return np.stack([.2104542553 * l + .793617785 * m - .0040720468 * s_, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s_, .0259040371 * l + .7827717662 * m - .808675766 * s_], 1)
st = {}; names = {1: 'robe', 2: 'trim', 3: 'boot', 4: 'ear', 5: 'forehead', 6: 'cheek', 8: 'tail'}
for k, nm in names.items():
    m = W8[k] > .6
    if m.sum() < 25: continue
    o = oklab(c[m]); v = o[:, 0] > np.percentile(o[:, 0], 50) - .28; md = np.percentile(o[v, 0], 60); o = o[v].mean(0); o[0] = md if k in (1, 3) else o[0] + (.085 if k == 2 else 0);  # trim: the tint's L is the mean of borders + lattice in the 2D art, the lattice alone is darker
    C = float(np.hypot(o[1], o[2])); st[nm] = dict(L=round(float(o[0]), 4), C=0 if k in (1, 3) else round(C, 4), h=round(float(np.degrees(np.arctan2(o[2], o[1])) % 360), 2), texels=int(m.sum()))
R2 = json.load(open(web + '/lib/profile/regionStats.json')).get(A, {}).get('regions', {})
if os.path.exists(rp):
    i2 = np.round((np.asarray(Image.open(rp).convert('L')).astype(int) - 20) / 26).astype(int); a2 = np.asarray(Image.open(rp.replace('.region.png', '.webp')).convert('RGB').resize(i2.shape[::-1])).astype(float)
    for k, nm in ((1, 'robe'), (3, 'boot')):
        if nm in st and nm in R2: d_ = float(np.median(oklab(a2[i2 == k])[:, 0])) - R2[nm]['L']; st[nm]['L'] = round(st[nm]['L'] - max(-.01, min(.07, d_)), 4); print(nm, 'median - mean', round(d_, 3))
GRADE = {'wolf': dict(L=.955, C=.95, h=0), 'dog': dict(L=.965, C=.88, h=4), 'hamster': dict(L=1, C=.9, h=8), 'deer': dict(L=.975, C=.9, h=4)}  # fur against the original painting (median of the same spots, OKLab): lightness / chroma factor, hue turn in degrees
json.dump(dict(animal=A, v3=1, **(dict(grade=GRADE[A]) if A in GRADE else {}), atlas=[SW, SH], outline=dict(lo=.5, hi=.36), stats=st), open(f'{OUT}/{A}.stats.json', 'w'), indent=1); print(A, 'cuff', round(float(cuff), 3), 'chin', round(float(chin), 3), 'clasp', round(yc, 3), {k: (v['L'], v['C'], v['texels']) for k, v in st.items()})
if len(sys.argv) > 4:  # label colours as a texture on the same mesh
    CL = np.array([[90, 90, 90], [230, 60, 60], [255, 215, 40], [50, 210, 255], [255, 110, 255], [255, 255, 255], [110, 255, 110], [0, 0, 0], [150, 110, 255]]); L = np.zeros((SH, SW), int); L[ty, tx] = lab; L = L[ci[0], ci[1]]; v = CL[L] * .72 + T.mean(-1, keepdims=True) * .28; b = io.BytesIO(); Image.fromarray(np.clip(v, 0, 255).astype('uint8')).save(b, 'PNG'); write(sys.argv[4], P, g['N'], U, I, b.getvalue(), 'image/png')
