# Side pictures of dog, cat, hamster, deer, rabbit: the far front panel stood apart with a dark gap, and Tripo split the front trim off the robe. Here the robe front becomes ONE closed edge: everything in front of the near trim's own outline
# (below the tassels) is removed, so the near band's painted outline is the silhouette; the right picture = the mirrored side picture (rabbit: its own right picture, done with its own points).      python3 close-front.py [check.jpg]
import sys, os, numpy as np
from PIL import Image, ImageOps
V = os.path.dirname(os.path.abspath(__file__)) + '/../a3d-refs/v3/'
# (y, x) of the near band's outline; first y = the tassels' lower end
P = {'dog-side': [(757, 305), (930, 309), (1080, 314), (1189, 319)], 'cat-side': [(765, 275), (960, 267), (1110, 266), (1222, 265)], 'hamster-side': [(799, 331), (990, 334), (1140, 338), (1209, 343)], 'deer-side': [(773, 340), (960, 341), (1110, 342), (1220, 343)], 'rabbit-right': [(823, 335), (1020, 335), (1210, 339)], 'rabbit-side': [(823, 352), (1020, 351), (1170, 355), (1219, 358)]}
def close(im, pts):
    a = np.asarray(im.convert('RGB')).astype(float); L = a @ [.3, .59, .11]; ys = np.arange(pts[0][0], pts[-1][0] + 14); g = np.interp(ys, [p[0] for p in pts], [p[1] for p in pts]); xs = []
    for y, x in zip(ys, g):
        x0 = int(round(x)); r = a[y, x0 - 8:x0 + 16]; cream = (L[y, x0 - 8:x0 + 16] > 205) & (r[:, 0] - r[:, 2] > 12); run = np.convolve(cream, np.ones(5), 'valid') >= 5; xs.append(x0 - 8 + int(np.argmax(run)) if run.any() else np.nan)
    q = np.array(xs, float); ok = np.isfinite(q)  # the cream band's left border, as a smooth curve; the painted outline = the 3 px in front of it
    for _ in range(4): c = np.polyfit(ys[ok] - 1000, q[ok], 3); e = np.abs(np.polyval(c, ys - 1000) - q); ok = np.isfinite(q) & (e < 2)
    xs = np.polyval(c, ys - 1000) - 1.2; out = a.copy()
    for y, x in zip(ys, xs):
        X = np.arange(a.shape[1]); w = np.clip((x - 2.2 - X) / 1.5, 0, 1)[:, None]; w[X < x - 110] = 1 if y > 0 else 0; out[y] = a[y] * (1 - w) + 255 * w
    return Image.fromarray(np.clip(out, 0, 255).astype('uint8'))
if __name__ == '__main__':
    for n, pts in P.items():
        src = Image.open(V + n + '.jpg'); im = ImageOps.mirror(close(ImageOps.mirror(src), pts)) if n == 'rabbit-right' else close(src, pts); im.save(V + n + '.jpg', quality=95)
        if 'rabbit' not in n: ImageOps.mirror(im).save(V + n.replace('side', 'right') + '.jpg', quality=95)
