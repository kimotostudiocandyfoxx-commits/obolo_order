#!/usr/bin/env python3
"""
The look gacha in the app (client 2026-12-01): small static pictures made from the prototype's paintings
(design/look-lab/gacha/, each cut by its background-removal model mask art/cut-masks/gacha-<id>.png — the shared
model-first cut, scripts/lib/modelcut.py, pale-fabric fix included):
  apps/web/public/look/gacha/sil/<archetype>.webp   the 72 silhouettes over the planet carousel: the figure filled dark
                                                     with a faint cool rim glow (03-selector-neptune-8.jpg), 200 px tall
  apps/web/public/look/gacha/sil/generic.webp       one generic silhouette (an archetype without a picture)
  apps/web/public/look/gacha/demo/<archetype>.webp  the demo's looks (demo mode returns these for the chosen planet)
One picture per archetype, preferring the semi-real 6-head ones from the boyish sample (g-boy, s-boy), then d-/c-boy.
    python3 scripts/look-lab/gacha-app-assets.py      (prints the archetypes that had no picture: they get generic.webp)
"""
import json
import os
import re
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'scripts', 'lib'))
import keying  # noqa: E402

SRC = os.path.join(ROOT, 'design', 'look-lab', 'gacha')
MASKS = os.path.join(ROOT, 'art', 'cut-masks')
OUT = os.path.join(ROOT, 'apps', 'web', 'public', 'look', 'gacha')
A = json.load(open(os.path.join(ROOT, 'design', 'look-lab', 'archetypes.json')))
PREFER = ['g-boy', 's-boy', 'd-boy', 'c-boy', 'g-girl', 's-girl', 'd-girl', 'c-girl', 'g-man']
SIL_H = 200
DEMO_H = 480
FILL = (12, 16, 34)
RIM = (150, 205, 255)


def pick(aid, files):
    cands = [f for f in files if re.match(r'^(g|s|c|d)-(boy|girl|man)-' + re.escape(aid) + r'(-[a-z]+)?\.jpg$', f) and os.path.exists(os.path.join(MASKS, 'gacha-' + f[:-4] + '.png'))]
    for p in PREFER:
        for f in sorted(cands):
            if f.startswith(p + '-') and '-sd' not in f:
                return f
    return sorted(cands)[0] if cands else None


def cutout(f):
    rgb = np.asarray(Image.open(os.path.join(SRC, f)).convert('RGB'), np.float32)
    rgba, _ = keying.cut(rgb, name='gacha-' + f[:-4])
    im = Image.fromarray(rgba, 'RGBA')
    box = keying.trim_box(rgba[..., 3], pad=6)
    return im.crop(box) if box else im


def silhouette(fig):
    s = SIL_H / fig.height
    fig = fig.resize((max(1, round(fig.width * s)), SIL_H), Image.LANCZOS)
    pad = 10
    a = Image.new('L', (fig.width + 2 * pad, fig.height + 2 * pad), 0)
    a.paste(fig.getchannel('A'), (pad, pad))
    an = np.asarray(a, np.float32) / 255
    glow = np.asarray(a.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(3.5)), np.float32) / 255
    inner = np.asarray(a.filter(ImageFilter.MinFilter(3)), np.float32) / 255
    edge = np.clip(an - inner, 0, 1)  # the figure's own outline, lit
    out = np.zeros(an.shape + (4,), np.float32)
    rim_a = np.clip(glow * 0.55 + edge * 0.9, 0, 1)
    body = an
    for c in range(3):
        out[..., c] = (FILL[c] * body * (1 - edge * 0.7) + RIM[c] * (edge * 0.7 * body + rim_a * (1 - body))) / np.maximum(body + rim_a * (1 - body), 1e-4)
    out[..., 3] = np.clip(body + rim_a * (1 - body), 0, 1) * 255
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')


def main():
    os.makedirs(os.path.join(OUT, 'sil'), exist_ok=True)
    os.makedirs(os.path.join(OUT, 'demo'), exist_ok=True)
    files = sorted(os.listdir(SRC))
    missing, src = [], {}
    for p in A['planets']:
        for a in p['archetypes']:
            f = pick(a['id'], files)
            if not f:
                missing.append(a['id'])
                continue
            src[a['id']] = f
            fig = cutout(f)
            silhouette(fig).save(os.path.join(OUT, 'sil', a['id'] + '.webp'), 'WEBP', quality=80, method=6)
            s = DEMO_H / fig.height
            fig.resize((max(1, round(fig.width * s)), DEMO_H), Image.LANCZOS).save(os.path.join(OUT, 'demo', a['id'] + '.webp'), 'WEBP', quality=70, method=6)
            print(a['id'], '←', f)
    # the generic silhouette: the 6-head reference figure of the prototype (a plain standing person)
    gen = cutout('a-boy-6h.jpg') if os.path.exists(os.path.join(MASKS, 'gacha-a-boy-6h.png')) else None
    if gen is not None:
        silhouette(gen).save(os.path.join(OUT, 'sil', 'generic.webp'), 'WEBP', quality=80, method=6)
    json.dump(src, open(os.path.join(OUT, 'sources.json'), 'w'), indent=1, sort_keys=True)
    print('no picture (generic silhouette, no demo look):', missing or 'none')


if __name__ == '__main__':
    main()
