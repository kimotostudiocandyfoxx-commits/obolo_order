#!/usr/bin/env python3
"""round 4 (free): 'healed' base without the baked-in sunglasses, so the glasses sprite can be resized / moved (patterns A..E).
Mask = glasses sprite alpha (dilated 5 px) + the temple stub label (13) + a margin; colours inside the mask are filled by diffusion (iterated blur, boundary kept) from the surrounding skin, labels inside become 9 (skin).
writes human-parts/base.nog.webp + base.nog.region.png (the original base.webp / base.region.png stay untouched: part extraction uses them).  usage: HP_ROOT=. hparts-glasses-heal.py"""
import json, numpy as np
from PIL import Image
from scipy import ndimage as ndi
HP = 'design/concepts/moon/human-parts'
b = np.asarray(Image.open(f'{HP}/base.webp').convert('RGBA')).copy(); L = np.asarray(Image.open(f'{HP}/base.region.png').convert('RGB')).copy()
g = np.asarray(Image.open(f'{HP}/glasses.webp').convert('RGBA'))[..., 3] > 8; gm = json.load(open(f'{HP}/glasses.meta.json')); ox, oy = gm['offset']
M = np.zeros(b.shape[:2], bool); M[oy:oy + g.shape[0], ox:ox + g.shape[1]] = g
M = ndi.binary_dilation(ndi.binary_closing(M, iterations=3), iterations=6) | (L[..., 0] // 16 == 13)
M = ndi.binary_dilation(M, iterations=3)
# also the faint light rectangle at the temples: label 13 + 6 px
lab = L[..., 0] // 16; ok = (~M) & np.isin(lab, [9, 10, 7]) & (b[..., 3] > 200)
img = b[..., :3].astype(np.float32); out = img.copy()
# initial fill: nearest valid colour, then diffuse
idx = ndi.distance_transform_edt(~ok, return_distances=False, return_indices=True); init = img[idx[0], idx[1]]; out[M] = init[M]
for i in range(400):
    bl = np.stack([ndi.uniform_filter(out[..., c], 9) for c in range(3)], -1); out[M] = bl[M]
# add the base's fine grain back inside the mask (so it does not look plastic): grain from a valid skin patch above the lenses
rng = np.random.default_rng(7); grain = img[300:330, 420:620].reshape(-1, 3); gs = (grain - ndi.uniform_filter(img[300:330, 420:620], (9, 9, 1)).reshape(-1, 3)).std()
out[M] += rng.normal(0, gs * 0.9, size=(M.sum(), 1)).astype(np.float32)
b2 = b.copy(); b2[..., :3] = np.clip(out, 0, 255).astype(np.uint8); b2[..., 3][M & (b[..., 3] > 128)] = 255
L2 = L.copy(); L2[M & (b[..., 3] > 128)] = 9 * 16
Image.fromarray(b2, 'RGBA').save(f'{HP}/base.nog.webp', quality=92, method=6); Image.fromarray(L2).save(f'{HP}/base.nog.region.png', optimize=True)
print('healed px', int(M.sum()), 'grain sd', round(float(gs), 2))
