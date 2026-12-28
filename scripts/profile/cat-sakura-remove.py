#!/usr/bin/env python3
"""Removes the small white five-petal cherry blossom beside the cat's pearl clasp from the 2D cat art (owner request: the cat's badge = pearl + tassels like the other animals).

  python3 scripts/profile/cat-sakura-remove.py            (from the repo root; needs numpy, scipy, pillow; idempotent: skips art that no longer has the blossom)

Method (local inpainting, everything outside the blossom's mask is untouched):
  * mask = hand-traced blossom polygon (1024x1536 art coordinates) grown 5 px, minus the pearl ring disc (r <= 28.5 around (503.5, 682)); ring + pearl stay original.
  * band / lapel part (mask above the band's lower dark outline): the clasp is mirror-symmetric, so the content is the LEFT side mirrored about x = 503.5 (the band end, its lattice, outline, lapel wedge, fur edge),
    lowered by 3.5 px away from the ring (the right band sits 3.5 px lower than the mirrored left one; smooth ramp r 29..38 around the ring so the pearl-side join stays put), then gradient-domain (Poisson) blended into the surroundings.
  * robe part (below the band outline): low-frequency colour from the clean lavender robe around + the real robe texture (high-pass of a shifted copy of nearby robe, clipped +-7).
  * the region map (both copies) is relabelled from the same mirror (band part gets the mirrored left side's labels: trim / robe / fixed outline), the robe part gets robe.
Outputs: g12-cat (animal-robe + moon/profile-art copies), the 3D reference scripts/profileart/a3d-refs/cat-front.jpg, apps/web/public/profile-default/cat.webp (matte-base.py on the patched art, lossless intermediate), cat.thumb.webp (old thumb + downscaled delta),
both cat.region.png. Afterwards: node scripts/profile/region-stats.mjs (regionStats.json) and the QA sheet scripts.
"""
import sys, os, subprocess, tempfile
import numpy as np
import scipy.sparse as sp, scipy.sparse.linalg as spl
from scipy import ndimage as ndi
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
CX, RC = 503.5, (503.5, 682.0)          # mirror axis, pearl ring centre
R_RING = 28.5                            # protected ring disc
DY = 3.5                                 # right band is lower than the mirrored left one
POLY = [(546.3,639),(550,640.4),(555.7,648.6),(555.4,658.6),(564,657),(571.4,659),(575,666.4),(573.6,671.4),(567.9,674.3),(560.7,675),(564,680.7),(567,688),(563.6,697.9),(560,697),(554,693.6),(550,691),(547,688),(546.4,681.4),(542.9,686.4),(534,691.4),(531,693),(532,687),(533,682),(530.7,672),(528.6,665),(525,662),(521.4,661.4),(520.7,657),(519,654),(524,653.6),(531.4,653.6),(534,651.4),(540,645.7),(542.9,642)]
BOX = (625, 720, 500, 600)               # y0, y1, x0, x1 working window
GROW = 5

def ylo(x): return 670 - (x - 578) * 0.317          # centre line of the band's lower outline

def has_blossom(a):
    p = a[668:676, 543:551].reshape(-1, 3).astype(float).mean(0)   # the blossom's red-pink centre
    return p[0] > 225 and p[1] < 175 and p[2] < 175

def poisson(tgt, srcp, mask):
    ys, xs = np.nonzero(mask); idx = -np.ones(mask.shape, int); idx[ys, xs] = np.arange(len(ys))
    n = len(ys); A = sp.lil_matrix((n, n)); b = np.zeros((n, 3))
    for i, (y, x) in enumerate(zip(ys, xs)):
        A[i, i] = 4
        for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
            yy, xx = y + dy, x + dx
            b[i] += srcp[y, x] - srcp[yy, xx]
            if mask[yy, xx]: A[i, idx[yy, xx]] = -1
            else: b[i] += tgt[yy, xx]
    A = A.tocsc(); out = tgt.copy()
    for k in range(3): out[ys, xs, k] = spl.spsolve(A, b[:, k])
    return out

def geometry(h, w):
    ys, xs = np.mgrid[0:h, 0:w]
    r = np.hypot(xs - RC[0], ys - RC[1])
    pm = Image.new('L', (w, h), 0); ImageDraw.Draw(pm).polygon(POLY, fill=255)
    m = ndi.binary_dilation(np.array(pm) > 0, iterations=GROW) & (r > R_RING)
    zr = m & (ys > ylo(xs) + 3.5) & (xs < 590)          # robe part
    return m, zr, ys, xs

def mirror_coords(box, r0=29, r1=38):
    y0, y1, x0, x1 = box
    ys, xs = np.mgrid[y0:y1, x0:x1].astype(float)
    r = np.hypot(xs - RC[0], ys - RC[1]); t = np.clip((r - r0) / (r1 - r0), 0, 1); t = t * t * (3 - 2 * t)
    return ys - DY * t, 2 * CX - xs

def patch_rgb(arr):
    """arr: HxWx3 uint8 of the cat art (1024x1536 geometry). returns (new uint8 array, mask, robe part mask)"""
    h, w = arr.shape[:2]; src = arr.astype(float)
    m, zr_full, _, _ = geometry(h, w)
    y0, y1, x0, x1 = BOX; tgt = src[y0:y1, x0:x1]; mm = m[y0:y1, x0:x1]; zr = zr_full[y0:y1, x0:x1]
    sy, sx = mirror_coords(BOX)
    mi = np.stack([ndi.map_coordinates(src[..., k], [sy, sx], order=1, mode='nearest') for k in range(3)], -1)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    sh = np.stack([ndi.map_coordinates(src[..., k], [yy + 27, xx + 16], order=1) for k in range(3)], -1)   # robe texture donor
    r = np.hypot(xx - RC[0], yy - RC[1])
    valid = ndi.binary_dilation(zr, iterations=14) & ~ndi.binary_dilation(mm, iterations=2) & (yy > ylo(xx) + 5) & (tgt[..., 2] > tgt[..., 1] + 35) & (r > 36)
    low = None; ok = None
    for sg in (5, 9, 16):
        wt = ndi.gaussian_filter(valid.astype(float), sg)
        num = np.stack([ndi.gaussian_filter(tgt[..., k] * valid, sg) for k in range(3)], -1)
        cand = num / np.maximum(wt[..., None], 1e-6)
        if low is None: low, ok = cand, wt > 0.02
        else: low = np.where(ok[..., None], low, cand); ok = ok | (wt > 0.02)
    tex = sh - np.stack([ndi.gaussian_filter(sh[..., k], 3) for k in range(3)], -1)
    fill = low + np.clip(tex, -7, 7)
    fz = ndi.gaussian_filter(zr.astype(float), 0.8)[..., None]
    work = tgt * (1 - fz) + fill * fz
    zb = mm & ~zr
    out = poisson(work, mi, zb); out = np.where(zb[..., None], out, work)
    res = arr.copy(); res[y0:y1, x0:x1] = np.clip(np.rint(out), 0, 255).astype(np.uint8)
    return res, m, zr_full

def relabel(ids, m, zr, img):
    """ids: HxW region ids (0 fixed, 1 robe, 2 trim ...) of the OLD map; img: the NEW art (uint8 RGB).
    Prior = the mirrored left side's labels (band part) / robe (robe part); every pixel is then checked against a colour k-NN trained on the labelled pixels around the patch
    (so a pixel that looks like robe is robe, whatever the mirror said; trim stays trim only inside the mirrored band; dark outline / fur stay fixed)."""
    from scipy.spatial import cKDTree
    h, w = ids.shape; y0, y1, x0, x1 = BOX
    sy, sx = mirror_coords(BOX)
    mir = ids[np.clip(np.rint(sy).astype(int), 0, h - 1), np.clip(np.rint(sx).astype(int), 0, w - 1)]
    out = ids.copy(); sub = out[y0:y1, x0:x1]
    zr_s = zr[y0:y1, x0:x1]; zb = (m & ~zr)[y0:y1, x0:x1]
    prior = np.where(zr_s, 1, mir)
    # training pixels: labelled pixels near the patch, outside the grown mask, only labels 0/1/2
    Y, X = np.mgrid[y0 - 40:y1 + 40, x0 - 60:x1 + 60]
    near = ndi.binary_dilation(m, iterations=7)[y0 - 40:y1 + 40, x0 - 60:x1 + 60]
    lab = ids[y0 - 40:y1 + 40, x0 - 60:x1 + 60]; im = img[y0 - 40:y1 + 40, x0 - 60:x1 + 60].astype(float)
    tr = ~near & (lab <= 2)
    tree = cKDTree(im[tr]); tl = lab[tr]
    _, nn = tree.query(img[y0:y1, x0:x1][m[y0:y1, x0:x1]].astype(float), k=11)
    votes = tl[nn]; knn = np.array([np.bincount(v, minlength=3).argmax() for v in votes])
    pr = prior[m[y0:y1, x0:x1]]
    # robe-looking -> robe; else mirrored fixed stays fixed, mirrored trim stays trim, mirrored robe stays robe unless it looks fixed
    lab_new = np.where(knn == 1, 1, np.where(pr == 0, 0, np.where(pr == 2, 2, np.where(knn == 0, 0, 1))))
    sub[m[y0:y1, x0:x1]] = lab_new
    # a notch of fixed label inside the mirrored band (mirror of a fur tuft): trim-looking pixels inside the closed band are trim
    clo = ndi.binary_closing(sub == 2, structure=np.ones((3, 3), bool), iterations=3)
    tkn = np.zeros(sub.shape, int); mk = m[y0:y1, x0:x1]
    _, nn2 = tree.query(img[y0:y1, x0:x1][mk].astype(float), k=11); tkn[mk] = np.array([np.bincount(tl[v], minlength=3).argmax() for v in nn2])
    sub[mk & clo & (sub == 0) & (tkn == 2)] = 2
    # the blossom's soft halo / the exclusion margin the region builder left around it (label 0 beside the patch, e.g. the band end by the pearl, the robe by the ring):
    # take the mirrored left side's label where the colour k-NN agrees with it (trim stays trim, robe stays robe; outline / fur / ring halo stay fixed)
    pm = Image.new('L', (w, h), 0); ImageDraw.Draw(pm).polygon(POLY, fill=255)
    ys, xs = np.mgrid[y0:y1, x0:x1]
    wide = (ndi.binary_dilation(np.array(pm) > 0, iterations=18)[y0:y1, x0:x1]) & ~m[y0:y1, x0:x1] & (np.hypot(xs - RC[0], ys - RC[1]) > 31) & (ids[y0:y1, x0:x1] == 0)
    if wide.any():
        _, nn = tree.query(img[y0:y1, x0:x1][wide].astype(float), k=11)
        votes = tl[nn]; kn = np.array([np.bincount(v, minlength=3).argmax() for v in votes]); ag = np.array([np.bincount(v, minlength=3).max() for v in votes]) >= 8
        mm_ = mir[wide]; take = (mm_ > 0) & (kn == mm_) & ag
        cur = sub[wide]; cur[take] = mm_[take]; sub[wide] = cur
    return out

def p(*a): return os.path.join(ROOT, *a)

def main():
    g12 = p('design/concepts/animal-robe/final-set12/g12-cat.webp')
    img = np.array(Image.open(g12).convert('RGB'))
    if not has_blossom(img): print('g12-cat: no blossom, nothing to do'); return
    new, m, zr = patch_rgb(img)
    print('patched', int(m.sum()), 'px (robe part', int(zr.sum()), ')')
    # 1. concept sources (lossy like the originals) + the 3D reference
    for f in (g12, p('design/concepts/moon/profile-art/g12-cat.webp')):
        if os.path.exists(f): Image.fromarray(new).save(f, 'WEBP', quality=95, method=6)
    ref = p('scripts/profileart/a3d-refs/cat-front.jpg')
    if os.path.exists(ref):
        rj = np.array(Image.open(ref).convert('RGB'))
        if has_blossom(rj): Image.fromarray(patch_rgb(rj)[0]).save(ref, 'JPEG', quality=95, subsampling=0)
    # 2. profile-default/cat.webp = matte-base.py on the patched art (lossless intermediate, so no extra lossy generation)
    old_cat = np.array(Image.open(p('apps/web/public/profile-default/cat.webp')).convert('RGBA')).astype(float)
    with tempfile.TemporaryDirectory() as td:
        os.makedirs(td + '/o'); Image.fromarray(new).save(td + '/cat.webp', 'WEBP', lossless=True)
        subprocess.check_call([sys.executable, p('scripts/profile/matte-base.py'), td, td + '/o', 'cat'])
        cat = Image.open(td + '/o/cat.webp').convert('RGBA'); cat.load()
    cat.save(p('apps/web/public/profile-default/cat.webp'), 'WEBP', quality=92, alpha_quality=95, method=6)
    # 3. thumb (256x384, a coloured look render): old thumb + downscaled delta of the cat art
    d = np.array(cat).astype(float)[..., :3] - old_cat[..., :3]
    dsm = np.array(Image.fromarray(np.clip(d + 128, 0, 255).astype(np.uint8)).resize((256, 384), Image.LANCZOS)).astype(float) - 128
    tp = p('apps/web/public/profile-default/cat.thumb.webp'); th = np.array(Image.open(tp).convert('RGBA')).astype(float)
    th[..., :3] = np.clip(th[..., :3] + dsm, 0, 255)
    Image.fromarray(th.astype(np.uint8), 'RGBA').save(tp, 'WEBP', quality=90, alpha_quality=95, method=6)
    # 4. region maps (public: grey RGB with R = 20 + 26 id; design copy: palette PNG whose palette R encodes the id)
    pub = p('apps/web/public/profile-default/cat.region.png'); A = np.array(Image.open(pub).convert('RGB'))
    ids = np.rint((A[..., 0].astype(int) - 20) / 26).astype(int)
    nid = relabel(ids, m, zr, new)
    Image.fromarray(np.repeat((20 + 26 * nid).astype(np.uint8)[..., None], 3, 2)).save(pub, optimize=True)
    dp = p('design/spec/moon-core/profile-default/regions/cat.region.png'); P = Image.open(dp); pal = P.getpalette()
    idx = np.array(P); id_of = {i: int(round((pal[i * 3] - 20) / 26)) for i in range(256) if i * 3 < len(pal)}
    ids2 = np.vectorize(id_of.get)(idx); inv = {}
    for i, v in id_of.items(): inv.setdefault(v, i)
    n2 = relabel(ids2, m, zr, new); out = np.vectorize(inv.get)(n2).astype(np.uint8)
    Q = Image.fromarray(out, 'P'); Q.putpalette(pal); Q.save(dp, optimize=True)
    print('done')

if __name__ == '__main__': main()
