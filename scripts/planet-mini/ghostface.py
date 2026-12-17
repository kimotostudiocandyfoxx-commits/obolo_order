"""ghostface.py raw.glb [out.glb] : find leftover painted face marks (compact dark dots = eyes, small blush blobs) on a
Tripo texture. Prints the count (0 = clean: the automatic ghost-face check). With out.glb, paints them over with the
surrounding body colour. The long thin ink outlines are kept (they are elongated, not compact)."""
import sys, numpy as np
sys.path.insert(0, '/tmp/claude-0/pylib')
import trimesh
from PIL import Image
from scipy import ndimage
sc = trimesh.load(sys.argv[1], force='scene'); g = list(sc.dump()); mesh = trimesh.util.concatenate(g) if len(g) > 1 else g[0]
tex = mesh.visual.material.baseColorTexture.convert('RGB'); a = np.asarray(tex).astype(float)
lum = a.mean(2); med = ndimage.median_filter(lum, 31)
dark = (lum < med - 30)
blush = (a[..., 0] - a[..., 2] > 70) & (a[..., 0] - a[..., 1] > 60)
S = a.shape[0] / 1024
found = np.zeros(dark.shape, bool); n = 0
for m, kind in ((dark, 'eye'), (blush, 'blush')):
    lab, k = ndimage.label(m)
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        comp = lab[sl] == i; area = comp.sum(); h, w = comp.shape
        fill = area / (h * w); aspect = max(h, w) / max(1, min(h, w))
        # compact (round-ish, filled) and mark-sized: an eye dot or a blush blob, not an outline stroke
        if 12 * S * S < area < 2500 * S * S and aspect < 2.2 and fill > 0.45:
            found[sl] |= comp; n += 1
print('ghost marks', n)
if len(sys.argv) > 2:
    keep = ndimage.binary_dilation(found, iterations=int(5 * S) + 2)
    f2 = a.copy(); f2[keep] = 0; w = (~keep).astype(float)
    num = ndimage.gaussian_filter(f2, (12, 12, 0)); den = ndimage.gaussian_filter(w, 12)[..., None]
    a[keep] = (num / np.maximum(den, 1e-3))[keep]
    mesh.visual = trimesh.visual.TextureVisuals(uv=mesh.visual.uv, material=trimesh.visual.material.PBRMaterial(baseColorTexture=Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), metallicFactor=0, roughnessFactor=1))
    mesh.export(sys.argv[2]); print('painted over', int(keep.sum()), 'px')
