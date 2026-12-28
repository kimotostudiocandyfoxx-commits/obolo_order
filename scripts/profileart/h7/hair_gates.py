#!/usr/bin/env python3
"""Gates for one hair sheet asset. usage: hair_gates.py <name> <sheet.webp> <maskdir> <hull.json> <asset.json> <atlas.png> [bald.webp]   exit 1 if a hard gate fails
hard gates: masks present, attachment (no floating component), hairline (no hair over the lenses), ears clearance (crownQ in range), recolour (neutral grey hair with contrast), budgets (<= 3000 tris, 1024x1024 RGB atlas)
soft (reported): front symmetry IoU, hair in the face area."""
import sys, json, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
name, sheet, md, hullj, assetj, atlasp = sys.argv[1:7]; bald = sys.argv[7] if len(sys.argv) > 7 else os.environ.get('H7_BALD')
S, FC, GROUND = 874.0, 284.0, 940.0; HEAD_C, HEAD_R = np.array([0, .845, 0]), np.array([.158, .152, .168])
ms = [np.asarray(Image.open(f'{md}/mask{v}.png')) > 127 for v in range(3)]; A = np.asarray(Image.open(sheet).convert('RGB')).astype(float); asset = json.load(open(assetj)); res = {}
def gate(k, ok, info, hard=True): res[k] = {'ok': bool(ok), 'hard': hard, 'info': info}
gate('masks', all(m.sum() > 3000 for m in ms) and 0.25 < ms[0].sum() / max(1, ms[2].sum()) < 3.0, [int(m.sum()) for m in ms])
F = ms[0]; cols = np.where(F.any(0))[0]; c0 = FC; mir = F[:, np.clip((2 * c0 - np.arange(512)).astype(int), 0, 511)]; iou = (F & mir).sum() / max(1, (F | mir).sum()); gate('symmetry', iou >= 0.7, round(float(iou), 3), hard=False)
# attachment: connected components of the mesh; each must reach the head surface (radius <= 1.12 of the head ellipsoid)
P = np.array(asset['pos']).reshape(-1, 3); T = np.array(asset['idx']).reshape(-1, 3); par = list(range(len(P)))
def f(i):
    while par[i] != i: par[i] = par[par[i]]; i = par[i]
    return i
for a, b, c in T: par[f(a)] = f(b); par[f(b)] = f(c)
roots = np.array([f(i) for i in range(len(P))]); rr = np.sqrt((((P - HEAD_C) / HEAD_R) ** 2).sum(1)); floating = []
for r in np.unique(roots):
    sel = roots == r
    if sel.sum() > 8 and rr[sel].min() > 1.12: floating.append(int(sel.sum()))
gate('attachment', not floating, {'components': int(len(np.unique(roots))), 'floating_components': floating})
# hairline: no hair over the sunglasses lenses (dark pixels of the bald sheet inside the head, front view)
if bald and os.path.exists(bald):
    B = np.asarray(Image.open(bald).convert('RGB')).astype(float); bl = B @ np.array([.299, .587, .114]); lens = (bl[:, :512] < 80) & (np.arange(1024)[:, None] < GROUND - 0.74 * S) & (np.arange(1024)[:, None] > GROUND - 0.9 * S); ov = (lens & F).sum() / max(1, lens.sum()); gate('hairline_lens', ov < 0.03, round(float(ov), 4))
    face = np.asarray(Image.open(bald).convert('RGB')).astype(float)[:, :512]; skin = (face[:, :, 0] > 200) & (face[:, :, 1] > 170) & (face[:, :, 2] < 200) & (face[:, :, 0] - face[:, :, 2] > 18) & (np.arange(1024)[:, None] < GROUND - 0.70 * S); gate('hair_over_face', (skin & F).sum() / max(1, skin.sum()) < 0.35, round(float((skin & F).sum() / max(1, skin.sum())), 3), hard=False)
q = asset.get('crownQ', 1.0); gate('ears_clearance', 1.04 <= q <= 1.30, {'crownQ': q})
core = ndi.binary_erosion(np.concatenate([m for m in ms], 1), iterations=6); Lm = (A @ np.array([.299, .587, .114]))[:, [*range(512), *range(512, 1024), *range(1024, 1536)]]; sat = (A.max(2) - A.min(2))
Lh = np.concatenate([Lm[:, v * 512:(v + 1) * 512] for v in range(1)], 1)
lum_all = (A @ np.array([.299, .587, .114])); core_l = np.concatenate([ndi.binary_erosion(ms[v], iterations=6) for v in range(3)], 1); L = lum_all[:, :1536][core_l]; Sa = sat[:, :1536][core_l]
rel = L / L.mean(); gate('recolour', 95 < L.mean() < 190 and Sa.mean() < 26 and 0.06 < rel.std() < 0.5, {'mean_lum': round(float(L.mean()), 1), 'sat': round(float(Sa.mean()), 1), 'rel_std': round(float(rel.std()), 3)})
im = Image.open(atlasp); gate('budget', len(T) <= 3000 and im.size == (1024, 1024) and im.mode == 'RGB' and os.path.getsize(assetj) < 150_000, {'tris': int(len(T)), 'atlas': im.size, 'mode': im.mode, 'json_kb': round(os.path.getsize(assetj) / 1024, 1)})
# round 9 style: the runtime maps the painted luminance through the SOFT gradient (hullHair.ts, t = 0.5 + (rel - 1) * 1.15); heavy dark ink or blown sheen texels would clip to the gradient ends and look like a hard painted outline / plastic band
_a = np.asarray(Image.open(atlasp).convert('RGB')).astype(float); _m = _a[..., 1] > 127; _rel = _a[..., 0][_m] / 128.0; _t = np.clip(0.5 + (_rel - 1.0) * 1.15, 0, 1)
gate('style_contrast', (_rel < 0.55).mean() < 0.10 and np.percentile(_rel, 99) < 2.0 and _t.std() < 0.30, {'dark_ink_frac': round(float((_rel < 0.55).mean()), 3), 'rel_p99': round(float(np.percentile(_rel, 99)), 2), 'gradient_t_std': round(float(_t.std()), 3)}, hard=False)
bad = [k for k, v in res.items() if v['hard'] and not v['ok']]; print(json.dumps({'name': name, 'pass': not bad, 'failed': bad, 'gates': res})); sys.exit(1 if bad else 0)
