"""Inner-clothing masks for the 2D chibi figures: undershirt + trousers ('trousers'), boots ('boots'), boot soles ('sole'). Builds on rv.masks()."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from rv import *
def inner_masks(a, m):
    rgb = a[..., :3]; al = a[..., 3] / 255.0; L, C, H = lch(rgb); h, w = L.shape
    yy = np.arange(h)[:, None] * np.ones((1, w)); ytop = m['ytop']
    robe = np.clip(np.maximum.reduce([m['coat'], m['trim'], m['gem'], m['tas'], m['cord']]), 0, 1)
    dark = ss(0.60, 0.50, L) * (1 - ss(0.07, 0.09, C)) * (1 - ss(0.4, 0.8, robe)) * al
    dark = dark * ss(ytop + 30, ytop + 50, yy)
    lab, comps = label(dark > 0.5)
    cx = (np.nonzero(robe.sum(0) > 1)[0].mean())
    keep = np.zeros((h, w))
    for c in comps:
        if len(c) < 150: continue
        p = np.array(c); cyy, cxx = p[:, 0].mean(), p[:, 1].mean()
        if cyy > 0.6 * h or abs(cxx - cx) < 70: keep[p[:, 0], p[:, 1]] = 1
    xx = np.ones((h, 1)) * np.arange(w)[None, :]
    keep = keep * (1 - (yy < 0.62 * h) * ss(60, 72, np.abs(xx - cx)))
    keep = np.maximum(keep, 0) * (box(keep, 1) > 0.2)
    keep = np.clip(box(keep, 1) * 1.6, 0, 1) * al * dark.clip(0, 1) ** 0 * (1 - np.clip(robe * 1.0, 0, 1))
    ybot = np.nonzero((keep > 0.5).sum(1) > 0)[0].max()
    yb0 = ybot - 0.125 * (ybot - ytop) * 1.0 - 0.0
    boots_w = ss(yb0 - 4, yb0 + 4, yy)
    boots = keep * boots_w; trousers = keep * (1 - boots_w)
    # soles: the lowest 9 px of every column of the boots
    sole = np.zeros((h, w))
    for x in np.nonzero((boots > 0.5).sum(0) > 0)[0]:
        ys = np.nonzero(boots[:, x] > 0.5)[0]; sole[max(ys.min(), ys.max() - 9):ys.max() + 1, x] = 1
    sole = sole * boots
    return dict(trousers=trousers, boots=boots * (1 - sole), sole=sole)
if __name__ == '__main__':
    ids = ['d03', 'd05', 'e01', 'e02', 'e03', 'e04', 'e05', 'e07', 'e09', 'e10', 'e11', 'e12']
    cw, ch = 256, 384; sh = Image.new('RGB', (cw * 6, ch * 2), (236, 230, 244))
    for i, f in enumerate(ids):
        a = np.array(Image.open(CH + f + '.webp').convert('RGBA')).astype(float); m = masks(a); im = inner_masks(a, m)
        base = a[..., :3] * 0.5 + np.array([236, 230, 244]) * 0.5 * (1 - a[..., 3:4] / 255)
        for k, c in {'trousers': (255, 160, 0), 'boots': (0, 200, 255), 'sole': (255, 0, 255)}.items(): base = base * (1 - im[k][..., None] * 0.75) + np.array(c) * im[k][..., None] * 0.75
        sh.paste(Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).resize((cw, ch)), ((i % 6) * cw, (i // 6) * ch))
    sh.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../design/spec/moon-core/member-color/robe-variants/masks-inner-12.png'))
