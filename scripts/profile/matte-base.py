# Cuts the cream background out of a default-profile base picture (design art is on an opaque cream card; the app draws the figure on its own backgrounds).
#   python3 scripts/profile/matte-base.py <src dir with <animal>.webp> <out dir> dog cat rabbit ...     (needs numpy, scipy, pillow; writes <animal>.webp with alpha + <animal>.dbg.png on dark blue)
# Method: the border colour is the background; flood the loosely matching pixels from the border, a second tolerant pass (<= 22 px from the first) takes faint halos, enclosed gaps are NOT cut (the 8 figures have none),
# a 2 px band at the edge is un-mixed against the local background (alpha from the colour distance, colour = the figure's own). Result checked at 2x on a dark ground for all 8 animals (PROFILE-FLOW.md, Pictures).
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi

def matte(src, dst, dbg=None):
    im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
    h, w, _ = im.shape
    border = np.concatenate([im[:12].reshape(-1,3), im[-12:].reshape(-1,3), im[:, :12].reshape(-1,3), im[:, -12:].reshape(-1,3)])
    bg0 = np.median(border, axis=0)
    # 1. outer background: loosely bg-like pixels connected to the border
    loose = (np.abs(im - bg0) <= np.array([7, 7, 9])).all(2)
    lab, n = ndi.label(loose)
    touch = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); touch = touch[touch > 0]
    outer = np.isin(lab, touch)
    # a second, more tolerant pass: faint shading / ghost halo in the background next to the figure (never further than 22 px from the plain background, so it cannot run into a white fur interior)
    near_out = ndi.distance_transform_edt(~outer) <= 22
    loose2 = ((np.abs(im - bg0) <= np.array([26, 26, 30])).all(2)) & near_out
    lab_b, _ = ndi.label(loose2 | outer)
    tb = np.unique(lab_b[outer]); tb = tb[tb > 0]
    outer = np.isin(lab_b, tb) & (loose2 | outer)
    # 2. local background estimate (nearest outer pixel), tight match -> enclosed holes
    _, (iy, ix) = ndi.distance_transform_edt(~outer, return_indices=True)
    est = im[iy, ix]
    tight = (np.abs(im - est) <= np.array([3.2, 3.2, 4.2])).all(2)
    # only far-from-fur-ish: the hole must be at least `min_area` px
    lab2, n2 = ndi.label(tight)
    area = ndi.sum(np.ones_like(lab2), lab2, index=np.arange(1, n2 + 1))
    big = np.zeros(n2 + 1, bool); big[1:] = area >= 500
    holes = np.zeros_like(outer)
    bgm = outer | holes
    # smooth: drop tiny specks of fg inside bg, and of bg inside fg
    fg = ~bgm
    fg = ndi.binary_opening(fg, iterations=1)
    lf, nf = ndi.label(fg); sizes = ndi.sum(np.ones_like(lf), lf, index=np.arange(1, nf + 1))
    keep = np.zeros(nf + 1, bool); keep[1:] = sizes >= 2000  # the figure (+ big parts); stray specks gone
    fg = keep[lf]
    fg = ndi.binary_fill_holes(fg) if False else fg
    # 3. soft edge by unmixing against the local background (band of 2 px around the hard mask)
    near = ndi.binary_dilation(fg, iterations=2) & ~ndi.binary_erosion(fg, iterations=1)
    inner = ndi.binary_erosion(fg, iterations=3)
    _, (jy, jx) = ndi.distance_transform_edt(~inner, return_indices=True)
    C = im[jy, jx]  # colour of the figure just inside
    d = C - est
    num = ((im - est) * d).sum(2); den = (d * d).sum(2) + 1e-3
    a = np.clip(num / den, 0, 1)
    alpha = np.where(near, a, fg.astype(np.float32))
    alpha = np.where(fg & ~near, 1.0, alpha)
    alpha = np.where(~fg & ~near, 0.0, alpha)
    # colour: remove the cream from the edge pixels
    out = im.copy()
    m = near & (alpha > 0.02)
    aa = np.maximum(alpha, 0.02)[..., None]
    F = (im - (1 - aa) * est) / aa
    out[m] = np.clip(F[m], 0, 255)
    # under alpha 0 keep the figure's nearest colour (no cream halo when scaled)
    out[alpha <= 0.02] = C[alpha <= 0.02]
    rgba = np.dstack([out, alpha * 255]).round().astype(np.uint8)
    Image.fromarray(rgba, 'RGBA').save(dst, 'WEBP', quality=92, alpha_quality=95, method=6)
    if dbg:
        bgc = np.array([40, 35, 90], np.float32)
        comp = rgba[..., :3] * (rgba[..., 3:] / 255.0) + bgc * (1 - rgba[..., 3:] / 255.0)
        Image.fromarray(comp.astype(np.uint8)).save(dbg)
    return float(fg.mean()), int(holes.sum()), n2

if __name__ == '__main__':
    for a in sys.argv[3:]:
        print(a, matte(f'{sys.argv[1]}/{a}.webp', f'{sys.argv[2]}/{a}.webp', f'{sys.argv[2]}/{a}.dbg.png'))
