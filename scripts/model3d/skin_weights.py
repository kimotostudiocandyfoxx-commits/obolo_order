"""Per-vertex skin weights for the member body from simple geometry (capsule distance + mesh smoothing), numpy only.
   python3 scripts/model3d/skin_weights.py DIR   (DIR from decode_glb.mjs: pos.f32 idx.u32)  ->  DIR/skin.json
The body is a robed 4.3-head chibi: legs are hidden by the robe, so the skirt follows the hips with a small share of
each thigh; boots follow the feet; sleeves+hands follow the arms; the hood (and a head socket) follows the head bone.
A body without a head (neck socket) works too: the head/hood weights are simply never used by missing vertices."""
import json, sys
import numpy as np

d = sys.argv[1]
P = np.fromfile(f'{d}/pos.f32', dtype=np.float32).reshape(-1, 3).astype(np.float64) * 0.5 + [0, 0.5, 0]  # node scale/translation baked
I = np.fromfile(f'{d}/idx.u32', dtype=np.uint32).reshape(-1, 3)
N = len(P)

# bones: name, parent, joint (world, bind), capsule tail, sigma
S = 0.095  # half spacing used for the arms
B = [
  ('root',   None,     (0, 0.0, 0),     None, 0),
  ('hips',   'root',   (0, 0.40, 0),    (0, 0.47, 0), 0.10),
  ('spine',  'hips',   (0, 0.47, 0),    (0, 0.60, 0), 0.085),
  ('chest',  'spine',  (0, 0.60, 0),    (0, 0.72, 0), 0.085),
  ('neck',   'chest',  (0, 0.72, 0),    (0, 0.78, 0), 0.05),
  ('head',   'neck',   (0, 0.78, 0),    (0, 0.97, 0), 0.10),
  ('uarm_L', 'chest',  (0.09, 0.72, 0), (0.17, 0.58, 0), 0.050),
  ('farm_L', 'uarm_L', (0.17, 0.58, 0), (0.225, 0.42, 0), 0.055),
  ('uarm_R', 'chest',  (-0.09, 0.72, 0), (-0.17, 0.58, 0), 0.050),
  ('farm_R', 'uarm_R', (-0.17, 0.58, 0), (-0.225, 0.42, 0), 0.055),
  ('thigh_L', 'hips',  (0.05, 0.38, 0), (0.06, 0.22, 0), 0.075),
  ('foot_L', 'thigh_L', (0.06, 0.22, 0), (0.06, 0.03, 0), 0.06),
  ('thigh_R', 'hips',  (-0.05, 0.38, 0), (-0.06, 0.22, 0), 0.075),
  ('foot_R', 'thigh_R', (-0.06, 0.22, 0), (-0.06, 0.03, 0), 0.06),
]
names = [b[0] for b in B]

def seg_dist(p, a, b):
    a = np.array(a, float); b = np.array(b, float); ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=1)

W = np.zeros((N, len(B)))
for i, (n, par, j, tail, sg) in enumerate(B):
    if tail is None: continue
    dist = seg_dist(P, j, tail)
    W[:, i] = np.exp(-(dist / sg) ** 2)
ix = {n: i for i, n in enumerate(names)}
y = P[:, 1]; x = P[:, 0]

# regional gates (soft)
def sm(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
# arms only count outside the torso column and above the hip line; sleeves/hands are the wide parts
arm_gate = sm(0.10, 0.16, np.abs(x)) * sm(0.34, 0.46, y)
for n in ('uarm_L', 'farm_L'): W[:, ix[n]] *= arm_gate * (x > -0.02)
for n in ('uarm_R', 'farm_R'): W[:, ix[n]] *= arm_gate * (x < 0.02)
# legs: boots (y < 0.15) belong to the feet; the skirt above follows the hips with a small thigh share that grows toward the hem
boots = 1 - sm(0.12, 0.17, y)
W[:, ix['foot_L']] *= boots * (x >= 0); W[:, ix['foot_R']] *= boots * (x < 0)
skirt = sm(0.42, 0.14, y) * (1 - boots)           # 0 at the hips, 1 at the hem
side = sm(-0.05, 0.05, x)                          # 0 right .. 1 left, soft across the centre
W[:, ix['thigh_L']] = skirt * side * 0.85
W[:, ix['thigh_R']] = skirt * (1 - side) * 0.85
W[:, ix['hips']] = np.maximum(W[:, ix['hips']], (1 - boots) * (1 - sm(0.50, 0.58, y)) * (1 - 0.5 * skirt) * 0.9 * (1 - arm_gate))
# head: hood and everything above the neck; shoulders cape fades into the chest
W[:, ix['head']] *= sm(0.74, 0.82, y)
W[:, ix['neck']] *= sm(0.70, 0.74, y) * (1 - sm(0.80, 0.86, y))
W[:, ix['spine']] *= sm(0.40, 0.48, y) * (1 - sm(0.64, 0.70, y))
W[:, ix['chest']] *= sm(0.55, 0.62, y)
# anything that got nothing: nearest of hips/chest/head by height
z = W.sum(1) < 1e-4
W[z, ix['hips']] = (y[z] < 0.5) * 1.0
W[z, ix['chest']] = ((y[z] >= 0.5) & (y[z] < 0.78)) * 1.0
W[z, ix['head']] = (y[z] >= 0.78) * 1.0
W /= W.sum(1, keepdims=True)

# smooth over the mesh (merge verts by position first: Tripo meshes have UV seams that must move together)
key = np.round(P * 1e5).astype(np.int64)
_, grp = np.unique(key, axis=0, return_inverse=True)
grp = grp.ravel(); G = grp.max() + 1
edges = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]])
ea, eb = grp[edges[:, 0]], grp[edges[:, 1]]
Wg = np.zeros((G, len(B))); cnt = np.zeros(G)
np.add.at(Wg, grp, W); np.add.at(cnt, grp, 1); Wg /= cnt[:, None]
for _ in range(6):
    acc = Wg.copy(); n = np.ones(G)
    np.add.at(acc, ea, Wg[eb]); np.add.at(acc, eb, Wg[ea]); np.add.at(n, ea, 1); np.add.at(n, eb, 1)
    Wg = 0.5 * Wg + 0.5 * acc / n[:, None]
W = Wg[grp]
# keep the 4 biggest
top = np.argsort(-W, axis=1)[:, :4]
Wt = np.take_along_axis(W, top, 1); Wt /= Wt.sum(1, keepdims=True)
json.dump({
    'bones': [{'name': b[0], 'parent': b[1], 'joint': list(b[2])} for b in B],
    'joints': top.astype(int).ravel().tolist(), 'weights': np.round(Wt, 4).ravel().tolist(),
    'positions': np.round(P, 6).ravel().tolist(),
}, open(f'{d}/skin.json', 'w'))
for n in names: print(n, int((top[:, 0] == ix[n]).sum()))
