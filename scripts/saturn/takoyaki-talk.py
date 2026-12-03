#!/usr/bin/env python3
"""Client 2026-12-03 (「切り抜きも雑だし、口もパクパクうまくできてない。やり直してほしい」): the takoyaki siblings' talking
pose cut again and its mouth made to move.

  brother: the figure from the edit with the mouth SHUT (design/cast/saturn-talk/tako-brother-talk-shut.jpg — the pose
           before had the mouth open in both of its pictures, so nothing moved); the open-mouth patch from the edit with
           the mouth WIDE open (tako-brother-talk-wide.jpg)
  sister:  the figure from the pose as it was (apps/web/public/onboarding/s/takoyaki-sister-x-talk.jpg, the closed slit);
           the patch from the edit with the mouth open (tako-sister-talk-wide.jpg)

The figure is cut MODEL FIRST (scripts/lib/modelcut.py with art/cut-masks/<name>.png, the background-removal model's mask;
the grey ground only refines the edge) instead of the grey flood fill of before. The patch keeps only the pixels that
changed in the head (where the mouth is), feathered, on the same canvas; both are trimmed to the same box →
apps/web/public/onboarding/takoyaki-<who>-x-talk.webp and -x-talk-mouth.webp (lib/story/sprite-layers.json: 'mouth').

Usage: python3 scripts/saturn/takoyaki-talk.py
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'lib'))
import keying  # noqa: E402
import modelcut  # noqa: E402

D = 'design/cast/saturn-talk'
S = 'apps/web/public/onboarding/s'
OUT = 'apps/web/public/onboarding'
MAX_H = 1100
# who: (closed picture, its mask, open picture, the head's box as fractions (x0, y0, x1, y1))
WHO = {
    'brother': (f'{D}/tako-brother-talk-shut.jpg', 'tako-brother-talk-shut', f'{D}/tako-brother-talk-wide.jpg', (0.3, 0.0, 0.72, 0.24)),
    'sister': (f'{S}/takoyaki-sister-x-talk.jpg', 'tako-sister-talk', f'{D}/tako-sister-talk-wide.jpg', (0.36, 0.0, 0.66, 0.2)),
}


def load(p):
    return np.asarray(Image.open(p).convert('RGB'), np.float32)


def one(who):
    closed_p, mask, open_p, (fx0, fy0, fx1, fy1) = WHO[who]
    closed = load(closed_p)
    opened = load(open_p)
    if opened.shape != closed.shape:
        opened = np.asarray(Image.fromarray(opened.astype(np.uint8)).resize((closed.shape[1], closed.shape[0]), Image.LANCZOS), np.float32)
    h, w = closed.shape[:2]
    m = modelcut.model_mask(mask, (w, h))
    if m is None:
        raise SystemExit(f'no mask {mask}: queue it in design/cut-mask-queue.json')
    fig, _ = modelcut.cut(closed, m)
    # the mouth: what changed in the head, kept where it is figure
    diff = np.abs(opened - closed).sum(-1)
    head = np.zeros((h, w), bool)
    head[int(fy0 * h):int(fy1 * h), int(fx0 * w):int(fx1 * w)] = True
    changed = (diff > 60) & head
    changed = nd.binary_opening(changed, iterations=1)
    lab, n = nd.label(changed)
    if n:
        sizes = nd.sum(changed, lab, range(1, n + 1))
        keep = np.isin(lab, [k + 1 for k, s in enumerate(sizes) if s >= max(30, sizes.max() * 0.15)])
    else:
        keep = changed
    keep = nd.binary_closing(nd.binary_dilation(keep, iterations=3), iterations=3)
    keep = nd.binary_fill_holes(keep)
    soft = nd.gaussian_filter(keep.astype(np.float32), 1.6)
    soft = np.clip(soft * 1.4, 0, 1) * (fig[..., 3] / 255.0 > 0.5)
    mouth = np.dstack([opened, soft * 255]).round().clip(0, 255).astype(np.uint8)
    box = keying.trim_box(fig[..., 3], pad=6)
    x0, y0, x1, y1 = box
    fig = fig[y0:y1, x0:x1]
    mouth = mouth[y0:y1, x0:x1]
    a, b = Image.fromarray(fig, 'RGBA'), Image.fromarray(mouth, 'RGBA')
    if a.height > MAX_H:
        size = (round(a.width * MAX_H / a.height), MAX_H)
        a, b = a.resize(size, Image.LANCZOS), b.resize(size, Image.LANCZOS)
    a.save(f'{OUT}/takoyaki-{who}-x-talk.webp', 'WEBP', quality=90, method=6, exact=True)
    b.save(f'{OUT}/takoyaki-{who}-x-talk-mouth.webp', 'WEBP', quality=90, method=6, exact=True)
    return a, b, int(keep.sum())


def main():
    sheet = []
    for who in WHO:
        a, b, px = one(who)
        print(who, a.size, 'mouth px', px)
        for over in (False, True):
            bg = Image.new('RGBA', a.size, (40, 150, 90, 255))
            bg.alpha_composite(a)
            if over:
                bg.alpha_composite(b)
            sheet.append(bg.convert('RGB'))
    hh = 560
    sheet = [s.resize((round(s.width * hh / s.height), hh)) for s in sheet]
    out = Image.new('RGB', (sum(s.width for s in sheet) + 8 * len(sheet), hh), 'white')
    x = 0
    for s in sheet:
        out.paste(s, (x, 0))
        x += s.width + 8
    p = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'takoyaki-talk.jpg')
    out.save(p, quality=88)
    print(p)


if __name__ == '__main__':
    main()
