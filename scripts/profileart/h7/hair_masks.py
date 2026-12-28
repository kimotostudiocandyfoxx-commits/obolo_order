#!/usr/bin/env python3
"""Hair masks of a 3-view hair turnaround sheet (h3d-hs-*.webp; neutral mid-grey hair on the bald sheet's layout).
usage: hair_masks.py <sheet.webp> <outdir>   -> outdir/mask{0,1,2}.png (front, side, back, 512x1024 each, 1 = hair), outdir/preview.jpg
View layout (measured on the bald sheet h3d-humansheet.webp and both hair sheets): ground row 940, scale S=874 px per model unit, front centre col 284, side centre col 767.5 (faces LEFT), back centre col 1247."""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
BALD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'design/concepts/moon/profile-art/h3d-humansheet.webp')
def masks(path, bald=None):
    A = np.asarray(Image.open(path).convert('RGB')).astype(float)
    Bd = np.asarray(Image.open(bald or os.environ.get('H7_BALD', BALD)).convert('RGB')).astype(float); bl = Bd @ np.array([0.299, 0.587, 0.114]); bsat = Bd.max(axis=2) - Bd.min(axis=2)
    lum = A @ np.array([0.299, 0.587, 0.114]); sat = A.max(axis=2) - A.min(axis=2)
    grey = (sat < 34) & (lum > 38) & (lum < 214) & ~((bl < 85) & (bsat < 45))   # not the sunglasses / dark clothes of the bald sheet
    rows = np.arange(A.shape[0])[:, None]; grey &= rows < 560           # hair only above the hips (trousers / boots are dark / white anyway)
    # second pass: the hair is the neutral grey of the CORE (eroded) mass; pale grey areas (skin fade, stubble, sheen blobs) are not hair
    core = ndi.binary_erosion(ndi.binary_opening(grey, iterations=2), iterations=5); mean = float(lum[core].mean()) if core.any() else 140.0
    grey &= lum < mean + 42
    out = []
    for v in range(3):
        m = grey[:, v * 512:(v + 1) * 512]
        m = ndi.binary_opening(m, iterations=1); m = ndi.binary_closing(np.pad(m, 20), iterations=14)[20:-20, 20:-20]
        lab, n = ndi.label(m)
        if n:
            sizes = ndi.sum(m, lab, range(1, n + 1)); keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 600]); m = keep
        m = ndi.binary_fill_holes(m); m = ndi.binary_dilation(m, iterations=2)   # take the thin brown outline along the hair edge
        out.append(m)
    return A, out
if __name__ == '__main__':
    sheet, outd = sys.argv[1], sys.argv[2]; os.makedirs(outd, exist_ok=True)
    A, ms = masks(sheet, sys.argv[3] if len(sys.argv) > 3 else None)
    prev = A.copy()
    for v, m in enumerate(ms):
        Image.fromarray((m * 255).astype(np.uint8)).save(f'{outd}/mask{v}.png')
        full = np.zeros(A.shape[:2], bool); full[:, v * 512:(v + 1) * 512] = m
        prev[full] = prev[full] * 0.5 + np.array([255, 0, 255]) * 0.5
    Image.fromarray(prev.astype(np.uint8)).save(f'{outd}/preview.jpg', quality=85)
    print('mask px', [int(m.sum()) for m in ms])
