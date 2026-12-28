#!/usr/bin/env python3
"""ANIMAL variant (env AH_C / AH_R = head ellipsoid centre / radii, AH_HEADY = head bottom, H7_BALD = the animal bald sheet) of h7/hair_hull.py. Visual hull of a hair sheet: carve a voxel volume with the three hair masks (front, side, back; hair_masks.py), subtract the head, smooth, extract the outer surface (naive surface nets).
usage: hair_hull.py <maskdir> <out.json> [voxel=0.0065]    out: {pos:[x,y,z..], idx:[...], stats:{...}}   (model space of human.glb, UNWARPED head; y up, +z front, 1.0 tall)"""
import sys, os, json, numpy as np
from PIL import Image
from scipy import ndimage as ndi
S, FC, SC, BC, GROUND = 874.0, 284.0, 767.5, 1247.0, 940.0
import json as _j
HEAD_C, HEAD_R = np.array(_j.loads(os.environ.get('AH_C', '[0.0,0.845,0.0]'))), np.array(_j.loads(os.environ.get('AH_R', '[0.158,0.152,0.168]'))); HEADY = float(os.environ.get('AH_HEADY', '0.62'))
import os
BALD = os.environ.get('H7_BALD', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'design/concepts/moon/profile-art/h3d-catsheet.webp'))
def bodysil():
    A = np.asarray(Image.open(BALD).convert('RGB')); nb = A.min(axis=2) < 235; out = []
    for v in range(3): m = ndi.binary_fill_holes(ndi.binary_closing(nb[:, v * 512:(v + 1) * 512], iterations=3)); out.append(m)
    return out
def load(md): return [np.asarray(Image.open(f'{md}/mask{v}.png')) > 127 for v in range(3)]
def sample(m, col, row):
    c = np.round(col).astype(int); r = np.round(row).astype(int)
    ok = (c >= 0) & (c < m.shape[1]) & (r >= 0) & (r < m.shape[0]); out = np.zeros(c.shape, bool); out[ok] = m[r[ok], c[ok]]; return out
def hull(md, d=0.0065, head_k=0.93):
    F, Sd, B = load(md)                       # each 1024 rows x 512 cols (view-local columns)
    xs = np.arange(HEAD_C[0] - 0.40, HEAD_C[0] + 0.40 + 1e-9, d); ys = np.arange(0.36, 1.16, d); zs = np.arange(HEAD_C[2] - 0.34, HEAD_C[2] + 0.34 + 1e-9, d)   # grid centred on the head (the old fixed +-0.34 x range clipped wide tails of cat/hamster heads)
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing='ij'); row = GROUND - Y * S
    f = sample(F, FC + X * S, row); b = sample(B, (BC - 1024) - X * S, row); s = sample(Sd, (SC - 512) - Z * S, row)
    # visibility-aware carving: a view only constrains the voxels it can SEE. Behind the body silhouette of the front view (z < 0) the front view says nothing (the head / neck / robe hides the hair), likewise
    # in front of the body in the back view (z > 0). The side view is used as a (symmetric) silhouette.
    SF, SS, SB = bodysil()
    hf = sample(SF, FC + X * S, row) & (Z < -0.01); hb = sample(SB, (BC - 1024) - X * S, row) & (Z > 0.01)
    # the side view cannot see through the near side of the head: inside the head's own silhouette it says nothing about the hair around the head (a bare ear / sideburn patch must not carve a slab through the whole head)
    SF0, SS0, SB0 = bodysil(); headrow = (np.arange(1024)[:, None] < GROUND - HEADY * S)
    rr0 = np.sqrt(((X - HEAD_C[0]) / HEAD_R[0]) ** 2 + ((Y - HEAD_C[1]) / HEAD_R[1]) ** 2 + ((Z - HEAD_C[2]) / HEAD_R[2]) ** 2)
    s = s | (sample(SS0 & headrow, (SC - 512) - Z * S, row) & (Z < 0.02) & (np.abs(X - HEAD_C[0]) < HEAD_R[0] * 0.95) & (rr0 < 1.12))   # round 2: only INSIDE a thin skin around the head ellipsoid (the old box left square slabs / a horizontal band outside it)   # only inside the head's own width: tails / locks beside the head are not filled (that made a horizontal slab at the head-bottom level)
    occ = (f | hf) & (b | hb) & s
    if os.environ.get('AH_ROUND') == '1':
        # round 2 (big round hair: afro, odango): the visual hull of a ROUND shape from three orthographic silhouettes is a boxy tri-cylinder with flat faces. Roundness prior: per height row the cross-section is an ellipse spanning the front extent (x) and side extent (z) of that row
        sl_ = float(os.environ.get('AH_ROUND_SLACK', 1.04)); xs_c = np.zeros(len(ys)); xs_h = np.ones(len(ys)); zs_c = np.zeros(len(ys)); zs_h = np.ones(len(ys))
        for j_, yv in enumerate(ys):
            r_ = int(round(GROUND - yv * S)); r_ = min(max(r_, 0), 1023)
            cf = np.where(F[r_])[0]; cs = np.where(Sd[r_])[0]
            if len(cf) < 3 or len(cs) < 3: continue
            x0, x1 = (cf.min() - FC) / S, (cf.max() - FC) / S; z0, z1 = ((SC - 512) - cs.max()) / S, ((SC - 512) - cs.min()) / S
            xs_c[j_], xs_h[j_], zs_c[j_], zs_h[j_] = (x0 + x1) / 2, max((x1 - x0) / 2, 1e-3), (z0 + z1) / 2, max((z1 - z0) / 2, 1e-3)
        ell = (((X - xs_c[None, :, None]) / xs_h[None, :, None]) ** 2 + ((Z - zs_c[None, :, None]) / zs_h[None, :, None]) ** 2) <= sl_ ** 2
        occ &= ell
    # head cover: wherever the (dilated) masks say 'hair' the hair must at least wrap the head surface (the painted hair can be thinner than the 3D head): a thin shell around the head ellipsoid
    fd, bd, sd = [ndi.binary_dilation(m, iterations=8) for m in (F, B, Sd)]
    rr = np.sqrt(((X - HEAD_C[0]) / HEAD_R[0]) ** 2 + ((Y - HEAD_C[1]) / HEAD_R[1]) ** 2 + ((Z - HEAD_C[2]) / HEAD_R[2]) ** 2)
    fq = sample(fd, FC + X * S, row); bq = sample(bd, (BC - 1024) - X * S, row); sq = sample(sd, (SC - 512) - Z * S, row)
    shell = (rr > 0.93) & (rr < 1.075) & (fq | hf) & (bq | hb) & sq
    occ = occ | shell
    occ = ndi.binary_closing(np.pad(occ, 4), iterations=2)[4:-4, 4:-4, 4:-4]   # small slits / holes of the carve (inconsistent painted views) are closed
    # round 2: OPEN (remove sticks / slivers thinner than ~2 voxels = loose strand fragments), then close again (re-fill pin holes the opening exposes)
    occ = ndi.binary_opening(np.pad(occ, 4), ndi.generate_binary_structure(3, 1), iterations=int(os.environ.get('AH_OPEN3', 2)))[4:-4, 4:-4, 4:-4]
    occ = ndi.binary_closing(np.pad(occ, 4), ndi.generate_binary_structure(3, 2), iterations=2)[4:-4, 4:-4, 4:-4]
    occ = ndi.binary_dilation(occ, iterations=1)   # a little generous: the painted alpha / hairline cut happens later in the shader
    inside = (((X - HEAD_C[0]) / (HEAD_R[0] * head_k)) ** 2 + ((Y - HEAD_C[1]) / (HEAD_R[1] * head_k)) ** 2 + ((Z - HEAD_C[2]) / (HEAD_R[2] * head_k)) ** 2) < 1
    # keep the hull shell: the volume minus the inside of the head (the inner surface is hidden by the head)
    occ &= ~inside
    # ghost slabs (the classic visual-hull ambiguity of tails + bangs): in front of the face (z beyond 35% of the head depth) only keep voxels within AH_FRONTCLIP x the head ellipsoid
    FC_ = float(os.environ.get('AH_FRONTCLIP', '1.22')); rr_ = np.sqrt(((X - HEAD_C[0]) / HEAD_R[0]) ** 2 + ((Y - HEAD_C[1]) / HEAD_R[1]) ** 2 + ((Z - HEAD_C[2]) / HEAD_R[2]) ** 2)
    occ &= ~((Z > HEAD_C[2] + 0.35 * HEAD_R[2]) & (rr_ > FC_))
    # drop specks
    lab, n = ndi.label(occ)
    if n:
        sz = ndi.sum(occ, lab, range(1, n + 1)); mx = sz.max(); occ = np.isin(lab, [i + 1 for i, v in enumerate(sz) if v > 150 and v > float(os.environ.get('AH_KEEP', 0.04)) * mx])   # only real parts (head cap, tails); fragments < 4 % of the biggest component go
    ties = []; tieb = []
    if all(os.path.exists(f'{md}/tie{v}.png') for v in range(3)):
        # ties / bows: each BACK-view tie blob gives x, y (the generated FRONT view often puts a tie at another height); the SIDE view blob at that height gives z. radius from the back blob area.
        TB = np.asarray(Image.open(f'{md}/tie2.png')) > 127; TS = np.asarray(Image.open(f'{md}/tie1.png')) > 127; lb, nb = ndi.label(TB)
        for i in range(1, nb + 1):
            ys_, xs_ = np.where(lb == i)
            if len(ys_) < 120: continue
            cy, cx = ys_.mean(), xs_.mean(); sy, sx = np.where(TS & (np.abs(np.arange(1024)[:, None] - cy) < 14))
            if len(sy) < 40: tieb.append([round(float(((BC - 1024) - cx) / S), 4), round(float((GROUND - cy) / S), 4), round(float(np.sqrt(len(ys_) / np.pi) / S), 4)]); continue   # round 3: no side-view tie blob (pale / hidden): z comes from the hull surface (see main)
            ties.append([round(float(((BC - 1024) - cx) / S), 4), round(float((GROUND - cy) / S), 4), round(float(((SC - 512) - sx.mean()) / S), 4), round(float(np.sqrt(len(ys_) / np.pi) / S), 4)])
        ties = sorted(ties, key=lambda t: -t[3])[:4]
    hull.ties = ties; hull.tieb = tieb
    return xs, ys, zs, occ
def surface_nets(field, xs, ys, zs, iso=0.5):
    nx, ny, nz = field.shape; inside = field > iso
    cs = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    sl = lambda a, o: a[o[0]:nx - 1 + o[0], o[1]:ny - 1 + o[1], o[2]:nz - 1 + o[2]]
    ins = np.stack([sl(inside, o) for o in cs]); mixed = ins.any(0) & ~ins.all(0)
    idx = -np.ones((nx - 1, ny - 1, nz - 1), int); ci = np.argwhere(mixed); idx[mixed] = np.arange(len(ci))
    fv = np.stack([sl(field, o) for o in cs]); edges = [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)]
    acc = np.zeros((len(ci), 3)); cnt = np.zeros(len(ci))
    cmask = mixed
    for a, b in edges:
        sa, sb = ins[a][cmask], ins[b][cmask]; ch = sa != sb
        fa, fb = fv[a][cmask] - iso, fv[b][cmask] - iso; t = np.where(ch, fa / np.where(ch, fa - fb, 1), 0)
        pa, pb = np.array(cs[a]), np.array(cs[b]); acc += np.where(ch[:, None], pa[None] + t[:, None] * (pb - pa)[None], 0); cnt += ch
    pos = ci + acc / np.maximum(cnt, 1)[:, None]
    P = np.stack([xs[0] + pos[:, 0] * (xs[1] - xs[0]), ys[0] + pos[:, 1] * (ys[1] - ys[0]), zs[0] + pos[:, 2] * (zs[1] - zs[0])], 1)
    tris = []
    for ax in range(3):
        o = [0, 0, 0]; o[ax] = 1; a0 = inside[:nx - (1 if ax == 0 else 0), :ny - (1 if ax == 1 else 0), :nz - (1 if ax == 2 else 0)]
        a1 = inside[o[0]:, o[1]:, o[2]:]; sl2 = tuple(slice(0, a1.shape[i]) for i in range(3)); a0 = a0[sl2]
        e = np.argwhere(a0 != a1)
        u, v = [(1, 2), (2, 0), (0, 1)][ax]
        for (i, j, k) in e:
            c = [i, j, k]; cells = []
            for du, dv in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
                cc = c.copy(); cc[u] += du; cc[v] += dv
                if min(cc) < 0 or cc[0] >= nx - 1 or cc[1] >= ny - 1 or cc[2] >= nz - 1: cells = None; break
                cells.append(idx[cc[0], cc[1], cc[2]])
            if cells is None or min(cells) < 0: continue
            q = cells if a0[i, j, k] else cells[::-1]
            tris += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    return P, np.array(tris, int)
if __name__ == '__main__':
    md, out = sys.argv[1], sys.argv[2]; d = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0065
    xs, ys, zs, occ = hull(md, d)
    field = ndi.gaussian_filter(occ.astype(float), float(os.environ.get('AH_SIGMA', 1.3)))
    P, T = surface_nets(np.pad(field, 1), np.concatenate([[xs[0] - d], xs, [xs[-1] + d]]), np.concatenate([[ys[0] - d], ys, [ys[-1] + d]]), np.concatenate([[zs[0] - d], zs, [zs[-1] + d]]))
    # drop the INNER faces (the cut where the head was subtracted): faces whose normal points toward the head centre, near the head. They would poke through the face where the real head is flatter than the ellipsoid.
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; nrm = np.cross(b - a, c - a); ctr = (a + b + c) / 3; rr = np.sqrt((((ctr - HEAD_C) / HEAD_R) ** 2).sum(1))
    keep = ~(((nrm * (ctr - HEAD_C)).sum(1) < 0) & (rr < 1.15)); T = T[keep]
    used = np.unique(T); remap = -np.ones(len(P), int); remap[used] = np.arange(len(used)); P, T = P[used], remap[T]
    # crown factor for the ears: how far the hull stands off the head where the animal ears root (azimuth 30..80 deg from the front on both sides, elevation 35..70 deg): outer hull radius / head ellipsoid radius
    D = (P - HEAD_C); rad = np.linalg.norm(D / HEAD_R, axis=1); dirn = D / np.linalg.norm(D, axis=1, keepdims=True); qs = []
    for sg in (1, -1):
        for az in (30, 45, 60, 75):
            for el in (40, 55, 70):
                a, e = np.radians(az), np.radians(el); d = np.array([sg * np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)]); m = (dirn @ d) > np.cos(np.radians(9))
                if m.any(): qs.append(np.percentile(rad[m], 70))
    # round 3: ties seen only from the back: the sphere centre sits ON the hull surface under the back blob (mean z of the hull vertices within 3 radii in x / y, the rear-most third)
    for tx, ty, tr in getattr(hull, 'tieb', []):
        w = (np.abs(P[:, 0] - tx) < 3 * tr) & (np.abs(P[:, 1] - ty) < 3 * tr)
        if w.sum() >= 3:
            zz = np.sort(P[w, 2])[:max(3, int(w.sum() * 0.34))]; hull.ties.append([tx, ty, round(float(zz.mean()), 4), tr])
    hull.ties = sorted(hull.ties, key=lambda t: -t[3])[:4]
    edge = None
    if os.environ.get('AH_CAPEDGE') == '1':
        # round 4: lower edge of a cap hull (deg above the head-centre horizon) in front / at the sides / at the back: the existing hair is cropped above it (V1 'under')
        Dn = (P - HEAD_C) / HEAD_R; el = np.degrees(np.arcsin(np.clip(Dn[:, 1] / np.linalg.norm(Dn, axis=1), -1, 1))); az = np.degrees(np.arctan2(Dn[:, 0], Dn[:, 2])); aa = np.abs(az)
        edge = [round(float(np.percentile(el[w], 6)), 1) if w.sum() > 5 else 0.0 for w in (aa < 22, (aa > 68) & (aa < 112), aa > 158)]
    crownQ = float(np.clip(np.median(qs) if qs else 1.0, 1.04, 1.3))
    json.dump({'edge': edge, 'ties': hull.ties, 'crownQ': round(crownQ, 3), 'pos': np.round(P, 5).flatten().tolist(), 'idx': T.flatten().tolist(), 'stats': {'voxels': int(occ.sum()), 'verts': len(P), 'tris': len(T)}}, open(out, 'w'))
    print('crownQ', round(crownQ, 3), 'verts', len(P), 'tris', len(T), 'bbox', P.min(0).round(3), P.max(0).round(3))
