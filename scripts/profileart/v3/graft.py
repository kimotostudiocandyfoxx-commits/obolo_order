# Hang a tail cut from another body on a tail-free v3 body: ONE mesh, ONE texture. The tail's own texture islands are copied into a strip added under the 1024 atlas (nothing is repainted); the cut end runs into the robe, so no gap shows when the tail swings.
#   python3 graft.py <animal> <body.glb> <donor raw.glb> <out.glb> [fox: 3 | 5 | 6 tails]
# extras: out.glb's material.extras.graft = { v0, parts: [[endVertex, root, tip], ...] } for the skin weights (rig/build.mjs graftWeights: blend along each tail's own root -> tip line over hips / tail1-3).
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from lib import *
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
A, BODY, DON, OUT = sys.argv[1:5]; VAR = int(sys.argv[5]) if len(sys.argv) > 5 else 6
b = read(BODY)
if A in ('fox', 'wolf'): import foxtail; foxtail.run(b, DON, OUT, VAR if A == 'fox' else 1, A); sys.exit()
g = read(DON); P = g['P']  # donor already processed (a3d-process.mjs --yaw -90 --tex 2048)
U, I = g['U'], g['I']; w, n = weld(P); W = np.zeros((n, 3)); W[w] = P; WI = w[I]; im = Image.open(io.BytesIO(g['img'])).convert('RGB'); D = np.asarray(im).astype(float); DS = im.size[0]
def col(u): x = np.clip((u[:, 0] * DS).astype(int), 0, DS - 1); y = np.clip((u[:, 1] * DS).astype(int), 0, DS - 1); return D[y, x]
c = np.median(np.stack([col(U[I].mean(1)), *[col(U[I[:, k]] * .6 + U[I].mean(1) * .4) for k in range(3)]]), 0); R, G, B = c.T; C = W[WI].mean(1); x, y, z = C.T; rb = R - B
# ---- which triangles are tail: fur colour behind the robe's back, connected to the tip
fur = {'wolf': (rb < -14) | (rb > 7), 'dog': rb > 9, 'cat': (np.abs(x) < .052) & ((rb > 7) | (rb < -3) | (z < -.15))}[A]
zone = (np.abs(x) < .12) & (y < .56) & (z < {'wolf': -.10, 'dog': -.115, 'cat': -.06}[A]) & (y > .05)
if A == 'cat': zone &= (y < .33)
sel = fur & zone
def comp(s): E = np.concatenate([WI[s][:, [0, 1]], WI[s][:, [1, 2]]]); return connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)), False)[1][WI[:, 0]]
k = comp(sel); far = np.where(sel)[0][np.argmin(z[sel])]; sel &= k == k[far]
adj = {}; 
for t in range(len(WI)):
    for a_, b_ in ((0, 1), (1, 2), (2, 0)): adj.setdefault((min(WI[t, a_], WI[t, b_]), max(WI[t, a_], WI[t, b_])), []).append(t)
nb = [[] for _ in WI]
for v in adj.values():
    for p_ in v: nb[p_] += [q for q in v if q != p_]
for _ in range(6): cnt = np.array([sel[q].mean() if len(q) else 0 for q in nb]); sel = np.where(cnt > .6, True, np.where(cnt < .34, False, sel)) & zone
k = comp(sel); sel &= k == k[far]; T = I[sel]; vs = np.unique(T); m = np.full(len(P), -1); m[vs] = np.arange(len(vs)); T = m[T]; Q = P[vs]; UQ = U[vs]; print(A, 'tail', len(T), 'tris', Q.min(0).round(3), Q.max(0).round(3))
# ---- close the cut: every open edge is drawn to one point inside the robe
qw, qn = weld(Q); QW = np.zeros((qn, 3)); QW[qw] = Q; ed = {}
for t in T:
    for a_, b_ in ((0, 1), (1, 2), (2, 0)): ed[(qw[t[a_]], qw[t[b_]])] = (t[a_], t[b_])
op = [v for (a_, b_), v in ed.items() if (b_, a_) not in ed]; rim = QW[np.unique([qw[v] for e in op for v in e])]; root = np.array({'wolf': [0, .40, -.10], 'dog': [0, .34, -.115], 'cat': [0, .17, -.07]}[A]); tip = QW[np.argmax(np.linalg.norm(QW - root, axis=1))]; print('open edges', len(op), 'root', root.round(3), 'tip', tip.round(3))
ROOTIN = len(Q); deep = rim.mean(0) + np.array([0, .01, .05]); capT = []; capV = []; capU = []
for a_, b_ in op: capV.append(deep); capU.append(UQ[a_]); capT.append([b_, a_, ROOTIN + len(capV) - 1])
Q = np.vstack([Q, capV]); UQ = np.vstack([UQ, capU]); T = np.vstack([T, capT])
# ---- texture islands -> strip (1024 wide) under the body's atlas
uq, un = weld(np.c_[UQ, np.zeros(len(UQ))], 1e-6); E = np.concatenate([uq[T[:len(T) - len(capT)]][:, [0, 1]], uq[T[:len(T) - len(capT)]][:, [1, 2]]]); isl = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (un, un)), False)[1][uq]; SC = {'wolf': .42, 'dog': .42, 'cat': .5}[A] * 2048 / DS; PAD = 3; box = []
for i in np.unique(isl): q = UQ[isl == i] * DS; lo, hi = np.floor(q.min(0)) - 2, np.ceil(q.max(0)) + 2; box.append([i, lo, hi, np.ceil((hi - lo) * SC).astype(int)])
box.sort(key=lambda r: -r[3][1]); X = Y = PAD; H = 0; rows = []
for r in box:
    if X + r[3][0] + PAD > 1024: X = PAD; Y += H + PAD; H = 0
    rows.append((r, X, Y)); X += r[3][0] + PAD; H = max(H, r[3][1])
SH = int(np.ceil((Y + H + PAD) / 64) * 64); base = Image.open(io.BytesIO(b['img'])).convert('RGB'); TH = base.size[1] + SH; atlas = Image.new('RGB', (1024, TH), tuple(int(v) for v in np.median(col(UQ), 0))); atlas.paste(base, (0, 0)); NU = UQ.copy()
for (i, lo, hi, sz), X, Y in rows:
    crop = im.crop((*lo.astype(int), *hi.astype(int))).resize(tuple(int(v) for v in sz), 3); big = crop.resize((sz[0] + 6, sz[1] + 6)); atlas.paste(big, (X - 3, base.size[1] + Y - 3)); atlas.paste(crop, (X, base.size[1] + Y)); q = isl == i; NU[q] = (np.array([X, base.size[1] + Y]) + (UQ[q] * DS - lo) * sz / (hi - lo)) / [1024, TH]
print('strip', SH, 'px,', len(rows), 'islands')
# ---- pose(s)
def rx(a): s, c_ = np.sin(a), np.cos(a); return np.array([[1, 0, 0], [0, c_, -s], [0, s, c_]])
def frame(d, up): d = d / np.linalg.norm(d); s = np.cross(up, d); s /= np.linalg.norm(s); return np.stack([s, np.cross(d, s), d], 1)
parts = []
def bend_x(V, r, deg0, deg1, L): d = V - r; l = np.linalg.norm(d, axis=1); t = np.clip(l / L, 0, 1); a = np.radians(deg0 + (deg1 - deg0) * t * t); return r + np.stack([d[:, 0], d[:, 1] * np.cos(a) - d[:, 2] * np.sin(a), d[:, 2] * np.cos(a) + d[:, 1] * np.sin(a)], 1)
L = np.linalg.norm(tip - root)
# the original front pictures show the tail on the animal's left (screen right), swung out from behind the robe: same here, so it also never shows between the boots
def ry(V, r, deg): d = V - r; a = np.radians(deg); return r + np.stack([d[:, 0] * np.cos(a) - d[:, 2] * np.sin(a), d[:, 1], d[:, 2] * np.cos(a) + d[:, 0] * np.sin(a)], 1)
if A == 'dog': V = ry((Q - root) * [1.18, 1.18, 1.5], np.zeros(3), 84) + np.array([.160, .318, -.066]); parts.append(V)
elif A == 'cat': V = ry(Q - root, np.zeros(3), 72) + np.array([.125, .215, -.08]); parts.append(V)
BP, BN, BU = b['P'], b['N'], b['U'].copy(); BU[:, 1] *= base.size[1] / TH; AP, AN, AU, AI, ex = [BP], [BN], [BU], [b['I']], []; v0 = len(BP); o = v0
for V in parts:
    qw2 = qw; fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); ww, wn = weld(V, 1e-6); N = np.zeros((wn, 3)); [np.add.at(N, ww[T[:, k]], fn) for k in range(3)]; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; AP.append(V); AN.append(N[ww]); AU.append(NU); AI.append(T + o); o += len(V); r_ = V[:ROOTIN][np.linalg.norm(Q[:ROOTIN] - root, axis=1) < .03 + np.linalg.norm(Q[:ROOTIN] - root, axis=1).min()].mean(0); t_ = V[np.argmax(np.linalg.norm(V - r_, axis=1))]; ex.append([o, r_.round(4).tolist(), t_.round(4).tolist()])
buf = io.BytesIO(); atlas.save(buf, 'JPEG', quality=88, subsampling=1, optimize=True); write(OUT, np.vstack(AP), np.vstack(AN), np.vstack(AU), np.vstack(AI), buf.getvalue(), extras=dict(graft=dict(v0=v0, parts=ex))); print('tris', len(np.vstack(AI)), 'parts', ex)
