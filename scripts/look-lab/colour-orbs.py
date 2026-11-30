#!/usr/bin/env python3
"""
Look gacha prototype (client 2026-11-30): the favourite-colour picker as glowing magic orbs, not a grid of swatches —
each orb filled with one palette colour (design/look-lab/archetypes.json `palette`), a prismatic one for おまかせ,
floating at different heights over the Moon temple's bowl of water (onboarding/s/moon-bowl.jpg), with OBOLON's bubble.
Drawn, nothing painted.   python3 scripts/look-lab/colour-orbs.py → design/refs/2026-11-30-look-gacha/04-colour-orbs.jpg
"""
from __future__ import annotations

import colorsys
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FONT = '/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
PAL = json.load(open(os.path.join(ROOT, 'design', 'look-lab', 'archetypes.json')))['palette']
S = 2  # drawn at 2× the phone's 390 × 844 points
W, H = 390 * S, 844 * S
NAME = 'ソラ'  # the member's name in the mockup ({name})


def font(px):
    return ImageFont.truetype(FONT, px * S)


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def backdrop():
    bg = Image.open(os.path.join(ROOT, 'apps', 'web', 'public', 'onboarding', 's', 'moon-bowl.jpg')).convert('RGB')
    s = H / bg.height
    bg = bg.resize((int(bg.width * s), H), Image.LANCZOS)
    x = (bg.width - W) // 2
    bg = bg.crop((x, 0, x + W, H))
    bg = ImageEnhance.Brightness(bg).enhance(0.72)
    # darker at the top for the bubble
    g = np.linspace(0.55, 0, H)[:, None, None]
    a = np.asarray(bg).astype(np.float32)
    a = a * (1 - g * 0.8) + np.array((6, 8, 24), np.float32) * g * 0.8
    return Image.fromarray(a.clip(0, 255).astype(np.uint8)).convert('RGBA')


def orb(r, rgb=None, prism=False):
    """a glass orb of radius r with its glow, as an RGBA tile 4r × 4r (the orb in the middle)"""
    T = r * 4
    yy, xx = np.mgrid[0:T, 0:T].astype(np.float32)
    cx = cy = T / 2
    dx, dy = (xx - cx) / r, (yy - cy) / r
    d = np.hypot(dx, dy)
    inside = d <= 1
    if prism:
        ang = (np.arctan2(dy, dx) / (2 * math.pi) + 0.5 + d * 0.25) % 1
        hsv = np.vectorize(lambda h: colorsys.hsv_to_rgb(h, 0.55, 1.0), otypes=[float, float, float])(ang)
        base = np.dstack(hsv) * 255
        glowc = np.array((255, 236, 250), np.float32)
    else:
        base = np.ones((T, T, 3), np.float32) * np.array(rgb, np.float32)
        glowc = np.array(rgb, np.float32)
    # the body: brighter core, a darker rim, light from the upper left
    shade = 1.15 - 0.45 * d ** 2 + 0.25 * np.clip(-(dx + dy) * 0.5, -1, 1)
    body = np.clip(base * shade[..., None], 0, 255)
    # inner glow: the colour lit from inside
    core = np.exp(-(d / 0.55) ** 2)[..., None]
    body = body * (1 - core * 0.35) + np.minimum(255, base * 0.6 + 140) * core * 0.35
    # a white highlight and a thin bright rim
    hl = np.exp(-(((dx + 0.38) / 0.28) ** 2 + ((dy + 0.42) / 0.18) ** 2))[..., None]
    body = body * (1 - hl * 0.9) + 255 * hl * 0.9
    rim = np.exp(-((d - 0.97) / 0.035) ** 2)[..., None]
    body = body * (1 - rim * 0.5) + np.minimum(255, base + 90) * rim * 0.5
    out = np.zeros((T, T, 4), np.float32)
    # the glow: soft halo outside
    halo = np.clip(np.exp(-((d - 1) / 0.55) ** 2) * (d > 1) * 0.85, 0, 1)
    out[..., :3] = glowc
    out[..., 3] = halo * 255
    aa = np.clip((1 - d) * r + 0.5, 0, 1)
    out[..., :3] = out[..., :3] * (1 - aa[..., None]) + body * aa[..., None]
    out[..., 3] = np.maximum(out[..., 3], aa * 255 * 0.97)
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA')


def bubble(im, x, y, w, text):
    d = ImageDraw.Draw(im)
    f = font(17)
    h = 54 * S
    d.rounded_rectangle((x, y, x + w, y + h), radius=18 * S, fill=(14, 14, 30, 225), outline=(222, 190, 120, 255), width=2 * S)
    d.polygon([(x + 20 * S, y + h // 2 - 8 * S), (x - 10 * S, y + h // 2 + 4 * S), (x + 22 * S, y + h // 2 + 8 * S)], fill=(14, 14, 30, 225))
    d.line([(x + 1 * S, y + h // 2 - 6 * S), (x - 10 * S, y + h // 2 + 4 * S), (x + 1 * S, y + h // 2 + 8 * S)], fill=(222, 190, 120, 255), width=2 * S)
    d.text((x + 18 * S, y + h // 2), text, font=f, fill=(240, 236, 226), anchor='lm')


def main():
    im = backdrop()
    # OBOLON and the bubble
    ob = Image.open(os.path.join(ROOT, 'apps', 'web', 'public', 'onboarding', 'obolon.webp')).convert('RGBA').resize((92 * S, 92 * S), Image.LANCZOS)
    im.alpha_composite(ob, (10 * S, 70 * S))
    bubble(im, 104 * S, 89 * S, 270 * S, f'、、、{NAME}の好きな色は？')
    d = ImageDraw.Draw(im)
    d.text((W // 2, 186 * S), '服と小物が、その色になる', font=font(14), fill=(200, 196, 214), anchor='mm')
    # the orbs: two staggered arcs over the bowl, floating at different heights
    spots = [  # (x, y) in points, radius
        (50, 330, 25), (118, 296, 27), (195, 280, 29), (272, 296, 27), (340, 330, 25),
        (38, 438, 23), (101, 420, 25), (164, 404, 24), (226, 404, 24), (289, 420, 25), (352, 438, 23),
    ]
    order = ['red', 'orange', 'omakase', 'yellow', 'green', 'sky', 'blue', 'purple', 'pink', 'white', 'black']
    pal = {p['id']: p for p in PAL}
    glints = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glints)
    chosen = 'sky'
    for (x, y, r), cid in zip(spots, order):
        p = pal[cid]
        rgb = hexrgb(p['hex']) if p['hex'] else None
        if cid == 'black':
            rgb = (48, 44, 70)  # a dark orb still glows a little
        tile = orb(r * S, rgb, prism=cid == 'omakase')
        X, Y = x * S - tile.width // 2, y * S - tile.height // 2
        if cid == chosen:
            # the touch hint: a soft pulse ring around one orb
            ring = Image.new('RGBA', tile.size, (0, 0, 0, 0))
            rd = ImageDraw.Draw(ring)
            c = tile.width // 2
            for k, a in ((int(r * 1.45 * S), 200), (int(r * 1.8 * S), 90)):
                rd.ellipse((c - k, c - k, c + k, c + k), outline=(255, 255, 255, a), width=2 * S)
            im.alpha_composite(ring.filter(ImageFilter.GaussianBlur(0.6 * S)), (X, Y))
        im.alpha_composite(tile, (X, Y))
        d = ImageDraw.Draw(im)
        d.text((x * S, (y + r + 13) * S), p['ja'], font=font(11), fill=(236, 232, 222), anchor='mm', stroke_width=2, stroke_fill=(10, 10, 24))
        # the orb's light on the water of the bowl
        gx = W // 2 + (x * S - W // 2) * 0.55
        gy = 545 * S + (y - 280) * 0.1 * S
        col = rgb if rgb else (255, 230, 250)
        gd.ellipse((gx - 9 * S, gy - 2.5 * S, gx + 9 * S, gy + 2.5 * S), fill=col + (150,))
    im.alpha_composite(glints.filter(ImageFilter.GaussianBlur(3 * S)))
    d = ImageDraw.Draw(im)
    # a finger hint near the chosen orb
    hx, hy = 84 * S, 458 * S
    d.text((hx, hy), '☝', font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 26 * S) if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf') else font(24), fill=(255, 255, 255, 230), anchor='mm')
    # the hint and the footer
    d.rounded_rectangle((60 * S, 720 * S, 330 * S, 764 * S), radius=22 * S, fill=(10, 10, 26, 200), outline=(222, 190, 120, 160), width=1 * S)
    d.text((W // 2, 742 * S), '好きな光の玉に、ふれてね', font=font(16), fill=(222, 190, 120), anchor='mm')
    d.text((W // 2, 784 * S), '虹色の玉は「おまかせ」——姿にいちばん似合う色', font=font(11), fill=(190, 186, 204), anchor='mm')
    # status bar
    d.text((24 * S, 22 * S), '9:41', font=font(14), fill=(240, 240, 240), anchor='lm')
    # the phone frame
    frame = Image.new('RGB', (W + 40 * S, H + 40 * S), (24, 24, 30))
    mask = Image.new('L', (W, H), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, W - 1, H - 1), radius=44 * S, fill=255)
    frame.paste(im.convert('RGB'), (20 * S, 20 * S), mask)
    ImageDraw.Draw(frame).rounded_rectangle((18 * S, 18 * S, W + 21 * S, H + 21 * S), radius=46 * S, outline=(70, 70, 80), width=3 * S)
    dst = os.path.join(ROOT, 'design', 'refs', '2026-11-30-look-gacha', '04-colour-orbs.jpg')
    frame.save(dst, quality=88, optimize=True, progressive=True)
    print(dst, frame.size)


if __name__ == '__main__':
    main()
