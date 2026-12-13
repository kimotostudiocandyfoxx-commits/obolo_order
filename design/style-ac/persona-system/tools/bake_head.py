# persona v5: bake one head of a member's head set (painted on the magenta-shirt bust template, background removed).
# usage: bake_head.py head.png out.webp  -> prints meta JSON: the face's cheek point and width in the layer, its skin
import sys, json, numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, __file__.rsplit('/', 1)[0]); from lab import to_lab, skin, magenta
im = Image.open(sys.argv[1]).convert('RGBA'); h = np.array(im)
mg = magenta(h[..., :3]) & (h[..., 3] > 0)
mg = np.array(Image.fromarray(mg.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 127
# the shirt's top edge: everything of the shirt and below the neckline goes (hair hanging lower stays as it is)
h[..., 3] = np.where(mg, 0, h[..., 3])
# pink spill at the neck: pull magenta-tinted pixels next to the shirt toward the neck's colour by lowering alpha
near = np.array(Image.fromarray(mg.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(9))) > 127
r, g, bb = [h[..., i].astype(float) for i in range(3)]
spill = near & ~mg & ((r + bb) / 2 - g > 40)
h[..., 3] = np.where(spill, h[..., 3] // 3, h[..., 3])
sk = skin(h) & ~near
rows = np.where(sk.sum(1) > 2)[0]
r0, r1 = rows[0], rows[0] + int((rows[-1] - rows[0]) * 0.6)
wid = [(np.where(sk[y])[0].ptp() if sk[y].any() else 0) for y in range(r0, r1)]
cy = r0 + int(np.argmax(wid)); xs = np.where(sk[cy])[0]
ys, xx = np.where(h[..., 3] > 10); x0, y0, x1, y1 = xx.min(), ys.min(), xx.max() + 1, ys.max() + 1
out = Image.fromarray(h).crop((x0, y0, x1, y1))
out.save(sys.argv[2], quality=88, method=6)
lab = to_lab(h[..., :3].astype(float))
print(json.dumps({'w': int(x1 - x0), 'h': int(y1 - y0), 'face': {'cx': float((xs.min() + xs.max()) / 2 - x0), 'cy': float(cy - y0), 'w': float(xs.ptp()), 'top': float(rows[0] - y0)}, 'skinLab': np.median(lab[sk], 0).round(2).tolist()}))
