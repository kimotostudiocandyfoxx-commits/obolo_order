#!/usr/bin/env python3
"""
Client 2026-12-05 (水星のホーム): the minis cut by the background-removal model (design/cast/miniboat/<id>.png) brought
into the app — the edge cleaned (the alpha's faint fringe dropped, a 1 px choke, grey halo pulled toward the boat's own
colour), trimmed and centred on a square:
  apps/web/public/planets/mercury-ship/mini/boat-<ship>.webp  (512: the home, and the reference the API's klein repaint reads)
  apps/web/public/planets/mercury-ship/mini/cast-<who>.webp   (512)
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'design/cast/miniboat'
OUT = ROOT / 'apps/web/public/planets/mercury-ship/mini'


def clean(im: Image.Image) -> Image.Image:
    im = im.convert('RGBA')
    a = np.array(im.getchannel('A'), dtype=np.float32)
    # the faint fringe the cut leaves around the boat goes; a 1 px choke takes the grey edge with it
    a[a < 24] = 0
    alpha = Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    rgb = np.array(im.convert('RGB'), dtype=np.float32)
    # half-transparent edge pixels still carry the light-grey background: pulled toward the nearby solid colour
    solid = np.array(alpha) > 200
    blur = np.array(im.convert('RGB').filter(ImageFilter.GaussianBlur(3)), dtype=np.float32)
    edge = (np.array(alpha) > 0) & ~solid
    rgb[edge] = rgb[edge] * 0.4 + blur[edge] * 0.6
    out = Image.fromarray(rgb.clip(0, 255).astype(np.uint8)).convert('RGBA')
    out.putalpha(alpha)
    return out


def square(im: Image.Image, side: int) -> Image.Image:
    box = im.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox()
    if box:
        im = im.crop(box)
    inner = int(side * 0.92)
    im.thumbnail((inner, inner), Image.LANCZOS)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2), im)
    return canvas


# the cast painted both ways (cast-* on Flash keeps every character right but small; castk-* on klein draws them big and
# cute like a member's, but turns some non-human ones into a generic hooded kid): klein kept where it stayed them
CAST_KLEIN = {'kimorin', 'mikie', 'monban', 'uni', 'hatg', 'ika', 'gari'}


# client 2026-12-05: everyone DJs facing the viewer — the front-facing repaints (boatg-*, castf-* / castkf-*:
# scripts/planet-home/miniboat-front-queue.py) replace the older pictures wherever they exist. The front-facing cast on
# Flash (castf-*, with the size rule) came out big AND kept every character right; klein (castkf-*) changed the gorilla,
# the urchin and Gari, so Flash is used for the whole cast
CAST_FRONT_KLEIN: set[str] = set()


def pick(stem: str) -> Path:
    kind, k = stem.split('-', 1)
    # boatg-* (round 2 of the front-facing repaint: empty booth, toy proportions); boatf-* had a tiny DJ drawn in
    if kind == 'boat' and (SRC / f'boatg-{k}.png').exists():
        return SRC / f'boatg-{k}.png'
    if kind == 'cast':
        if k in CAST_FRONT_KLEIN and (SRC / f'castkf-{k}.png').exists():
            return SRC / f'castkf-{k}.png'
        if (SRC / f'castf-{k}.png').exists():
            return SRC / f'castf-{k}.png'
        if k in CAST_KLEIN and (SRC / f'castk-{k}.png').exists():
            return SRC / f'castk-{k}.png'
    return SRC / f'{stem}.png'


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    n = 0
    for p in sorted(SRC.glob('*.png')):
        stem = p.stem
        if not (stem.startswith('boat-') or stem.startswith('cast-')):
            continue
        p = pick(stem)
        im = clean(Image.open(p))
        square(im, 512).save(OUT / f'{stem}.webp', 'WEBP', quality=88, alpha_quality=90, method=6)
        n += 1
    print(n, 'minis')


if __name__ == '__main__':
    main()
