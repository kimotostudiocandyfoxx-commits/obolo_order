# persona v5: bake one head of a member's head set (painted on the magenta-shirt bust template, background removed).
# usage: bake_head.py head.png out.webp  -> prints meta JSON: the face's cheek point and width in the layer, its skin
import sys, json, numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, __file__.rsplit('/', 1)[0]); from lab import to_lab, skin, magenta
im = Image.open(sys.argv[1]).convert('RGBA'); h = np.array(im)
mg = magenta(h[..., :3]) & (h[..., 3] > 0)
# only the shirt: magenta parts that reach the bottom of the picture (never the lips or a blush)
from scipy import ndimage
_l, _n = ndimage.label(mg); _bot = set(np.unique(_l[-6:])) - {0}; mg = np.isin(_l, list(_bot))
mg = np.array(Image.fromarray(mg.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 127
# the shirt's top edge: everything of the shirt and below the neckline goes (hair hanging lower stays as it is)
h[..., 3] = np.where(mg, 0, h[..., 3])
# pink spill at the neck: pull magenta-tinted pixels next to the shirt toward the neck's colour by lowering alpha
near = np.array(Image.fromarray(mg.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(9))) > 127
r, g, bb = [h[..., i].astype(float) for i in range(3)]
spill = near & ~mg & ((r + bb) / 2 - g > 40)
h[..., 3] = np.where(spill, h[..., 3] // 3, h[..., 3])
from scipy import ndimage
lb, nn = ndimage.label(h[..., 3] > 10)
if nn > 1:
    keep = lb == (1 + int(np.argmax(ndimage.sum(h[..., 3] > 10, lb, range(1, nn + 1)))))
    h[..., 3] = np.where(keep, h[..., 3], 0)
lab = to_lab(h[..., :3].astype(float))
body = (h[..., 3] > 10) & ~near
by, bx = np.where(body)
top = by.min(); shirt = np.where(mg.sum(1) > 40)[0]; chin = shirt.min() if len(shirt) else by.max()
# the face's skin colour from a patch in the middle of the face (between the top of the head and the shirt)
fy = int(top + (chin - top) * 0.36); fx = int(np.median(bx[(by > fy - 5) & (by < fy + 5)]))
core = np.zeros_like(body); core[fy - 12:fy + 12, fx - 18:fx + 18] = True; core &= body
skl = np.median(lab[core], 0)
sk = body & (np.linalg.norm(lab - skl, axis=-1) < 20)
rows = np.where(sk.sum(1) > 2)[0]
r0, r1 = rows[0], rows[0] + int((rows[-1] - rows[0]) * 0.6)
wid = [(np.ptp(np.where(sk[y])[0]) if sk[y].any() else 0) for y in range(r0, r1)]
cy = r0 + int(np.argmax(wid)); xs = np.where(sk[cy])[0]
ys, xx = np.where(h[..., 3] > 10); x0, y0, x1, y1 = xx.min(), ys.min(), xx.max() + 1, ys.max() + 1
out = Image.fromarray(h).crop((x0, y0, x1, y1))
out.save(sys.argv[2], quality=88, method=6)
print(json.dumps({'w': int(x1 - x0), 'h': int(y1 - y0), 'face': {'cx': float((xs.min() + xs.max()) / 2 - x0), 'cy': float(cy - y0), 'w': float(np.ptp(xs)), 'top': float(rows[0] - y0)}, 'skinLab': skl.round(2).tolist()}))
