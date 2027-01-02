# uranusV3 (two painted rings seen from above) -> polar strips public/uranus-balloon/ring-{top,saucer}.webp (u = angle, top row = inner edge), edges followed per angle so the band is straight.
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, map_coordinates
im = np.asarray(Image.open('design/concepts/moon/profile-art/uranus-uranusV3.webp').convert('RGB')).astype(float); bg = np.median(im[:20, :20].reshape(-1, 3), 0); ink = np.abs(im - bg).max(2) > 40
H, W = ink.shape; N, M = 2048, 256
for nm, x0, x1 in (('top', 0, W // 2), ('saucer', W // 2, W)):
    ys, xs = np.where(ink[:, x0:x1]); cx, cy = x0 + (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2; t = np.arange(N) / N * 2 * np.pi
    ins, outs = [], []
    for a in t:
        r = np.arange(60, 375); v = ink[np.clip((cy + np.sin(a) * r).astype(int), 0, H - 1), np.clip((cx + np.cos(a) * r).astype(int), 0, W - 1)]; r = r[v & (cx + np.cos(a) * r >= x0) & (cx + np.cos(a) * r < x1)]; ins.append(r.min()); outs.append(r.max())
    i, o = gaussian_filter1d(ins, 12, mode='wrap') + 2, gaussian_filter1d(outs, 12, mode='wrap') - 2; rr = i[None] + (o - i)[None] * np.linspace(0, 1, M)[:, None]
    Y, X = cy + np.sin(t)[None] * rr, cx + np.cos(t)[None] * rr
    Image.fromarray(np.stack([map_coordinates(im[..., c], [Y, X], order=1) for c in range(3)], -1).clip(0, 255).astype(np.uint8)).resize((1024, 128), Image.LANCZOS).save(f'apps/web/public/uranus-balloon/ring-{nm}.webp', quality=90)
    print(nm, 'inner/outer', round(float(i.mean() / o.mean()), 3))
