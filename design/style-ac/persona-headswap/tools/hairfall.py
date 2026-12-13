# composite mask for a long-hair body: the generation mask plus the old hair the repaint removed next to it
# (where the body and the repaint differ strongly, near the head, connected to the mask)
# usage: hairfall.py body.alpha.png mask.png repaint.alpha.png out_mask.png
import sys, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
b = np.array(Image.open(sys.argv[1]).convert('RGBA')).astype(float)
m = np.array(Image.open(sys.argv[2]).convert('L')) > 127
r = np.array(Image.open(sys.argv[3]).convert('RGBA').resize((b.shape[1], b.shape[0]))).astype(float)
ys, xs = np.where(m); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); w = x1 - x0
band = np.zeros_like(m); band[y0:min(b.shape[0], y0 + int((y1 - y0) * 1.6)), max(0, x0 - int(w * .6)):min(b.shape[1], x1 + int(w * .6))] = True
d = np.abs(b[..., :3] - r[..., :3]).mean(-1) + np.abs(b[..., 3] - r[..., 3]) * 0.5
d = ndimage.uniform_filter(d, 9)
diff = ((d > 45) & (b[..., 3] > 60) | (b[..., 3] - r[..., 3] > 30)) & band  # changed, or hair that became background
lab, n = ndimage.label(diff | m)
keep = np.isin(lab, np.unique(lab[m]))
keep = ndimage.binary_closing(keep, iterations=6) | m
Image.fromarray((keep * 255).astype(np.uint8)).save(sys.argv[4])
print(sys.argv[3].split('/')[-2:], 'added px', int((keep & ~m).sum()))
