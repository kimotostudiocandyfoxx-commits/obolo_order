"""The oshi roster's figures on every planet (M-R341 / M-R342, handoff planets-08 chapter 2; the list: roster.py), from the
story team's art (design/mv-art/out on the story branch, extracted to a folder).

M-R370 (client decision 2026-11-30): cut MODEL FIRST with the shared cut-out (scripts/lib/modelcut.py — the twin of the
API's media/matte.ts): the background-removal model's mask of each painting (RemBG 1.4 runware:109@1, made once by
.github/workflows/cut-masks.yml into art/cut-masks) decides the shape; the flat background (chroma green, or the white of
the lab's paintings) only helps at the edge, and the edge is decontaminated. The colour cuts of before (cleancut.py
unwhite / legacy_key) took white kororins and pale parts with the paper.

  python3 scripts/planet-home/roster-figures.py <art folder> [--only saturn,neptune] [--names fig-saturn-user,...] [--out <dir>]
  → apps/web/public/planets/sample/ (or <dir>)
A figure whose mask is not made yet stops the script (queue it in design/cut-mask-queue.json).
The KEEP list of before (white parts that looked like paper) is gone: the model is the arbiter of what is figure.
ship4-hatg was repainted on 2026-11-30 (a coloured, outlined note: design/mercury-fig-art-queue.json →
design/cast/mercury-fig/ship4-hatg.jpg) and cut then with the colour cut and its gap check; art/cut-masks/ship4-hatg.png
is the mask of the painting of BEFORE — to cut the new one model-first, queue it under its own name first."""
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'lib'))
import modelcut  # noqa: E402
from roster import FIGURES  # noqa: E402

SRC = sys.argv[1]
D = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else os.path.join(HERE, '../../apps/web/public/planets/sample')
ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
NAMES = sys.argv[sys.argv.index('--names') + 1].split(',') if '--names' in sys.argv else None


def cut(src_path, name):
    """one painting cut model-first → RGBA trimmed to the figure, and the cut's numbers"""
    im = Image.open(src_path).convert('RGB')
    m = modelcut.model_mask(name, im.size)
    if m is None:
        raise SystemExit(f'no model mask for {name}: add it to design/cut-mask-queue.json and run the Cut masks workflow')
    rgba, info = modelcut.cut(np.asarray(im, np.float32), m)
    o = Image.fromarray(rgba, 'RGBA')
    bb = Image.fromarray((rgba[..., 3] > 10).astype(np.uint8) * 255).getbbox()
    return (o.crop(bb) if bb else o), info


def save(im, name, size, q):
    im.thumbnail((size, size), Image.LANCZOS)
    os.makedirs(D, exist_ok=True)
    im.save(f'{D}/{name}.webp', 'WEBP', quality=q, method=6)
    return im.size


if __name__ == '__main__':
    for f in FIGURES:
        if ONLY and f['planet'] not in ONLY:
            continue
        if NAMES and f['name'] not in NAMES:
            continue
        p = f'{SRC}/{f["src"]}.jpg'
        if not os.path.exists(p):
            print('MISSING', p)
            continue
        o, info = cut(p, f['src'])
        if f['planet'] == 'neptune':
            # a see-through bubble: a shape-based model may drop it with its paper (matte.ts BUBBLE_KEPT) — kept as it was
            from cleancut import unwhite
            painted = (np.asarray(unwhite(Image.open(p), crop=False))[..., 3] > 128).sum()
            if (np.asarray(o)[..., 3] > 128).sum() < 0.8 * painted:
                print(f"NOT WRITTEN {f['name']}: the model dropped part of the picture (the bubble?) — the figure of before stays")
                continue
        print(f['name'], save(o, f['name'], f['size'], f['q']), {k: info[k] for k in ('cleared', 'restored', 'fringe')})
