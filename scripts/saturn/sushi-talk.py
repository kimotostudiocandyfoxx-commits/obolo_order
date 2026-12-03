#!/usr/bin/env python3
"""Client 2026-12-03: the Sushimon in the day-3 Saturn talk drawn as in the Saturn rocket MV (its painted, anime-film
cast — the story session's design/mv-art/out/mvs14/c-*.jpg, copied to design/cast/saturn-talk/sushi-<key>.jpg; いかチョロ the
muscular gekiga one), not the glossy 3D figures. Each is keyed out of its chroma green (scripts/lib/keying.py, as
scripts/rocket/build.py) and trimmed → apps/web/public/onboarding/sushi-<key>.webp (Stage.tsx CHAR 'sushi-<key>').

Usage: python3 scripts/saturn/sushi-talk.py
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

SRC = 'design/cast/saturn-talk'
OUT = 'apps/web/public/onboarding'
MAX_H = 1200


def cut(i):
    rgb = cv2.cvtColor(cv2.imread(f'{SRC}/{i}.jpg'), cv2.COLOR_BGR2RGB).astype(np.float32)
    rgba, _ = keying.cut(rgb, keying.rgb_of('green'), name=i)
    rgba, _ = degreen(rgba, keying.border_colour(rgb))
    box = keying.trim_box(rgba[..., 3], pad=4)
    if box:
        x0, y0, x1, y1 = box
        rgba = rgba[y0:y1, x0:x1]
    im = Image.fromarray(rgba, 'RGBA')
    if im.height > MAX_H:
        im = im.resize((round(im.width * MAX_H / im.height), MAX_H), Image.LANCZOS)
    im.save(f'{OUT}/{i}.webp', 'WEBP', quality=88, method=6, exact=True)
    return im


def main():
    ids = sys.argv[1:] or sorted(f[:-4] for f in os.listdir(SRC) if f.startswith('sushi-') and f.endswith('.jpg'))
    sheet = []
    for i in ids:
        im = cut(i)
        print(i, im.size)
        sheet.append(Image.fromarray(keying.composite(np.asarray(im))))
    h = 300
    sheet = [s.resize((max(1, round(s.width * h / s.height)), h)) for s in sheet]
    out = Image.new('RGB', (sum(s.width for s in sheet) + 8 * len(sheet), h), 'white')
    x = 0
    for s in sheet:
        out.paste(s, (x, 0))
        x += s.width + 8
    p = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'sushi-talk-cuts.jpg')
    out.save(p, quality=85)
    print(p)


if __name__ == '__main__':
    main()
