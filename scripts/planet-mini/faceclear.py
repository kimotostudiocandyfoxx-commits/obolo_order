"""faceclear.py ref_with_face.glb cur.glb out.glb [--r 1.6] [--c x,y,z,spacing] : clear the whole old face area of a Tripo texture.
The painted eyes found on the reference build (same mesh/UVs) give the face position in 3D; every triangle within
r x the eye spacing of it gets its texels replaced by a soft blur of the body colour around it (no smudges left)."""
import sys, numpy as np
sys.path.insert(0, '/tmp/claude-0/pylib')
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage
def load(p):
    g = list(trimesh.load(p, force='scene').dump()); return trimesh.util.concatenate(g) if len(g) > 1 else g[0]
R = float(sys.argv[sys.argv.index('--r') + 1]) if '--r' in sys.argv else 1.6
ref, cur = load(sys.argv[1]), load(sys.argv[2])
ta = np.asarray(ref.visual.material.baseColorTexture.convert('RGB')).astype(float); Hh, Ww = ta.shape[:2]
lum = ta.mean(2); dark = lum < ndimage.median_filter(lum, 31) - 30
lab, k = ndimage.label(dark); eyes = []
for i, sl in enumerate(ndimage.find_objects(lab), 1):
    comp = lab[sl] == i; a = comp.sum(); h, w = comp.shape
    if 40 < a < 3000 and max(h, w) / max(1, min(h, w)) < 2 and a / (h * w) > 0.5: eyes.append(((sl[1].start + sl[1].stop) / 2 / Ww, 1 - (sl[0].start + sl[0].stop) / 2 / Hh))
# map each eye's uv to 3D via the nearest triangle uv centroid of the reference
uvc = ref.visual.uv[ref.faces].mean(1); tc = ref.triangles_center
pts = np.array([tc[np.argmin(((uvc - e) ** 2).sum(1))] for e in eyes])
print("dots", pts.round(2).tolist())
# the face = the pair of eye dots closest together on the front (largest group within a small radius)
best = None
for i in range(len(pts)):
    for j in range(i + 1, len(pts)):
        d = np.linalg.norm(pts[i] - pts[j])
        if 0.08 < d < 0.6 and (best is None or d < best[0]): best = (d, (pts[i] + pts[j]) / 2)
if '--c' in sys.argv:  # the face centre and eye spacing given by hand (when stray dots elsewhere confuse the search)
    v = [float(x) for x in sys.argv[sys.argv.index('--c') + 1].split(',')]; best = (v[3], np.array(v[:3]))
if best is None: print('no face found'); sys.exit(1)
d, c = best; print('face centre', c.round(3), 'eye spacing', round(d, 3))
sel = np.linalg.norm(cur.triangles_center - c, axis=1) < R * d
img = cur.visual.material.baseColorTexture.convert('RGB'); a = np.asarray(img).astype(float); H2, W2 = a.shape[:2]
mask = Image.new('L', (W2, H2), 0); dr = ImageDraw.Draw(mask)
for f in cur.faces[sel]:
    uv = cur.visual.uv[f]; dr.polygon([(u * W2, (1 - v) * H2) for u, v in uv], fill=255)
m = ndimage.binary_dilation(np.asarray(mask) > 0, iterations=3)
# fill from the ring of body colour around each masked chart island, then a soft blur
# only clean body paint feeds the fill: no ink outlines, no dark or shaded texels (they made a smoky face)
la = a.mean(2); clean = (la > np.percentile(la, 35)) & ~m
f2 = a.copy(); f2[~clean] = 0; w = clean.astype(float)
num = ndimage.gaussian_filter(f2, (30, 30, 0)); den = ndimage.gaussian_filter(w, 30)[..., None]
fill = num / np.maximum(den, 1e-3)
# where the island is too big for the ring to reach, use the median body colour of the selection's border
fill[den[..., 0] < 0.02] = np.median(a[clean], 0)
if '--bright' in sys.argv:  # lift the cleared face area to the body's light pastel (the pick's light cream face area)
    tgt = np.percentile(a[clean], 70, axis=0); fill = fill * 0.4 + tgt * 0.6
a[m] = ndimage.gaussian_filter(np.where(m[..., None], fill, a), (4, 4, 0))[m]
cur.visual = trimesh.visual.TextureVisuals(uv=cur.visual.uv, material=trimesh.visual.material.PBRMaterial(baseColorTexture=Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), metallicFactor=0, roughnessFactor=1))
cur.export(sys.argv[3]); print('cleared tris', int(sel.sum()), 'px', int(m.sum()))
