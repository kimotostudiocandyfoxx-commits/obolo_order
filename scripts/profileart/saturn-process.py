#!/usr/bin/env python3
"""Saturn Tier A art -> runtime assets (¥0, deterministic). Usage: saturn-process.py <profile-art dir> <work dir with sky-full.webp sand-a.webp sand-b.webp from saturn-tile.mjs> <out dir>
Cuts the generated sheets (cream paper background) into: sky strip, sand tiles, My Record top, vinyl groove, genre labels, mesa strata, trees / bushes, wood atlas."""
import sys, os
from PIL import Image, ImageFilter
import numpy as np
A, W, O = sys.argv[1], sys.argv[2], sys.argv[3]; ONLY = sys.argv[4] if len(sys.argv) > 4 else None; os.makedirs(O, exist_ok=True)  # optional 4th arg: 'trees' redoes only the tree atlas
P = lambda n: Image.open(f'{A}/saturn-saturnVQ{n}.webp').convert('RGB')
def runs(v, mn=20):
    out = []; s = None
    for i, x in enumerate(v):
        if x and s is None: s = i
        if not x and s is not None:
            if i - s > mn: out.append((s, i))
            s = None
    if s is not None: out.append((s, len(v)))
    return out
def cells(im, box=None, thr=40):
    a = np.array(im).astype(int); h, w, _ = a.shape; x0, y0, x1, y1 = box or (0, 0, w, h); a = a[y0:y1, x0:x1]
    bg = np.median(np.concatenate([a[:12].reshape(-1, 3), a[-12:].reshape(-1, 3)]), axis=0); m = np.abs(a - bg).sum(axis=2) > thr
    cs = runs(m.sum(axis=0) > a.shape[0] * 0.02); rs = runs(m.sum(axis=1) > a.shape[1] * 0.02)
    return [(x0 + c0, y0 + r0, x0 + c1, y0 + r1) for (r0, r1) in rs for (c0, c1) in cs], bg
def save(im, name, q=86):
    im.save(f'{O}/{name}', 'WEBP', quality=q, method=6); print(name, im.size, os.path.getsize(f'{O}/{name}') // 1024, 'KB')
if ONLY in (None, 'all'):
    # sky strip (4 panels joined + wrapped by saturn-tile.mjs): 3072 wide
    sky = Image.open(f'{W}/sky-full.webp').convert('RGB'); save(sky.resize((3072, round(sky.height * 3072 / sky.width)), Image.LANCZOS), 'sky-strip.webp', 84)
    save(Image.open(f'{W}/sand-a.webp').convert('RGB'), 'sand-a.webp', 82); save(Image.open(f'{W}/sand-b.webp').convert('RGB').resize((512, 512), Image.LANCZOS), 'sand-b.webp', 82)
    # My Record top: the disc of rec1 filling the square (the cylinder cap maps the inscribed circle)
    r1 = P('rec1'); a = np.array(r1).astype(int); bg = np.median(np.concatenate([a[:8].reshape(-1, 3), a[-8:].reshape(-1, 3)]), axis=0); m = np.abs(a - bg).sum(axis=2) > 40; ys, xs = np.where(m); cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2; r = ((xs.max() - xs.min()) + (ys.max() - ys.min())) / 4
    save(r1.crop((int(cx - r), int(cy - r), int(cx + r), int(cy + r))).resize((1024, 1024), Image.LANCZOS), 'record-my.webp', 88)
    # rec2: the left square = the vinyl groove tile (made seamless afterwards), the right half = 4 labels
    r2 = P('rec2'); gc, _ = cells(r2); groove = r2.crop((gc[0][0] + 8, gc[0][1] + 8, gc[0][2] - 8, gc[0][3] - 8)).resize((512, 512), Image.LANCZOS); groove.save(f'{W}/groove-raw.webp', 'WEBP', quality=92); groove.save(f'{O}/vinyl-groove.webp', 'WEBP', quality=84, method=6)  # used with MirroredRepeat (curved grooves do not tile by offset-blending)
    lc, _ = cells(r2, (780, 0, 1536, 1024)); atlas = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
    for i, (x0, y0, x1, y1) in enumerate(sorted(lc, key=lambda c: (c[1] // 300, c[0]))[:4]):
        cell = r2.crop((x0, y0, x1, y1)); s = min(cell.size); cell = cell.crop(((cell.width - s) // 2, (cell.height - s) // 2, (cell.width + s) // 2, (cell.height + s) // 2)).resize((256, 256), Image.LANCZOS)
        mask = Image.new('L', (256, 256), 0); from PIL import ImageDraw; ImageDraw.Draw(mask).ellipse((3, 3, 252, 252), fill=255); mask = mask.filter(ImageFilter.GaussianBlur(1)); cell = cell.convert('RGBA'); cell.putalpha(mask); atlas.paste(cell, ((i % 2) * 256, (i // 2) * 256))
    save(atlas, 'labels-atlas.webp', 88)
    # mesa strata / wood: 3 x 2 grids of 384 cells (rows = swatch 0..2 / 3..5)
    def grid(name, out, q):
        im = P(name); cs, _ = cells(im); g = Image.new('RGB', (1152, 768))
        for i, (x0, y0, x1, y1) in enumerate(sorted(cs, key=lambda c: (c[1] // 300, c[0]))[:6]):
            pad = 6; g.paste(im.crop((x0 + pad, y0 + pad, x1 - pad, y1 - pad)).resize((384, 384), Image.LANCZOS), ((i % 3) * 384, (i // 3) * 384))
        save(g, out, q)
    grid('rock1', 'mesa-strata.webp', 84); grid('wood1', 'wood-atlas.webp', 86)

# trees: 3 cypress (row 1) + 3 bushes (row 2) with an alpha cut-out, 256 x 320 cells, bottom aligned
b = P('bush1'); bc, bgc = cells(b); tr = Image.new('RGBA', (768, 640), (0, 0, 0, 0)); ba = np.array(b).astype(int)
for i, (x0, y0, x1, y1) in enumerate(sorted(bc, key=lambda c: (c[1] // 300, c[0]))[:6]):
    c = b.crop((x0 - 6, y0 - 6, x1 + 6, y1 + 6)); ca = np.array(c).astype(int); d = np.abs(ca - bgc).sum(axis=2); al = np.clip((d - 46) / 60.0, 0, 1); rgba = np.dstack([np.array(c), (al * 255).astype(np.uint8)]); im = Image.fromarray(rgba.astype(np.uint8), 'RGBA')
    s = min(250 / im.width, 314 / im.height); im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS); tr.paste(im, ((i % 3) * 256 + (256 - im.width) // 2, (i // 3) * 320 + 320 - im.height - 2), im)
save(tr, 'trees-atlas.webp', 84)
