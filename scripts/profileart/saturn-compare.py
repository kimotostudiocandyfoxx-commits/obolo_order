#!/usr/bin/env python3
# side-by-side sheets: concept art crop (left) | our render cell (right).   python3 saturn-compare.py out.jpg concept.webp cx0,cy0,cx1,cy1 render.jpg cols,rows,idx [label]
# the render sheets are the lab's tiled views (cols x rows cells); idx counts row by row from 0
import sys
from PIL import Image, ImageDraw
out, cpath, cbox, rpath, grid = sys.argv[1:6]; label = sys.argv[6] if len(sys.argv) > 6 else ''
c = Image.open(cpath).convert('RGB'); x0, y0, x1, y1 = [int(v) for v in cbox.split(',')]; c = c.crop((x0, y0, x1, y1))
r = Image.open(rpath).convert('RGB'); cols, rows, idx = [int(v) for v in grid.split(',')]; cw, ch = r.width // cols, r.height // rows; ix, iy = idx % cols, idx // cols
r = r.crop((ix * cw, iy * ch, (ix + 1) * cw, (iy + 1) * ch))
H = max(r.height, 900); c = c.resize((int(c.width * H / c.height), H)); r = r.resize((int(r.width * H / r.height), H))
W = c.width + r.width + 30; im = Image.new('RGB', (W, H + 36), (233, 226, 208)); im.paste(c, (0, 36)); im.paste(r, (c.width + 30, 36))
d = ImageDraw.Draw(im); d.text((6, 10), 'concept art  |  ' + label, fill=(80, 64, 40)); d.text((c.width + 36, 10), 'our 3D render (iPhone 390x844 x3 cell)', fill=(80, 64, 40))
im.save(out, quality=88)
