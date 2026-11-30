#!/usr/bin/env python3
"""M-R370 (client 2026-11-30): which cast figures lost part of their body to the colour cut, and how the model-first
cut (scripts/lib/modelcut.py) does on the same paintings.

For every figure of the roster (scripts/planet-home/roster-figures.py FIGURES) the cut of before is run again on its
painting (it is deterministic: cleancut.unwhite / cleancut.legacy_key, the exact cuts that made the shipped webp), and
compared with the background-removal model's mask of the same painting (art/cut-masks, .github/workflows/cut-masks.yml):
  lost      the share of the model's sure figure the old cut made transparent (body judged background)
  biggest   the biggest such piece (share of the figure)
  holes     transparent regions the old cut left enclosed by the figure (share of it, the biggest)
  new_lost / new_fringe   the same for the model-first cut, and the background colour left on its rim
  python3 scripts/planet-home/cut_check.py <art folder> [--out design/refs/2026-11-30-cutout-m-r370/damage.json]
"""
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'lib'))
import modelcut  # noqa: E402
from cleancut import legacy_key, unwhite  # noqa: E402
from roster import FIGURES  # noqa: E402

DAMAGED = 0.01      # a figure that lost more than 1 % of its body …
DAMAGED_PART = 0.003  # … or one piece of more than 0.3 % of it, is damaged


def old_alpha(im, how):
    """the cut of before at the painting's size (unwhite crops to its box: put back on the full canvas)"""
    if how == 'key':
        o = legacy_key(im, crop=False)
    else:
        o = unwhite(im, crop=False)
    return np.asarray(o)[..., 3].astype(np.float32)


SAMPLE = os.path.join(HERE, '../../apps/web/public/planets/sample')


def shipped(f, a0, m):
    """the shipped webp against the model's mask: the old cut's box of the painting, scaled to the webp (that is how the
    webp was made: cropped to the cut, then made smaller) — None when there is no webp or it does not line up"""
    p = os.path.join(SAMPLE, f['name'] + '.webp')
    if not os.path.exists(p):
        return None
    w = Image.open(p).convert('RGBA')
    ys, xs = np.nonzero(a0 > 0)
    if not len(xs):
        return None
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    mm = Image.fromarray(m.astype(np.uint8)).crop(box).resize(w.size, Image.BILINEAR)
    return modelcut.damage(np.asarray(w)[..., 3].astype(np.float32), np.asarray(mm, np.float32))


def main():
    src = sys.argv[1]
    out = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else None
    rows = []
    for f in FIGURES:
        p = os.path.join(src, f['src'] + '.jpg')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGB')
        m = modelcut.model_mask(f['src'], im.size)
        if m is None:
            rows.append({'name': f['name'], 'src': f['src'], 'mask': False})
            continue
        a0 = old_alpha(im, f['how'])
        d0 = modelcut.damage(a0, m)
        rgb = np.asarray(im, np.float32)
        new, info = modelcut.cut(rgb, m)
        d1 = modelcut.damage(new[..., 3], m)
        holes = modelcut.holes_inside(a0)
        sh = shipped(f, a0, m)
        rows.append({'name': f['name'], 'src': f['src'], 'how': f['how'], 'mask': True,
                     'lost': round(d0['lost'], 4), 'biggest': round(d0['biggest'], 4), 'parts': d0['parts'],
                     'holes': holes[0] if holes else 0, 'new_lost': round(d1['lost'], 4), 'new_fringe': round(info['fringe'], 4),
                     'restored': info['restored'], 'cleared': info['cleared'],
                     'shipped_lost': round(sh['lost'], 4) if sh else None, 'shipped_biggest': round(sh['biggest'], 4) if sh else None,
                     'damaged': d0['lost'] > DAMAGED or d0['biggest'] > DAMAGED_PART or bool(sh and (sh['lost'] > DAMAGED or sh['biggest'] > DAMAGED_PART))})
    rows.sort(key=lambda r: -max(r.get('lost') or 0, r.get('shipped_lost') or 0))
    for r in rows[:40]:
        print(json.dumps(r, ensure_ascii=False))
    dmg = [r['name'] for r in rows if r.get('damaged')]
    print(f'{len(rows)} figures, {len(dmg)} damaged by the colour cut: {dmg}')
    if out:
        os.makedirs(os.path.dirname(out), exist_ok=True)
        json.dump({'rule': f'damaged: lost > {DAMAGED} of the model\'s sure figure, or one piece > {DAMAGED_PART}', 'figures': rows}, open(out, 'w'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
