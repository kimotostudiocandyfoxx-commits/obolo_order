#!/usr/bin/env python3
"""Client 2026-12-03 (M-R405): day 8's picture book, painted (design/book-ui-art-queue.json → design/cast/book-ui):
the cover and the open spread keyed out of their chroma green (scripts/lib/keying.py, as scripts/saturn/sushi-talk.py)
and trimmed; the ice library's desk as it is → apps/web/public/ui/book/{cover,spread}.webp, desk.jpg
(components/after/AfterScreens.tsx BOOK_ART). Prints each trim box: the title plate / page boxes there are placed by it.

Usage: python3 scripts/book/book-ui.py
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'lib'))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cast'))
import keying  # noqa: E402
from build import degreen  # noqa: E402

SRC = 'design/cast/book-ui'
OUT = 'apps/web/public/ui/book'


def cut(src, out, max_w):
    rgb = cv2.cvtColor(cv2.imread(f'{SRC}/{src}.jpg'), cv2.COLOR_BGR2RGB).astype(np.float32)
    rgba, _ = keying.cut(rgb, keying.rgb_of('green'), name=src)
    rgba, _ = degreen(rgba, keying.border_colour(rgb))
    box = keying.trim_box(rgba[..., 3], pad=4)
    if box:
        x0, y0, x1, y1 = box
        rgba = rgba[y0:y1, x0:x1]
        print(src, 'trim', box, 'of', rgb.shape[1], rgb.shape[0])
    im = Image.fromarray(rgba, 'RGBA')
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    im.save(f'{OUT}/{out}.webp', 'WEBP', quality=86, method=6, exact=True)
    print(out, im.size)


def main():
    os.makedirs(OUT, exist_ok=True)
    cut('book-cover', 'cover', 760)
    cut('book-spread', 'spread', 1200)
    Image.open(f'{SRC}/book-desk.jpg').convert('RGB').save(f'{OUT}/desk.jpg', 'JPEG', quality=82, optimize=True, progressive=True)
    print('desk', os.path.getsize(f'{OUT}/desk.jpg'))


if __name__ == '__main__':
    main()
