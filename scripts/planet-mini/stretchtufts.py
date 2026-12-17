"""stretchtufts.py raw.glb thin.npy out.glb [--len 1.7] [--up 0.45] [--spread 0.3] : make Bati's own feelers (thin leaf-like parts found
by a thickness test, thin.npy) longer and more upright: per feeler, rotate about its root toward vertical and stretch
along its axis. The root stays attached (points near the root barely move)."""
import sys, numpy as np
sys.path.insert(0, '/tmp/claude-0/pylib')
import trimesh
arg = lambda k, d: float(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
L, UP, SP = arg('--len', 1.7), arg('--up', 0.45), arg('--spread', 0.0)
sc = trimesh.load(sys.argv[1], force='scene'); m = list(sc.dump())[0]; thin = np.load(sys.argv[2])
v = m.vertices.copy()
# split the thin vertices into connected pieces (mesh edges, welded by position); the two largest are the feelers
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
_, inv = np.unique(np.round(v, 5), axis=0, return_inverse=True); inv = inv.ravel()
e = m.edges_unique; keep = thin[e[:, 0]] & thin[e[:, 1]]; ee = inv[e[keep]]
n = inv.max() + 1; G = coo_matrix((np.ones(len(ee)), (ee[:, 0], ee[:, 1])), shape=(n, n))
nc, lab = connected_components(G, directed=False); vl = lab[inv]; vl[~thin] = -1
sizes = np.bincount(vl[thin]); big = np.argsort(sizes)[::-1][:2]
for c in big:
    s = vl == c; sd = np.sign(v[s, 2].mean())
    p = v[s]; root = p[np.argsort(p[:, 1])[:max(8, len(p) // 25)]].mean(0)  # the lowest points: where it grows from
    tip = p[np.argmax(np.linalg.norm(p - root, axis=1))]; ax = (tip - root) / np.linalg.norm(tip - root)
    # rotate about the axis perpendicular to (ax, up): tilt toward vertical by UP rad (not past it)
    upv = np.array([0, 1.0, 0]); k = np.cross(ax, upv); kn = np.linalg.norm(k); k = k / kn
    ang = min(UP, np.arccos(np.clip(ax @ upv, -1, 1)))
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); Rm = np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K
    q = p - root; along = q @ ax
    w = np.clip(along / max(1e-6, along.max()), 0, 1)  # 0 at the root, 1 at the tip
    q2 = q + np.outer(along * (L - 1), ax)  # stretch along the axis
    q3 = (Rm @ q2.T).T
    q4 = q2 + (q3 - q2) * w[:, None] ** 0.7
    if SP:  # lean outward (a V, so the face between them shows): about the front axis (raw +x), away from the centre
        a = SP * sd; c_, s_ = np.cos(a), np.sin(a); Rx = np.array([[1, 0, 0], [0, c_, -s_], [0, s_, c_]])
        q4 = q4 + ((Rx @ q4.T).T - q4) * w[:, None]
    v[s] = root + q4
    print('feeler', sd, 'root', root.round(3), 'axis', ax.round(2), 'tilt', round(float(ang), 2))
m.vertices = v
m.export(sys.argv[3])
