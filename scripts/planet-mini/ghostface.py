"""ghostface.py raw.glb [out.glb] [--ymin Y] [--lines [--keepbox x0,x1,y0,y1,z0,z1]] : find leftover painted face marks (compact dark dots = eyes, small blush blobs) on a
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
# --ymin Y: only marks on the part of the model above height Y (model units), e.g. painted rider hands at a top opening
LINES = '--lines' in sys.argv
KEEP = [float(x) for x in sys.argv[sys.argv.index('--keepbox') + 1].split(',')] if '--keepbox' in sys.argv else None
YMIN = float(sys.argv[sys.argv.index('--ymin') + 1]) if '--ymin' in sys.argv else None
uvc = mesh.visual.uv[mesh.faces].mean(1); tcen = mesh.triangles_center; tcy = tcen[:, 1]
for m, kind in ((dark, 'eye'), (blush, 'blush')):
    lab, k = ndimage.label(m)
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        comp = lab[sl] == i; area = comp.sum(); h, w = comp.shape
        fill = area / (h * w); aspect = max(h, w) / max(1, min(h, w))
        # compact (round-ish, filled) and mark-sized: an eye dot or a blush blob, not an outline stroke
        compact = 12 * S * S < area < 2500 * S * S and aspect < 2.2 and fill > 0.45
        # --lines: the opposite: long thin painted strokes (a multi-view build paints each view's outline onto the
        # surface as dark seams); the compact face marks are kept
        if LINES and kind == 'eye' and not compact and area > 20 * S * S:
            if KEEP is not None:  # never inside the face box (the smile is a thin stroke too)
                u = (sl[1].start + sl[1].stop) / 2 / a.shape[1]; v = 1 - (sl[0].start + sl[0].stop) / 2 / a.shape[0]
                c3 = tcen[np.argmin((uvc[:, 0] - u) ** 2 + (uvc[:, 1] - v) ** 2)]
                if all(KEEP[2 * j] <= c3[j] <= KEEP[2 * j + 1] for j in range(3)): continue
            found[sl] |= comp; n += 1; continue
        if not LINES and compact:
            if YMIN is not None:
                u = (sl[1].start + sl[1].stop) / 2 / a.shape[1]; v = 1 - (sl[0].start + sl[0].stop) / 2 / a.shape[0]
                if tcy[np.argmin((uvc[:, 0] - u) ** 2 + (uvc[:, 1] - v) ** 2)] < YMIN: continue
            found[sl] |= comp; n += 1
print('ghost marks', n)
outs = [x for x in sys.argv[2:] if x.endswith('.glb')]
if outs:
    keep = ndimage.binary_dilation(found, iterations=int(5 * S) + 2)
    f2 = a.copy(); f2[keep] = 0; w = (~keep).astype(float)
    num = ndimage.gaussian_filter(f2, (12, 12, 0)); den = ndimage.gaussian_filter(w, 12)[..., None]
    a[keep] = (num / np.maximum(den, 1e-3))[keep]
    mesh.visual = trimesh.visual.TextureVisuals(uv=mesh.visual.uv, material=trimesh.visual.material.PBRMaterial(baseColorTexture=Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), metallicFactor=0, roughnessFactor=1))
    mesh.export(outs[0]); print('painted over', int(keep.sum()), 'px')
