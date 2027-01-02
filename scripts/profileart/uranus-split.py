# Like saturn-split.mjs grid2, but only the background CONNECTED to the sheet edge (or a large enclosed gap) turns white, so cream patches, plaster and the tiny mouth keep their paint.
#   python3 scripts/profileart/uranus-split.py <sheet.webp> <outPrefix> front,side,back,top [gaps]     (gaps = also whiten enclosed background holes, for the stair)
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sheet, pre, names = sys.argv[1:4]; gaps = len(sys.argv) > 4
im = np.asarray(Image.open(sheet).convert('RGB')).astype(np.int16); H, W = im.shape[:2]
bg = np.median(np.concatenate([im[:20, :20].reshape(-1, 3), im[:20, -20:].reshape(-1, 3), im[-20:, :20].reshape(-1, 3), im[-20:, -20:].reshape(-1, 3)]), axis=0)
near = (np.abs(im - bg).max(2) < 16) & (nd.gaussian_filter((im[..., 2] - im[..., 0]).astype(float), 1.2) - (bg[2] - bg[0]) < 7)  # pale lilac is not the cream background
lab, n = nd.label(near); edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
back = np.isin(lab, list(edge))
if gaps:
    sz = nd.sum(near, lab, range(1, n + 1)); back |= np.isin(lab, [i + 1 for i, s in enumerate(sz) if s > 120])
ink = nd.binary_opening(~back, iterations=1)
def cut(v, c):  # middle of the empty run nearest to the centre
    e = np.where(~v)[0]; runs = np.split(e, np.where(np.diff(e) > 1)[0] + 1); runs = [r for r in runs if len(r) > 3 and r[0] > 20 and r[-1] < len(v) - 20 and abs(r.mean() - c) < c * .5]
    return int(min(runs, key=lambda r: abs(r.mean() - c)).mean())
cy = cut(ink.any(1), H / 2); cells = []
for y0, y1 in ((0, cy), (cy, H)):
    cx = cut(ink[y0:y1].any(0), W / 2); cells += [(y0, y1, 0, cx), (y0, y1, cx, W)]
alpha = nd.gaussian_filter((~back).astype(float), .7)[..., None]; out = np.clip(im * alpha + 255 * (1 - alpha), 0, 255).astype(np.uint8)
boxes = []
for y0, y1, x0, x1 in cells:
    ys, xs = np.where(ink[y0:y1, x0:x1]); boxes.append((x0 + xs.min() - 3, y0 + ys.min() - 3, x0 + xs.max() + 4, y0 + ys.max() + 4))
s = 900 / max(max(b[2] - b[0], b[3] - b[1]) for b in boxes); os.makedirs(os.path.dirname(pre), exist_ok=True)
for b, nm in zip(boxes, names.split(',')):
    c = Image.fromarray(out).crop(b); c = c.resize((round(c.width * s), round(c.height * s)), Image.LANCZOS)
    o = Image.new('RGB', (1024, 1024), 'white'); o.paste(c, ((1024 - c.width) // 2, 962 - c.height)); o.save(f'{pre}-{nm}.jpg', quality=94)
print(sheet, [(b[2] - b[0], b[3] - b[1]) for b in boxes], round(s, 2))
