"""Bati fidelity gate (client 2026-12-17): does the 3D form match the approved picture?

Usage: python3 fidelity.py <pick.png> <render_sheet.jpg> <cell_w> <cell_h> <cols> <n> [--labels a,b,...] [--out side.jpg]
The sheet is cap.mjs output on a plain white background (state plain: true), one camera pose per cell, member shown
(the pick shows the member too). For every cell: silhouette IoU with the pick (both cropped to their bounding box and
fitted into the same square, bottoms aligned) and a colour-histogram distance (hue x saturation over the silhouette,
Bhattacharyya). Prints a table and the best pose; writes a side-by-side (pick | best render | silhouette overlay).
Gate: IoU >= 0.8 and colour distance <= 0.35.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw

a = sys.argv[1:]
pick, sheet, cw, ch, cols, n = a[0], a[1], int(a[2]), int(a[3]), int(a[4]), int(a[5])
opt = lambda k, d: a[a.index('--' + k) + 1] if '--' + k in a else d
labels = opt('labels', '').split(',') if opt('labels', '') else [str(i) for i in range(n)]
S = 256


def mask_of(img, top_skip=0):
    x = np.asarray(img.convert('RGB')).astype(float)
    m = (255 * 3 - x.sum(2)) > 30
    if top_skip: m[:top_skip] = False
    return m


def fit(m, rgb):
    # drop specks (stray pixels, a far label dot): keep connected parts bigger than 2% of the silhouette
    from scipy import ndimage
    lab, n = ndimage.label(m)
    if n > 1:
        sz = ndimage.sum(m, lab, range(1, n + 1)); m = np.isin(lab, np.where(sz >= 0.02 * sz.max())[0] + 1)
    ys, xs = np.nonzero(m)
    if len(xs) < 50: return None, None
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    mm = m[y0:y1, x0:x1]; cc = rgb[y0:y1, x0:x1]
    h, w = mm.shape; k = S / max(h, w)
    mi = Image.fromarray((mm * 255).astype(np.uint8)).resize((max(1, int(w * k)), max(1, int(h * k))), Image.NEAREST)
    ci = Image.fromarray(cc.astype(np.uint8)).resize(mi.size, Image.BILINEAR)
    M = np.zeros((S, S), bool); C = np.full((S, S, 3), 255, np.uint8)
    ox, oy = (S - mi.size[0]) // 2, S - mi.size[1]
    M[oy:oy + mi.size[1], ox:ox + mi.size[0]] = np.asarray(mi) > 127
    C[oy:oy + mi.size[1], ox:ox + mi.size[0]] = np.asarray(ci)
    return M, C


def hist(M, C):
    hsv = np.asarray(Image.fromarray(C).convert('HSV')).astype(float)
    h, s = hsv[..., 0][M], hsv[..., 1][M]
    H, _, _ = np.histogram2d(h, s, bins=[12, 4], range=[[0, 256], [0, 256]])
    return H / max(1, H.sum())


pk = Image.open(pick).convert('RGB')
PM, PC = fit(mask_of(pk), np.asarray(pk))
# --erode N: the approved pictures carry a thick painted outline; trim it so the 3D (thin ink shell) is not punished
if int(opt('erode', '0')):
    from scipy import ndimage
    PM = ndimage.binary_erosion(PM, iterations=int(opt('erode', '0')))
PH = hist(PM, PC)
im = Image.open(sheet).convert('RGB')
rows = []
for i in range(n):
    x0, y0 = (i % cols) * cw, (i // cols) * ch
    cell = im.crop((x0, y0, x0 + cw, y0 + ch))
    M, C = fit(mask_of(cell, top_skip=22), np.asarray(cell))  # skip the label strip
    if M is None: rows.append((labels[i], 0.0, 9.0, None)); continue
    iou = (M & PM).sum() / max(1, (M | PM).sum())
    bd = -np.log(max(1e-9, np.sqrt(hist(M, C) * PH).sum()))
    rows.append((labels[i], iou, bd, (M, C)))
print('pose            IoU    colour')
for l, iou, bd, _ in rows: print(f'{l:14s} {iou:5.2f}  {bd:5.2f}')
best = max(rows, key=lambda r: r[1] - 0.3 * r[2])
print(f'BEST {best[0]}: IoU {best[1]:.2f}, colour {best[2]:.2f} -> {"PASS" if best[1] >= 0.8 and best[2] <= 0.35 else "FAIL"}')
out = opt('out', '')
if out and best[3]:
    M, C = best[3]
    ov = np.full((S, S, 3), 255, np.uint8); ov[PM & ~M] = (230, 90, 90); ov[M & ~PM] = (90, 120, 230); ov[M & PM] = (150, 150, 150)
    W = 3 * S + 40; s = Image.new('RGB', (W, S + 30), 'white'); d = ImageDraw.Draw(s)
    s.paste(Image.fromarray(PC), (0, 30)); s.paste(Image.fromarray(C), (S + 20, 30)); s.paste(Image.fromarray(ov), (2 * S + 40, 30))
    d.text((4, 6), f'pick | 3D {best[0]} | overlap (grey both, red pick only, blue 3D only)  IoU {best[1]:.2f}  colour {best[2]:.2f}', fill='black')
    s.save(out)
