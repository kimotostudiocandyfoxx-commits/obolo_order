"""Cut a 2x2 turnaround sheet into four clean views (front, left, back, right) with alpha.

Usage: python crop.py sheet.png outdir [--size 1024]
Writes outdir/front.png, left.png, back.png, right.png: the subject on transparency, centred, every view at the same
scale (the tallest view fills 88% of the square), plus *-white.png (on white) for the 3D models' inputs.
The background is the sheet's near-white paper: flood-filled from each cell's border, so whites inside the subject
(that don't touch the border) are kept.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ORDER = ['front', 'left', 'back', 'right']  # TL, TR, BL, BR


def cut_cell(rgb: np.ndarray) -> np.ndarray:
    h, w, _ = rgb.shape
    f = rgb.astype(np.float32)
    bright = f.min(axis=2)
    spread = f.max(axis=2) - f.min(axis=2)
    paper = (bright > 236) & (spread < 18)
    lab, _ = ndimage.label(paper)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, border[border > 0])
    # paper-white regions enclosed by the subject (sky seen between branches) are background too, unless tiny (a highlight)
    encl = paper & ~bg
    el, en = ndimage.label(encl)
    if en:
        es = ndimage.sum(encl, el, range(1, en + 1))
        bg = bg | np.isin(el, 1 + np.where(es >= 250)[0])
    fg = ~bg
    # drop specks, keep the main body (and anything big attached nearby)
    lab2, n = ndimage.label(fg)
    if n:
        sizes = ndimage.sum(fg, lab2, range(1, n + 1))
        keep = np.isin(lab2, 1 + np.where(sizes >= max(400, sizes.max() * 0.01))[0])
        fg = keep
    # fill only SMALL holes (a white highlight inside the subject); big enclosed paper-white gaps (sky between branches) are background too
    holes = ndimage.binary_fill_holes(fg) & ~fg
    hl, hn = ndimage.label(holes)
    if hn:
        hs = ndimage.sum(holes, hl, range(1, hn + 1))
        fg = fg | np.isin(hl, 1 + np.where(hs < 500)[0])
    a = Image.fromarray((fg * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    return np.dstack([rgb, np.array(a)])


def main():
    src, outdir = sys.argv[1], sys.argv[2]
    size = int(sys.argv[sys.argv.index('--size') + 1]) if '--size' in sys.argv else 1024
    im = np.array(Image.open(src).convert('RGB'))
    H, W, _ = im.shape
    cells = [im[:H // 2, :W // 2], im[:H // 2, W // 2:], im[H // 2:, :W // 2], im[H // 2:, W // 2:]]
    cut = [cut_cell(c) for c in cells]
    boxes = []
    for c in cut:
        ys, xs = np.where(c[:, :, 3] > 40)
        boxes.append((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    tallest = max(b[3] - b[1] for b in boxes)
    widest = max(b[2] - b[0] for b in boxes)
    scale = 0.88 * size / max(tallest, widest)
    import os
    os.makedirs(outdir, exist_ok=True)
    for name, c, (x0, y0, x1, y1) in zip(ORDER, cut, boxes):
        crop = Image.fromarray(c[y0:y1, x0:x1], 'RGBA')
        cw, ch = max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale))
        crop = crop.resize((cw, ch), Image.LANCZOS)
        canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        # same baseline for every view: bottoms aligned at 94% of the square
        canvas.paste(crop, ((size - cw) // 2, round(size * 0.94) - ch), crop)
        canvas.save(f'{outdir}/{name}.png')
        white = Image.new('RGB', (size, size), 'white')
        white.paste(canvas, mask=canvas.split()[3])
        white.save(f'{outdir}/{name}-white.png')
        print(name, 'box', (x0, y0, x1, y1), '->', (cw, ch))


if __name__ == '__main__':
    main()
