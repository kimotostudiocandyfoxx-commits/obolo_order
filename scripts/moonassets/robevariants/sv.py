"""Trousers / boots variants S1..S4 (applied after a robe recipe such as R5)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from rvar import *
from inner import inner_masks
_ic = {}
def load_inner(f):
    if f not in _ic:
        a, m = load(f); _ic[f] = inner_masks(a, m)
    return _ic[f]
def lc(L, C, h): return lab_of(L, C, h)
def edge_band(mask, rows, top):
    """thin band along the top (top=True) or bottom edge of a mask, per column"""
    h, w = mask.shape; o = np.zeros((h, w))
    for x in np.nonzero((mask > 0.5).sum(0) > 0)[0]:
        ys = np.nonzero(mask[:, x] > 0.5)[0]
        if top: o[ys.min():ys.min() + rows, x] = 1
        else: o[max(0, ys.max() - rows + 1):ys.max() + 1, x] = 1
    return o * mask
def apply_s(res, f, cid, var):
    a = res; m = load_inner(f); P = palette(cid)
    rgb = a[..., :3]; lab = oklab(rgb); L = lab[..., 0]; C = np.hypot(lab[..., 1], lab[..., 2]); out = lab.copy()
    def blend(col, wt, Lmean, k=0.85, cs=1.0):
        nonlocal out
        sc = np.clip(C / 0.035, 0.5, 1.3)[..., None] * cs
        t = np.stack([col[0] + (L - Lmean) * k, col[1] * np.ones_like(L), col[2] * np.ones_like(L)], -1)
        t[..., 1:] *= sc; t[..., 0] = np.clip(t[..., 0], 0.12, 0.98)
        out = out * (1 - wt[..., None]) + t * wt[..., None]
    tr, bo, so = m['trousers'], m['boots'], m['sole']
    if var == 'S1':
        blend(lc(0.80, 0.022, 78), tr, 0.36); blend(lc(0.60, 0.075, 62), bo, 0.35); blend(lc(0.42, 0.055, 55), so, 0.30, 0.5)
    elif var == 'S2':
        g = lc(0.80, 0.008, 80); tcol = mixl(g, P['soft'], 0.25); tcol[0] = 0.78
        blend(tcol, tr, 0.36); bcol = mixl(lc(0.90, 0.02, 85), P['strong'], 0.22); bcol[0] = 0.86
        blend(bcol, bo, 0.35); scol = mixl(lc(0.62, 0.03, 80), P['deep'], 0.3); scol[0] = 0.58; blend(scol, so, 0.30, 0.5)
    elif var == 'S3':
        blend(lc(0.78, 0.022, 300), tr, 0.36); blend(lc(0.62, 0.10, 62), bo, 0.35); blend(lc(0.42, 0.07, 55), so, 0.30, 0.5)
    elif var == 'S4':
        cream = lc(0.92, 0.022, 85); blend(cream, tr, 0.36); blend(cream, bo, 0.35); blend(lc(0.66, 0.035, 80), so, 0.30, 0.5)
        pip = np.clip(np.maximum(edge_band(tr, 5, False), edge_band(bo, 4, True)), 0, 1)
        blend(P['strong'], pip, 0.8, 0.0)
    r = a.copy(); r[..., :3] = oklab_to_rgb(out)
    any_ = np.clip(tr + bo + so, 0, 1)[..., None]
    r[..., :3] = a[..., :3] * (1 - any_) + r[..., :3] * any_
    return r
def render2(f, cid, rvar, svar, size):
    a, m = load(f)
    o = a if rvar == 'orig' else apply(a, m, cid, rvar)
    if svar: o = apply_s(o, f, cid, svar)
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA').resize(size, Image.LANCZOS)
