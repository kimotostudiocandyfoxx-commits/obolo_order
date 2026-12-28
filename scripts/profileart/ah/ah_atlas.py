#!/usr/bin/env python3
"""Pack the hair art of a sheet into ONE 1024x1024 opaque RGB atlas (2x2 tiles of 512x512: front, side, back, spare):  R = hair luminance / mean hair luminance * 128 (neutral grey hair -> recolour by a gradient map), G = hair mask (255), B = 0.
Rows 24..600 of the sheet are stretched to the 512 tile rows (ROW0, ROW1 are repeated in the shader).  usage: hair_atlas.py <sheet.webp> <maskdir> <out.png>"""
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as ndi
ROW0, ROW1 = 24, 600
import os
BALD = os.environ.get('H7_BALD', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'design/concepts/moon/profile-art/h3d-humansheet.webp'))
if __name__ == '__main__':
    sheet, md, out = sys.argv[1:4]
    A = np.asarray(Image.open(sheet).convert('RGB')).astype(float); lum = A @ np.array([0.299, 0.587, 0.114])
    ms = [np.asarray(Image.open(f'{md}/mask{v}.png')) > 127 for v in range(3)]
    # mean luminance of the CORE of the hair (eroded masks: no outline) over the three views
    core = np.concatenate([ndi.binary_erosion(m, iterations=6)[ROW0:ROW1].ravel() for m in ms]); L = np.concatenate([lum[ROW0:ROW1, v * 512:(v + 1) * 512].ravel() for v in range(3)])
    mean = float(L[core].mean())
    atlas = np.zeros((1024, 1024, 3), np.uint8)
    for v, (tx, ty) in enumerate([(0, 0), (512, 0), (0, 512)]):
        l = lum[ROW0:ROW1, v * 512:(v + 1) * 512]; m = ms[v][ROW0:ROW1]; m0 = m.copy()
        if v == 1 and os.environ.get('AH_SIDEHEAD') == '1':  # (round 2: OFF by default - the rectangular head-silhouette block made hard straight edges / a horizontal band; the shader now cuts with max(front, side))  # side tile: the alpha cut is a SILHOUETTE: bare ear / sideburn skin inside the back half of the head outline must not cut a hole through the hair seen from the side
            nb = (np.asarray(Image.open(BALD).convert('RGB')).min(axis=2) < 235)[:, 512:1024]; nb = ndi.binary_fill_holes(ndi.binary_closing(nb, iterations=3))
            head = nb.copy(); head[int(940 - float(os.environ.get('AH_HEADY', '0.62')) * 874):] = False; head[:, :230] = False
            m = m | head[ROW0:ROW1]
        # bleed the hair luminance outwards (so the mip chain / bilinear filter never mixes in the white background)
        idx = ndi.distance_transform_edt(~m0, return_distances=False, return_indices=True); lb = l[tuple(idx)]
        # round 3: the hull is the shape, the painted mask only trims its (one voxel generous) rim: grow the alpha cut AH_DIL px outwards (tile px, ~1.1 mm each) so the cut never lands INSIDE the hull rim (white fur slivers at the hairline); the luminance is already bled outwards
        md_ = float(os.environ.get('AH_DIL', '8'))
        if md_ > 0: m = ndi.distance_transform_edt(~m0) <= md_
        R = np.clip(lb / mean * 128, 0, 255); G = m * 255.0
        import os as _os
        tp = f'{md}/tie{v}.png'; Bc = (np.asarray(Image.open(tp)) > 127)[ROW0:ROW1] * 255.0 if _os.path.exists(tp) else np.zeros_like(G)   # B = hair tie / bow (recoloured by the palette tie colour)
        im = lambda a: np.asarray(Image.fromarray(a.astype(np.uint8)).resize((512, 512), Image.BILINEAR))
        atlas[ty:ty + 512, tx:tx + 512, 0] = im(R); atlas[ty:ty + 512, tx:tx + 512, 1] = im(G); atlas[ty:ty + 512, tx:tx + 512, 2] = im(Bc)
    atlas[512:, 512:] = [128, 0, 0]
    Image.fromarray(atlas).save(out, optimize=True); print('mean hair lum', round(mean, 1), 'atlas', out)
