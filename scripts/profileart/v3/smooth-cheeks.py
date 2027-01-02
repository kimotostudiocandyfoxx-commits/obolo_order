# The fur tufts of the cheek outline are single spikes after the mesh is reduced to 11 000 triangles (they read as thorns at small size): the vertices of the side of the head (ears and face front excluded) are relaxed along the mesh, geometry only.
#   python3 smooth-cheeks.py <animal> <body.glb> <out.glb>
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from lib import *
A, SRC, OUT = sys.argv[1:4]; g = read(SRC); P, I = g['P'], g['I']; t = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../apps/web/lib/animal3d/v3/faceTable.json')))[A]['art']; eye = (t['feetY'] - t['eyeY']) / t['pxPerUnit']; hw = t['hw'] / t['pxPerUnit']
w, n = weld(P); W = np.zeros((n, 3)); W[w] = P; WI = w[I]; top, bot = {'dog': (.10, .36), 'wolf': (.18, .36)}[A]; sel = (np.abs(W[:, 0]) > .40 * hw) & (W[:, 1] < eye + top * hw) & (W[:, 1] > eye - bot * hw) & (W[:, 2] > -.16)
from scipy.sparse import coo_matrix; E = np.concatenate([WI[:, [0, 1]], WI[:, [1, 2]], WI[:, [2, 0]]]); E = np.concatenate([E, E[:, ::-1]]); M = coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)).tocsr(); M.data[:] = 1; deg = np.asarray(M.sum(1)).ravel(); f = np.where(sel, np.clip((np.abs(W[:, 0]) / hw - .40) / .05, 0, 1), 0)[:, None]; Q = W.copy()
for _ in range(7):
    for k in (.55, -.50): Q += k * f * ((M @ Q) / np.maximum(1, deg)[:, None] - Q)
print(A, sel.sum(), 'vertices, moved max', np.linalg.norm(Q - W, axis=1).max().round(4)); write(OUT, Q[w], g['N'], g['U'], I, g['img'], extras=g['j']['materials'][0].get('extras'))
