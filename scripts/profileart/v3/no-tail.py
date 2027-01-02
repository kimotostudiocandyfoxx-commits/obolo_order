# Dog and cat body pictures WITHOUT the tail (like koala and fox): the tail hid the robe back, so Tripo smeared its outline onto the robe. The tail comes from the earlier body as its own mesh on the tail bone.
# Rabbit: the upright ear's right picture showed a second full pink inside, so the ear got two; the side of the ear is plain fur now.      python3 no-tail.py   (reads a3d-refs/v3, writes <a>-{back,side,right}-nt.jpg / rabbit-right.jpg)
import os, numpy as np
from PIL import Image, ImageOps
from scipy.ndimage import binary_dilation, gaussian_filter, label, binary_fill_holes, map_coordinates
V = os.path.dirname(os.path.abspath(__file__)) + '/../a3d-refs/v3/'; L = lambda n: np.asarray(Image.open(V + n + '.jpg').convert('RGB')).astype(float); S = lambda a, n: Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(V + n + '.jpg', quality=95); rng = np.random.default_rng(1)
def fill(a, m, src=None):
    """smooth membrane from the rim of the hole + the fine grain of the surrounding cloth"""
    o = a.copy(); ys, xs = np.where(m); y0, y1, x0, x1 = ys.min() - 3, ys.max() + 4, xs.min() - 3, xs.max() + 4; b = o[y0:y1, x0:x1].copy(); k0 = m[y0:y1, x0:x1]; k = k0 | (binary_dilation(b.mean(2) < 190, iterations=2) & binary_dilation(k0, iterations=14)); b[k] = b[~k].mean(0)  # outlines next to the hole are no colour source
    for s in (24, 12, 6, 3):  # coarse to fine relaxation
        for _ in range(60): g = np.stack([gaussian_filter(b[..., c], s) for c in range(3)], -1); b[k] = g[k]
    im_, sx, sy, sw, sh = src; gr = im_[sy:sy + sh, sx:sx + sw]; gr = np.pad(gr, ((0, max(0, y1 - y0 - sh)), (0, max(0, x1 - x0 - sw)), (0, 0)), mode='reflect')[:y1 - y0, :x1 - x0]
    d = gr - np.stack([gaussian_filter(gr[..., c], 5) for c in range(3)], -1); b[k] += np.clip(d, -12, 12)[k]; o[y0:y1, x0:x1][k0] = b[k0]; return o
# dog back: everything furry on the robe back
a = L('dog-back'); z = np.zeros(a.shape[:2], bool); z[705:1050, 432:660] = 1; m = z & ((a[..., 0] - a[..., 2] > 18) | (a.mean(2) < 165)); lb, n = label(binary_dilation(m, iterations=3)); k = 1 + np.argmax(np.bincount(lb.ravel())[1:]); m = binary_fill_holes(binary_dilation(lb == k, iterations=16)); m[:708] = 0; m[708:745, :440] = 0; m[708:745, 640:] = 0; a = fill(a, m, (L('fox-back'), 420, 800, 190, 300)); xs = np.arange(474, 552)
for x in xs: y = 722 - 16.5 * ((x - 512) / 37) ** 2; Y = np.arange(int(y) - 4, int(y) + 6); k = np.clip(2 - np.abs(Y - y), 0, 1)[:, None] * .9; a[Y, x] = a[Y, x] * (1 - k) + np.array([105, 92, 88.]) * k
S(a, 'dog-back-nt')
INK = np.array([92, 66, 54.])
def line(a, ys, xs, w=1.4):
    for y, x in zip(ys, xs): X = np.arange(int(x) - 5, int(x) + 6); k = np.clip(w + .5 - np.abs(X - x), 0, 1)[:, None]; a[y, X] = a[y, X] * (1 - k) + INK * k
# dog side: white behind the robe's back outline, the outline redrawn where the tail crossed it
a = L('dog-side'); ys = np.arange(700, 1034); xs = np.interp(ys, [690, 880, 960, 1020, 1040], [563.5, 606.5, 624.5, 637, 641.5])
for y, x in zip(ys, xs): a[y, int(round(x)) + 2:] = 255
k = (ys > 870); line(a, ys[k], xs[k]); S(a, 'dog-side-nt'); ImageOps.mirror(Image.open(V + 'dog-side-nt.jpg')).save(V + 'dog-right-nt.jpg', quality=95)
# cat side: white below the hem's outline and behind the robe
a = L('cat-side'); X = np.arange(503, a.shape[1]); hb = np.interp(X, [503, 550, 580, 632, 640], [1203, 1190, 1179, 1152, 1000])
for x, y in zip(X, hb): a[int(round(y)) + 1:1335, x] = 255
S(a, 'cat-side-nt'); ImageOps.mirror(Image.open(V + 'cat-side-nt.jpg')).save(V + 'cat-right-nt.jpg', quality=95)
# cat back: the fox's clean robe back / trousers (same robe, 14 px higher on the cat) where the tail hung; white between the boots
a = L('cat-back'); f = np.roll(L('fox-back'), -14, axis=0); W = np.zeros(a.shape[:2]); W[985:1268, 452:576] = 1; W = gaussian_filter(W, 2.5)[..., None]
off = (a[1000:1130, 420:445].mean((0, 1)) - f[1000:1130, 420:445].mean((0, 1))); f2 = f.copy(); f2[:1176] += off; a = a * (1 - W) + f2 * W; a[1268:1446, 446:580] = 255; line(a, np.arange(1268, 1440), np.full(172, 445.5), .6); line(a, np.arange(1268, 1440), np.full(172, 580.5), .6); S(a, 'cat-back-nt')
# rabbit right: the pink inside of the upright ear becomes fur
a = L('rabbit-right'); z = np.zeros(a.shape[:2], bool); z[95:350, 540:635] = 1; m = z & (a[..., 0] - a[..., 1] > 28) & (a[..., 0] > 165); dk = (a.mean(2) < 165) & (a[..., 0] < 165); lb, n = label(dk, np.ones((3, 3))); big = np.bincount(lb.ravel()) > 70; big[0] = False; m |= z & dk & ~big[lb]; m = binary_dilation(m, iterations=5) & z & ~binary_dilation(big[lb], iterations=3); S(fill(a, m, (a, 530, 400, 110, 130)), 'rabbit-right')
# cat side: the robe's hem had a pleat seam with a step near the back (it became a notch in the body); the band left of it is continued along the hem's own curve to the back outline
a = L('cat-side-nt'); hem = np.polyfit([450, 500, 550, 632], [1207, 1200.5, 1189.5, 1155], 3); bx = lambda x: np.polyval(hem, x); o = a.copy(); xe = lambda y: np.interp(y, [900, 1000, 1080, 1152], [574, 597, 616, 632])
for x in range(545, 640):
    k = 76; d = bx(x) - bx(x - k); ys = np.arange(960, 1215); src = np.clip(ys - d, 0, a.shape[0] - 1); y0 = src.astype(int); f = (src - y0)[:, None]; col = a[y0, x - k] * (1 - f) + a[np.minimum(y0 + 1, a.shape[0] - 1), x - k] * f
    w = np.clip((xe(ys) - 3.5 - x) / 2, 0, 1) * np.clip((x - 545) / 10, 0, 1) * np.clip((ys - 960) / 20, 0, 1); below = ys > bx(x) + 3; w = np.where(below & (x > 500), 0, w); o[ys, x] = o[ys, x] * (1 - w[:, None]) + col * w[:, None]; o[ys[below & (x > 560)], x] = 255
S(o, 'cat-side-nt'); ImageOps.mirror(Image.open(V + 'cat-side-nt.jpg')).save(V + 'cat-right-nt.jpg', quality=95)
# ... and the side picture's hem rose 60 px to the back while the back picture's hem hangs at y 1215: the back part is stretched down to meet it
a = L('cat-side-nt'); o = a.copy()
for x in range(452, 646):
    sft = 40 * min(1, (x - 452) / 180) ** 1.4; top, bot = 860, bx(min(x, 632)) + 5; ys = np.arange(top, int(bot + sft) + 3); src = np.where(ys <= bot + sft, top + (ys - top) * (bot - top) / (bot + sft - top), ys - sft); y0 = src.astype(int); f = (src - y0)[:, None]; o[ys, x] = a[y0, x] * (1 - f) + a[y0 + 1, x] * f
    if x > 556: o[int(bot + sft) + 2:1330, x] = 255
legs = np.s_[1196:1330, 452:560]; S(o, 'cat-side-nt'); ImageOps.mirror(Image.open(V + 'cat-side-nt.jpg')).save(V + 'cat-right-nt.jpg', quality=95)

# wolf: the same: the robe back and trousers of the fox picture where the tail hung (hem 14 px higher), the side picture white behind the robe; the tail of wolfNtripo3 becomes its own mesh
a = L('wolf-back'); f = np.roll(L('fox-back'), -14, axis=0); W = np.zeros(a.shape[:2]); W[868:1282, 392:630] = 1; W = gaussian_filter(W, 3)[..., None]; off = a[900:1080, 360:392].mean((0, 1)) - f[900:1080, 360:392].mean((0, 1)); f2 = f.copy(); f2[:1160] += off; a = a * (1 - W) + f2 * W
b = L('wolf-back'); a[1282:] = b[1282:]; m = np.zeros(a.shape[:2], bool); m[1268:1365, 462:556] = 1; a[m] = 255; 
for x0, x1, xs_ in ((430, 463, 462), (555, 590, 556)):  # the cuff tops beside the tail tip
    g = f[1268:1340, x0 - 2 if x0 < 500 else x0 + 2:][:, :x1 - x0]; fringe = (b[1268:1340, x0:x1].mean(2) < 120) | (b[1268:1340, x0:x1, 2] > b[1268:1340, x0:x1, 0] + 22); k = binary_dilation(fringe, iterations=3); q = a[1268:1340, x0:x1]; q[k] = g[k]
S(a, 'wolf-back-nt')
a = L('wolf-side'); ys = np.arange(860, 1180); xs = np.interp(ys, [860, 950, 1050, 1100, 1146], [601, 618, 637, 646, 653.5])
for y, x in zip(ys, xs):
    if y < 1146: a[y, int(round(x)) + 2:] = 255
X = np.arange(566, 1024); hb = np.interp(X, [566, 600, 640, 654, 660], [1174, 1167, 1155, 1148, 860])
for x, y in zip(X, hb): a[int(round(y)) + 2:1400, x] = 255
line(a, ys[ys < 1146], xs[ys < 1146]); import importlib.util; sp = importlib.util.spec_from_file_location('cf', os.path.dirname(os.path.abspath(__file__)) + '/close-front.py'); cf = importlib.util.module_from_spec(sp); sp.loader.exec_module(cf)
a = np.asarray(cf.close(Image.fromarray(np.clip(a, 0, 255).astype('uint8')), [(772, 318), (960, 311), (1180, 303)])).astype(float); S(a, 'wolf-side-nt'); ImageOps.mirror(Image.open(V + 'wolf-side-nt.jpg')).save(V + 'wolf-right-nt.jpg', quality=95)
