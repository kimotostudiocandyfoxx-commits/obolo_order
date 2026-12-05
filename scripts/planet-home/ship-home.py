#!/usr/bin/env python3
"""
Client 2026-12-05 (水星の船): the home ship patterns side by side on the real Mercury home, at home size, 5 ships each.

  python3 scripts/planet-home/ship-home.py OUT.png

Patterns: the green paintings of design/cast/ship-home (<pattern>-<model>-<ship>-<look>.jpg) cut on the green, plus
"card" — the member's player scene shown as a small rounded card (no painting).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
HOME = ROOT / 'design/cast/ship-home'
SEA = ROOT / 'design/cast/ship-sea'
BG = ROOT / 'apps/web/public/planets/bg-mercury.webp'
FONT = '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
SAMPLES = [('01', 'fox'), ('09', 'rabbit'), ('16', 'fox'), ('18', 'rabbit'), ('23', 'fox')]
# where the 5 ships sail on a 390×844 home (centre x, waterline y, width): far ones higher and smaller
SLOTS = [(0.26, 0.56, 0.30), (0.74, 0.60, 0.32), (0.50, 0.68, 0.38), (0.22, 0.80, 0.42), (0.76, 0.86, 0.44)]
W, H = 390, 844


def key_cut(im: Image.Image) -> Image.Image:
    a = np.asarray(im.convert('RGB'), dtype=np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = (g - np.maximum(r, b)) / 255
    alpha = np.clip(1 - (m - 0.12) / 0.27, 0, 1)
    g2 = np.where(alpha < 0.98, np.minimum(g, np.maximum(r, b) + 8), g)
    out = np.dstack([r, g2, b, alpha * 255]).astype(np.uint8)
    img = Image.fromarray(out, 'RGBA')
    bb = img.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
    return img.crop(bb) if bb else img


def card(scene: Image.Image) -> Image.Image:
    w, h = scene.size
    c = scene.crop((int(w * 0.04), int(h * 0.28), int(w * 0.96), int(h * 0.72))).convert('RGBA')
    mask = Image.new('L', c.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, c.width - 1, c.height - 1], radius=int(c.width * 0.12), fill=255)
    c.putalpha(mask)
    return c


def home(pattern: str, model: str | None) -> Image.Image:
    bg = Image.open(BG).convert('RGB')
    s = max(W / bg.width, H / bg.height)
    bg = bg.resize((int(bg.width * s) + 1, int(bg.height * s) + 1)).crop((0, 0, W, H)).convert('RGBA')
    for (ship, look), (cx, wy, fw) in zip(SAMPLES, SLOTS):
        if pattern == 'card':
            p = SEA / f'test-{ship}-{look}.jpg'
            piece = card(Image.open(p)) if p.exists() else None
        else:
            p = HOME / f'{pattern}-{model}-{ship}-{look}.jpg'
            piece = key_cut(Image.open(p)) if p.exists() else None
        if piece is None:
            continue
        pw = int(fw * W)
        ph = int(piece.height * pw / piece.width)
        piece = piece.resize((pw, ph), Image.LANCZOS)
        x = int(cx * W - pw / 2)
        y = int(wy * H - ph * (0.5 if pattern == 'card' else 0.92))
        # a soft glow on the water under it
        glow = Image.new('RGBA', bg.size, (0, 0, 0, 0))
        ImageDraw.Draw(glow).ellipse([x + pw * 0.12, wy * H - 6, x + pw * 0.88, wy * H + 10], fill=(255, 210, 150, 70))
        bg = Image.alpha_composite(bg, glow.filter(ImageFilter.GaussianBlur(6)))
        bg.alpha_composite(piece, (x, y))
    return bg.convert('RGB')


def main():
    out = sys.argv[1]
    cols = [('simple', 'flash'), ('simple', 'klein'), ('sd', 'flash'), ('sd', 'klein'), ('cel', 'flash'), ('cel', 'klein'), ('lantern', 'flash'), ('lantern', 'klein'), ('card', None)]
    names = {'simple': 'a 少し簡略化', 'sd': 'b ちびデフォルメ', 'cel': 'c セル画風', 'lantern': 'e 光るシルエット', 'card': 'd 場面のカード'}
    cost = {'flash': '一人 約2.9円', 'klein': '一人 約0.5円', None: '0円'}
    tiles = []
    for pat, model in cols:
        im = home(pat, model)
        t = Image.new('RGB', (W, H + 56), (10, 12, 22))
        t.paste(im, (0, 56))
        d = ImageDraw.Draw(t)
        d.text((8, 4), f'{names[pat]}' + (f'（{model}）' if model else ''), fill=(245, 245, 245), font=ImageFont.truetype(FONT, 20))
        d.text((8, 30), cost[model], fill=(200, 200, 200), font=ImageFont.truetype(FONT, 16))
        tiles.append(t)
    n = len(tiles)
    cols_n = 5
    rows = (n + cols_n - 1) // cols_n
    g = Image.new('RGB', (cols_n * W + (cols_n - 1) * 8, rows * (H + 56) + (rows - 1) * 8), (6, 6, 10))
    for i, t in enumerate(tiles):
        g.paste(t, ((i % cols_n) * (W + 8), (i // cols_n) * (H + 64)))
    g.save(out)
    print(out, g.size)


if __name__ == '__main__':
    main()
