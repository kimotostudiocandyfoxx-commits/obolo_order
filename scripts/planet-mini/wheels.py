"""wheels.py model.glb [--low 0.3] : count wheel-like parts touching the ground (vertex clusters in the lowest band,
grouped on the ground plane). The Moon trike gate: exactly 3 (one front, two rear)."""
import sys, numpy as np
sys.path.insert(0, '/tmp/claude-0/pylib')
import trimesh
from scipy import ndimage
a = sys.argv[1:]; low = float(a[a.index('--low') + 1]) if '--low' in a else 0.2
sc = trimesh.load(a[0], force='scene'); g = sc.dump(); m = trimesh.util.concatenate(list(g)) if len(g) > 1 else g[0]
V = np.asarray(m.vertices); y0, y1 = V[:, 1].min(), V[:, 1].max()
B = V[V[:, 1] < y0 + low * (y1 - y0)]
G = 48; mn, mx = B[:, [0, 2]].min(0), B[:, [0, 2]].max(0)
ij = ((B[:, [0, 2]] - mn) / np.maximum(mx - mn, 1e-9) * (G - 1)).astype(int)
grid = np.zeros((G, G), bool); grid[ij[:, 0], ij[:, 1]] = True
pass  # no closing: neighbouring wheels must stay apart
lab, n = ndimage.label(grid); sizes = ndimage.sum(grid, lab, range(1, n + 1))
big = [s for s in sizes if s >= 0.4 * sizes.max()]  # wheels are the big footprints; small ones are feet tips or noise
print(f'wheel-like ground parts: {len(big)} (sizes {sorted(map(int, sizes), reverse=True)[:6]})')
