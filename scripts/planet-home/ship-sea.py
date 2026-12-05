#!/usr/bin/env python3
"""
Client 2026-12-05 (水星の船): the sail-less sea scenes (design/cast/ship-sea/sea-XX.jpg, Seedream Pro, nobody aboard).

  python3 scripts/planet-home/ship-sea.py glow                 # the main light colour of each scene's ship (JSON)
  python3 scripts/planet-home/ship-sea.py sheet OUT.png [ids]  # numbered sheet of the bases with their record disc
  python3 scripts/planet-home/ship-sea.py tests OUT.png [ids]  # base | fox | rabbit per ship, with the disc
  python3 scripts/planet-home/ship-sea.py export [ids]         # app pictures: public/planets/mercury-ship/sea/sea-XX.jpg

The disc of each scene (centre x, centre y, diameter — fractions of the picture width / height / width) is read from
packages/shared/src/mercuryShip.ts SHIP_SCENES when present, else the default.
"""
import colorsys
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SEA = ROOT / 'design/cast/ship-sea'
APP = ROOT / 'apps/web/public/planets/mercury-ship/sea'
SHARED = ROOT / 'packages/shared/src/mercuryShip.ts'
DEFAULT_DISC = (0.5, 0.19, 0.44)
FONT = '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'


def discs() -> dict:
    t = SHARED.read_text(encoding='utf-8')
    out = {}
    for m in re.finditer(r"'(\d\d)':\s*\{\s*disc:\s*\[([\d.]+),\s*([\d.]+),\s*([\d.]+)\]", t):
        out[m.group(1)] = (float(m.group(2)), float(m.group(3)), float(m.group(4)))
    return out


def glow_of(img: Image.Image) -> str:
    """the ship's own light colour: the main hue of the bright, coloured pixels of the ship's band (not the sky)"""
    a = np.asarray(img.convert('RGB').resize((180, 320)), dtype=np.float32) / 255
    band = a[int(320 * 0.34):int(320 * 0.72), int(180 * 0.08):int(180 * 0.92)].reshape(-1, 3)
    mx = band.max(1)
    mn = band.min(1)
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    keep = (mx > 0.62) & (s > 0.38)
    px = band[keep]
    if len(px) < 30:
        return '#ffc878'
    hs = np.array([colorsys.rgb_to_hsv(*p)[0] for p in px])
    w = (px.max(1) * (px.max(1) - px.min(1)))
    hist, edges = np.histogram(hs, bins=36, range=(0, 1), weights=w)
    sm = hist + 0.5 * np.roll(hist, 1) + 0.5 * np.roll(hist, -1)
    k = int(sm.argmax())
    sel = (hs >= edges[k]) & (hs < edges[k + 1])
    h = float(np.average(hs[sel], weights=w[sel])) if sel.any() else (k + 0.5) / 36
    r, g, b = colorsys.hls_to_rgb(h, 0.62, 0.9)
    return '#%02x%02x%02x' % (int(r * 255), int(g * 255), int(b * 255))


def disc_on(img: Image.Image, disc, glow: str, art: Image.Image | None = None) -> Image.Image:
    """the record as the app draws it: the jacket cut to a circle, a soft neon glow of the ship's colour behind it"""
    W, H = img.size
    cx, cy, d = disc
    R = d * W / 2
    out = img.convert('RGBA')
    halo = Image.new('RGBA', img.size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    col = tuple(int(glow[i:i + 2], 16) for i in (1, 3, 5))
    for k, al in ((1.55, 70), (1.3, 110), (1.12, 150)):
        hd.ellipse([cx * W - R * k, cy * H - R * k, cx * W + R * k, cy * H + R * k], fill=col + (al,))
    halo = halo.filter(ImageFilter.GaussianBlur(R * 0.28))
    out = Image.alpha_composite(out, halo)
    if art is None:
        art = Image.open(ROOT / 'apps/web/public/planets/sample/art-1.webp')
    s = int(R * 2)
    jac = art.convert('RGB').resize((s, s))
    mask = Image.new('L', (s * 4, s * 4), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, s * 4 - 1, s * 4 - 1], fill=255)
    mask = mask.resize((s, s), Image.LANCZOS)
    out.paste(jac, (int(cx * W - R), int(cy * H - R)), mask)
    return out.convert('RGB')


def tile(img: Image.Image, label: str, w=360) -> Image.Image:
    h = int(img.height * w / img.width)
    t = Image.new('RGB', (w, h + 34), (12, 14, 24))
    t.paste(img.resize((w, h)), (0, 34))
    ImageDraw.Draw(t).text((8, 4), label, fill=(240, 240, 240), font=ImageFont.truetype(FONT, 20))
    return t


def grid(tiles, cols, out):
    w, h = tiles[0].size
    rows = (len(tiles) + cols - 1) // cols
    g = Image.new('RGB', (cols * w + (cols - 1) * 6, rows * h + (rows - 1) * 6), (6, 6, 10))
    for i, t in enumerate(tiles):
        g.paste(t, ((i % cols) * (w + 6), (i // cols) * (h + 6)))
    g.save(out)
    print(out, g.size)


def ids_of(args):
    got = [a for a in args if re.fullmatch(r'\d\d', a)]
    return got or sorted(p.stem[4:] for p in SEA.glob('sea-*.jpg'))


def main():
    cmd = sys.argv[1]
    D = discs()
    names = {i['id'][4:]: i.get('ja', '') for i in json.loads((ROOT / 'design/ship-sea-art-queue.json').read_text(encoding='utf-8'))['items'] if i['id'].startswith('sea-')}
    if cmd == 'glow':
        print(json.dumps({k: glow_of(Image.open(SEA / f'sea-{k}.jpg')) for k in ids_of(sys.argv[2:])}, indent=1))
    elif cmd == 'sheet':
        ts = []
        for k in ids_of(sys.argv[3:]):
            im = Image.open(SEA / f'sea-{k}.jpg')
            ts.append(tile(disc_on(im, D.get(k, DEFAULT_DISC), glow_of(im)), f'{int(k)}  {names.get(k, "")}'))
        grid(ts, 6, sys.argv[2])
    elif cmd == 'tests':
        ts = []
        for k in ids_of(sys.argv[3:]):
            base = Image.open(SEA / f'sea-{k}.jpg')
            g = glow_of(base)
            ts.append(tile(disc_on(base, D.get(k, DEFAULT_DISC), g), f'{int(k)} {names.get(k, "")}'))
            for look in ('fox', 'rabbit'):
                p = SEA / f'test-{k}-{look}.jpg'
                ts.append(tile(disc_on(Image.open(p), D.get(k, DEFAULT_DISC), g) if p.exists() else Image.new('RGB', base.size, (40, 0, 0)), f'{int(k)} {look}'))
        grid(ts, 6, sys.argv[2])
    elif cmd == 'export':
        APP.mkdir(parents=True, exist_ok=True)
        for k in ids_of(sys.argv[2:]):
            Image.open(SEA / f'sea-{k}.jpg').convert('RGB').resize((720, 1280), Image.LANCZOS).save(APP / f'sea-{k}.jpg', quality=86)
            print('exported', k)


if __name__ == '__main__':
    main()
