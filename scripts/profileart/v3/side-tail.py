# The short tails (rabbit, deer, sheep) come out of Tripo in the middle of the back; the originals show them at the animal's left, peeking out beside the robe. The tail is taken off along its own edge as a separate closed part and hung at the side
# (skinned to the tail bones like the other separate tails); the opening in the back is closed with plain robe cloth. No texel is changed.
#   python3 side-tail.py <rabbit|deer|sheep> <body.glb> <out.glb>
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from lib import *
A, SRC, OUT = sys.argv[1:4]; g = read(SRC); P, N, U, I = g['P'], g['N'], g['U'], g['I']; im = np.asarray(Image.open(io.BytesIO(g['img'])).convert('RGB')).astype(float); SH, SW = im.shape[:2]
# y0, z0, slope = the robe's straight back line in the side view; rw = half width; ya..yb = height range; anchor height, turn about y (0 = straight back, 90 = straight to the animal's left), how far outwards, scale
C = dict(rabbit=dict(y0=.38, z0=-.105, sl=.235, rw=.056, ya=.266, yb=.384, at=.305, turn=78, out=.016, k=1.06, inner=.4), deer=dict(y0=.30, z0=-.125, sl=-.222, rw=.049, ya=.300, yb=.425, at=.335, turn=70, out=.012, k=1.15, inner=.25), sheep=dict(y0=.325, z0=-.122, sl=-.27, rw=.055, ya=.318, yb=.446, at=.375, turn=80, out=.020, k=1.06))[A]
sl = abs(C['sl']); line = lambda y: C['z0'] - sl * (C['y0'] - y); dep = lambda q: line(q[:, 1]) + 1.2 * q[:, 0] ** 2 - q[:, 2]; yc, ry_ = (C['ya'] + C['yb']) / 2, (C['yb'] - C['ya']) / 2
cen = P[I].mean(1); fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); fn /= np.maximum(1e-12, np.linalg.norm(fn, axis=1))[:, None]; e = np.hypot(cen[:, 0] / (C['rw'] + .010), (cen[:, 1] - yc) / (ry_ + .018)); d = dep(cen)
zone = (e < 1.0) & (cen[:, 2] < -.06) & ((d > .003) | ((d > -.005) & (fn[:, 2] < -.3))); w, n = weld(P); WI = w[I]
uu = np.concatenate([U[I].mean(1)[None], U[I].transpose(1, 0, 2) * .8 + U[I].mean(1)[None] * .2]); tc = im[(uu[..., 1] * SH).astype(int) % SH, (uu[..., 0] * SW).astype(int) % SW]; zone |= (e < 1.4) & (cen[:, 2] < -.06) & (d > -.05) & ((np.ptp(tc, axis=2).max(0) > 24) | (tc.mean(2).min(0) < 195)) & (P[I][:, :, 1].min(1) > .262)  # leftover shading of the ring
# the tail itself = the part of the zone that stands off the robe; the rest of the zone is the shaded ring round it
out_ = zone & (d > .0045); from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
def comp(s): E = np.concatenate([WI[s][:, [0, 1]], WI[s][:, [1, 2]]]); return connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)), False)[1][WI[:, 0]]
k = comp(out_); far = np.where(out_)[0][np.argmax(d[out_])]; tail = out_ & (k == k[far]); print(A, 'zone', zone.sum(), 'tail', tail.sum(), 'depth', d[tail].max().round(3))
def loops(T):
    ed = {}
    for t in T:
        for a, b in ((0, 1), (1, 2), (2, 0)): ed[(w[t[a]], w[t[b]])] = (t[a], t[b])
    return [v for (a, b), v in ed.items() if (b, a) not in ed]
keep = I[~zone]; W = np.zeros((n, 3)); W[w] = P
# ---- close the back: the border of the opening = the edges whose other triangle was taken away
full = loops(I); fs = {(w[a], w[b]) for a, b in full}; op = [(a, b) for a, b in loops(keep) if (w[a], w[b]) not in fs]; L = comp(~zone); big = L[np.where(~zone)[0][0]]
ring = np.array([P[a] for a, _ in op]); col = im[np.clip((U[[a for a, _ in op]][:, 1] * SH).astype(int), 0, SH - 1), np.clip((U[[a for a, _ in op]][:, 0] * SW).astype(int), 0, SW - 1)]; near_ = (e > 1.15) & (e < 1.9) & (np.abs(d) < .008) & (cen[:, 2] < -.06) & (fn[:, 2] < -.5); uc = U[I[near_]].mean(1); cc = im[(uc[:, 1] * SH).astype(int) % SH, (uc[:, 0] * SW).astype(int) % SW]; cc = cc[np.ptp(cc, axis=1) < 16]; goal = np.median(cc, 0); print('opening', len(op), 'edges, cloth', goal)
# a plain texel of that cloth, in the middle of an even area
from scipy.ndimage import uniform_filter, minimum_filter; ms = uniform_filter(im, (9, 9, 1)); var = uniform_filter((im - ms) ** 2, (9, 9, 1)).sum(-1); sc = np.abs(ms - goal).sum(-1) + var * .5; ty, tx = np.unravel_index(np.argmin(sc), sc.shape); uvp = np.array([(tx + .5) / SW, (ty + .5) / SH])
NP, NN, NU, NI = list(P), list(N), list(U), [list(t) for t in keep]; c0 = np.array([ring[:, 0].mean(), ring[:, 1].mean(), 0]); c0[2] = line(c0[1]) + .001; nb = np.array([0, .2, -.98]); idx = {}
def fv(i):
    j = w[i]
    if j not in idx: idx[j] = len(NP); NP.append(P[i]); NN.append(nb); NU.append(uvp)
    return idx[j]
mid = len(NP); NP.append(c0); NN.append(nb); NU.append(uvp)
for a, b in op: NI.append([fv(b), fv(a), mid])
# a plain disc just inside closes any pinhole the cut leaves
c1 = len(NP); NP.append(np.array([0, yc, line(yc) + .003])); NN.append(nb); NU.append(uvp); K = 24
for i_ in range(K): a_ = 2 * np.pi * i_ / K; q_ = np.array([np.sin(a_) * (C['rw'] + .004), yc + np.cos(a_) * (ry_ + .006), 0]); q_[2] = line(q_[1]) + 1.2 * q_[0] ** 2 + .003; NP.append(q_); NN.append(nb); NU.append(uvp); NI.append([c1, c1 + 1 + i_, c1 + 1 + (i_ + 1) % K])
# ---- the tail as its own closed part
T = I[tail]; vs = np.unique(T); m = np.full(len(P), -1); m[vs] = np.arange(len(vs)); T = m[T]; Q = P[vs].copy(); UQ = U[vs]; o2 = [(m[a], m[b]) for a, b in loops(I[tail])]; base = np.array([0, C['at'] if A != 'sheep' else yc, 0]); base[1] = yc; base[2] = line(yc); q2 = Q.copy(); q2[:, 2] = base[2] - C.get('inner', .75) * (Q[:, 2] - base[2]) - (.032 if 'inner' not in C else .031); q2[:, :2] = base[:2] + (q2[:, :2] - base[:2]) * .97; T = np.vstack([T, T[:, ::-1] + len(Q)]); UQ = np.vstack([UQ, UQ]); Q = np.vstack([Q, q2])  # closed by its own mirror image (a whole tuft, the inner half runs into the robe)
Q = (Q - base) * C['k']; tipd = np.abs(Q[:, 2]).max()
t_ = np.radians(C['turn']); dr = np.array([np.sin(t_), 0, -np.cos(t_)]); R = np.array([[np.cos(t_), 0, -np.sin(t_)], [0, 1, 0], [np.sin(t_), 0, np.cos(t_)]])  # -z -> dr
# the robe's surface in that direction at the anchor height (ray from the body axis)
o = np.array([0, C['at'], 0.]); B = P[keep]; e1 = B[:, 1] - B[:, 0]; e2 = B[:, 2] - B[:, 0]; h = np.cross(dr, e2); aa = (e1 * h).sum(1); ok = np.abs(aa) > 1e-12; f = np.where(ok, 1 / np.where(ok, aa, 1), 0); s = o - B[:, 0]; u = f * (s * h).sum(1); q = np.cross(s, e1); v = f * (q @ dr); tt = f * (e2 * q).sum(1); hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (tt > .05) & (tt < .24); rad = tt[hit].max() if hit.any() else .15; an = o + dr * (rad + C['out']); print('robe surface', rad.round(3), 'anchor', an.round(3))
V = Q @ R.T + an; fnn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); ww, wn = weld(V, 1e-6); NV = np.zeros((wn, 3)); [np.add.at(NV, ww[T[:, k_]], fnn) for k_ in range(3)]; NV /= np.maximum(1e-9, np.linalg.norm(NV, axis=1))[:, None]
v0 = len(NP); PP = np.vstack([np.array(NP), V]); PN = np.vstack([np.array(NN), NV[ww]]); PU = np.vstack([np.array(NU), UQ]); PI = np.vstack([np.array(NI), T + v0]); tip = an + dr * tipd
us = np.unique(PI); rm = np.full(len(PP), -1); rm[us] = np.arange(len(us)); nv0 = int((us < v0).sum()); write(OUT, PP[us], PN[us], PU[us], rm[PI], g['img'], extras=dict(graft=dict(v0=nv0, parts=[[len(us), (an - dr * .03).round(4).tolist(), tip.round(4).tolist()]]))); print('tris', len(PI), 'root', an.round(3).tolist(), 'tip', tip.round(3).tolist())
