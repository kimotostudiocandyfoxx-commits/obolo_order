"""Four clean single views (front, left, back, right) from separate cut-out pictures for a multi-view 3D model.
Usage: python prep_views.py outdir front.webp left.webp back.webp [right.webp|mirror] [--size 1024] [--dbg sheet.jpg]
Each picture is an RGBA cut-out. Each view is scaled so the character's full height fills 86% of the square (the same height in every orthographic view), bottoms aligned on one line, centred on x by the alpha bounding box,
pasted on pure white and written as <name>.jpg (the model's input) and <name>.png (RGBA). `mirror` as the 4th = the left flipped.
"""
import sys
import numpy as np
from PIL import Image, ImageOps

a = sys.argv[1:]
out = a[0]
size = int(a[a.index('--size') + 1]) if '--size' in a else 1024
dbg = a[a.index('--dbg') + 1] if '--dbg' in a else None
pics = [x for x in a[1:] if not x.startswith('--') and x not in (str(size), dbg)]
names = ['front', 'left', 'back', 'right']
ims = []
for i, p in enumerate(pics[:4]):
    ims.append(ImageOps.mirror(ims[1]) if p == 'mirror' else Image.open(p).convert('RGBA'))
if len(ims) == 3:
    ims.append(ImageOps.mirror(ims[1]))
boxes = []
for im in ims:
    al = np.asarray(im)[:, :, 3]
    al = al > 24
    ys, xs = np.where(al)
    boxes.append((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
import os
os.makedirs(out, exist_ok=True)
base = int(size * 0.93)
sheet = Image.new('RGB', (size * 4 // 2, size // 2), 'white')
for i, (im, b, n) in enumerate(zip(ims, boxes, names)):
    k = size * 0.86 / (b[3] - b[1])  # the character is the same height in every orthographic view
    c = im.crop(b)
    c = c.resize((max(1, round(c.width * k)), max(1, round(c.height * k))), Image.LANCZOS)
    can = Image.new('RGBA', (size, size), (255, 255, 255, 0))
    can.paste(c, ((size - c.width) // 2, base - c.height), c)
    can.save(f'{out}/{n}.png')
    w = Image.new('RGB', (size, size), 'white')
    w.paste(can, (0, 0), can)
    w.save(f'{out}/{n}.jpg', quality=94)
    t = w.resize((size // 2, size // 2))
    sheet.paste(t, (i * size // 2, 0))
if dbg:
    sheet.save(dbg, quality=85)
