#!/usr/bin/env python3
"""Asset gates of one baked animal hair (public/animal3d-hair/<id>.json + .png).  usage: ah_gates.py <asset.json> <atlas.png> [masksdir]   exit 1 when a hard gate fails
 budget   : <= 2200 tris (+1 %), atlas 1024x1024 RGB, json < 150 KB
 pieces   : connected components of the mesh: none smaller than 3 % of the biggest (no loose fragments), at most 4 pieces
 attach   : every piece reaches the head surface (min radius <= 1.18 head radii of the master cat fit)
 ears     : crownQ (how far the hair stands off the skull at the ear roots) in 1.04..1.30
 masks    : (optional) no mask component smaller than 400 px in a sheet view (stray strands in the mask)
 atlas    : G channel has mask coverage in all three tiles"""
import sys, json, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
asset, atlas = sys.argv[1], sys.argv[2]; md = sys.argv[3] if len(sys.argv) > 3 else None
C = np.array([-0.05, 0.775, 0.065]); R = np.array([0.185, 0.155, 0.165])
a = json.load(open(asset)); P = np.array(a['pos']).reshape(-1, 3); T = np.array(a['idx']).reshape(-1, 3); res = {}
def gate(k, ok, info): res[k] = {'ok': bool(ok), 'info': info}
im = Image.open(atlas); gate('budget', len(T) <= 2222 and im.size == (1024, 1024) and im.mode == 'RGB' and os.path.getsize(asset) < 150_000, {'tris': len(T), 'atlas': im.size, 'json_kb': round(os.path.getsize(asset) / 1024)})
par = list(range(len(P)))
def f(i):
    while par[i] != i: par[i] = par[par[i]]; i = par[i]
    return i
for x, y, z in T: par[f(x)] = f(y); par[f(y)] = f(z)
roots = np.array([f(i) for i in range(len(P))]); tri_root = roots[T[:, 0]]; ids, cnt = np.unique(tri_root, return_counts=True)
rr = np.sqrt((((P - C) / R) ** 2).sum(1)); far = [int(c) for i, c in zip(ids, cnt) if rr[roots == i].min() > 1.18]
gate('pieces', len(ids) <= 4 and cnt.min() >= 0.03 * cnt.max(), {'triangles_per_piece': sorted(cnt.tolist(), reverse=True)})
gate('attach', not far, {'floating': far})
q = a.get('crownQ', 1.0); gate('ears', 1.04 <= q <= 1.30, {'crownQ': q})
A = np.asarray(im).astype(int); gate('atlas', all((A[ty:ty + 512, tx:tx + 512, 1] > 127).sum() > 3000 for tx, ty in ((0, 0), (512, 0), (0, 512))), {})
if md:
    bad = []
    for v in range(3):
        m = np.asarray(Image.open(f'{md}/mask{v}.png')) > 127; l, n = ndi.label(m); s = ndi.sum(m, l, range(1, n + 1)) if n else []; bad += [int(x) for x in s if x < 400]
    gate('masks', not bad, {'small_components': bad})
fail = [k for k, v in res.items() if not v['ok']]; print(json.dumps({'id': os.path.basename(asset)[:-5], 'pass': not fail, 'failed': fail, 'gates': res})); sys.exit(1 if fail else 0)
