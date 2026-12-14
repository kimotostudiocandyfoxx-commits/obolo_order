#!/usr/bin/env python3
"""Puts the AC-restyled Mars UFO minis of the 8 sample people (design/style-ac/marsmini/sample/mars/pN.alpha.png, painted
from design/style-ac-marsmini-queue.json) where the Mars home reads them: apps/web/public/ac/sample/mars/pN.webp, 420×420,
the figure centred with a small margin, like the other planets' sample minis (scripts/style-ac/restyle-install.py's clean
cut: no colour under clear pixels).
  python3 design/style-ac/marsmini/install.py [source dir]
"""
import os
import sys

import numpy as np
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else 'design/style-ac/marsmini/sample/mars'
OUT = 'apps/web/public/ac/sample/mars'
for n in range(1, 9):
    p = f'{SRC}/p{n}.alpha.png'
    if not os.path.exists(p):
        print('missing', p)
        continue
    a = np.asarray(Image.open(p).convert('RGBA')).copy()
    a[a[..., 3] < 12] = 0
    ys, xs = np.where(a[..., 3] > 24)
    fig = Image.fromarray(a, 'RGBA').crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    s = max(fig.size)
    S = s + 2 * int(s * 0.045)
    c = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    c.alpha_composite(fig, ((S - fig.width) // 2, (S - fig.height) // 2))
    c = np.asarray(c.resize((420, 420), Image.LANCZOS)).copy()
    c[c[..., 3] < 12] = 0
    Image.fromarray(c, 'RGBA').save(f'{OUT}/p{n}.webp', 'WEBP', quality=86, method=6)
    print('ok', n)
