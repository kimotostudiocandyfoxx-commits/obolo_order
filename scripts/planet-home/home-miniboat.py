#!/usr/bin/env python3
"""
Client 2026-12-05 (水星のホーム): the mini DJ boat patterns side by side on the real Mercury home, at home size, plus the
pairing of every player ship with its mini boat.

  python3 scripts/planet-home/home-miniboat.py OUT.png

Cut-out: a robust green key — the background is the green connected to the picture's edges (flood fill), so green
inside the boat is never punched out; then despill and a one-pixel matte choke. A cut that leaves a box (lots of
opaque pixels on the border) is reported.
"""
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'design/cast/home-miniboat'
SEA = ROOT / 'apps/web/public/planets/mercury-ship/sea'
BG = ROOT / 'apps/web/public/planets/bg-mercury.webp'
FONT = '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
SAMPLES = [
    ('fox', 'art/review/saturn/gen-tests/look-photo1-chibi.png', '01', '#f5a746'),
    ('rabbit', 'art/review/saturn/gen-tests/look-photo2-chibi.png', '18', '#5ff0b0'),
    ('kimorin', 'apps/web/public/planets/sample/chibi-kimorin.webp', '08', '#f5c46a'),
    ('mikie', 'apps/web/public/planets/sample/chibi-mikie.webp', '16', '#ff9ad1'),
    ('monban', 'apps/web/public/planets/sample/chibi-monban.webp', '09', '#a35cff'),
    ('croco', 'apps/web/public/planets/sample/chibi-croco.webp', '19', '#f5b24f'),
]
SHIPS = ['01', '02', '03', '04', '06', '07', '08', '09', '10', '11', '12', '13', '14', '16', '17', '18', '19', '20', '21', '22', '23']
# 6 boats on a 390×844 home (centre x, waterline y, width): far ones higher and smaller
SLOTS = [(0.24, 0.55, 0.26), (0.72, 0.58, 0.27), (0.48, 0.66, 0.31), (0.20, 0.76, 0.34), (0.74, 0.79, 0.35), (0.46, 0.90, 0.38)]
W, H = 390, 844
BOXED: list[str] = []


def key_cut(im: Image.Image, name: str = '') -> Image.Image:
    a = np.asarray(im.convert('RGB'), dtype=np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # the key colour is the corners' colour: green (round 1) or magenta (round 2)
    corner = a[:6, :6].reshape(-1, 3).mean(0)
    magenta = corner[1] < min(corner[0], corner[2])
    keyness = ((np.minimum(r, b) - g) if magenta else (g - np.maximum(r, b))) / 255
    candidate = keyness > 0.10
    h, w = candidate.shape
    bgm = np.zeros_like(candidate)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if candidate[y, x] and not bgm[y, x]:
                bgm[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if candidate[y, x] and not bgm[y, x]:
                bgm[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and candidate[ny, nx] and not bgm[ny, nx]:
                bgm[ny, nx] = True
                q.append((ny, nx))
    alpha = np.where(bgm, 0.0, 1.0)
    edge = bgm & (keyness < 0.35)
    alpha = np.where(edge, np.clip(1 - (keyness - 0.10) / 0.25, 0, 1) * 0.6, alpha)
    am = Image.fromarray((alpha * 255).astype(np.uint8), 'L').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    alpha = np.asarray(am, dtype=np.float32) / 255
    # despill near the edge: take the key colour's excess out
    near = alpha < 0.999
    if magenta:
        spill = np.clip(np.minimum(r, b) - g - 6, 0, None)
        r = np.where(near, r - spill, r)
        b = np.where(near, b - spill, b)
    else:
        g = np.where(near, np.minimum(g, np.maximum(r, b) + 6), g)
    out = np.dstack([r, g, b, alpha * 255]).astype(np.uint8)
    img = Image.fromarray(out, 'RGBA')
    border = np.concatenate([alpha[0], alpha[-1], alpha[:, 0], alpha[:, -1]])
    if (border > 0.5).mean() > 0.2:
        BOXED.append(name)
    bb = img.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
    return img.crop(bb) if bb else img


def composite(boat: Image.Image, chibi_path: str) -> Image.Image:
    """the pre-made mini boat with the chibi standing behind its booth (the boat drawn over the chibi's legs)"""
    ch = Image.open(ROOT / chibi_path).convert('RGBA')
    bb = ch.getchannel('A').point(lambda v: 255 if v > 30 else 0).getbbox()
    ch = ch.crop(bb) if bb else ch
    ch_h = int(boat.height * 0.62)
    ch = ch.resize((int(ch.width * ch_h / ch.height), ch_h), Image.LANCZOS)
    top_pad = int(ch_h * 0.55)
    canvas = Image.new('RGBA', (boat.width, boat.height + top_pad), (0, 0, 0, 0))
    canvas.alpha_composite(ch, ((boat.width - ch.width) // 2, top_pad + int(boat.height * 0.30) - int(ch_h * 0.55)))
    canvas.alpha_composite(boat, (0, top_pad))
    bb = canvas.getchannel('A').getbbox()
    return canvas.crop(bb) if bb else canvas


def home_bg() -> Image.Image:
    bg = Image.open(BG).convert('RGB')
    s = max(W / bg.width, H / bg.height)
    return bg.resize((int(bg.width * s) + 1, int(bg.height * s) + 1)).crop((0, 0, W, H)).convert('RGBA')


def place(bg: Image.Image, piece: Image.Image, slot, colour: str) -> Image.Image:
    cx, wy, fw = slot
    pw = int(fw * W)
    ph = int(piece.height * pw / piece.width)
    piece = piece.resize((pw, ph), Image.LANCZOS)
    x = int(cx * W - pw / 2)
    y = int(wy * H - ph * 0.9)
    c = tuple(int(colour[i:i + 2], 16) for i in (1, 3, 5))
    glow = Image.new('RGBA', bg.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    d.ellipse([x + pw * 0.1, wy * H - 5, x + pw * 0.9, wy * H + 9], fill=c + (90,))
    d.ellipse([x + pw * 0.3, wy * H + 6, x + pw * 0.7, wy * H + 22], fill=c + (40,))
    bg = Image.alpha_composite(bg, glow.filter(ImageFilter.GaussianBlur(6)))
    # a white wake at the waterline
    wake = Image.new('RGBA', bg.size, (0, 0, 0, 0))
    ImageDraw.Draw(wake).ellipse([x + pw * 0.08, wy * H - 4, x + pw * 0.92, wy * H + 3], outline=(255, 255, 255, 110), width=2)
    bg = Image.alpha_composite(bg, wake.filter(ImageFilter.GaussianBlur(1)))
    bg.alpha_composite(piece, (x, y))
    return bg


def pattern_home(pattern: str) -> Image.Image:
    bg = home_bg()
    for (who, chibi, ship, colour), slot in zip(SAMPLES, SLOTS):
        if pattern in ('mini', 'mini2'):
            p = DIR / f'{pattern}-{ship}.jpg'
            piece = composite(key_cut(Image.open(p), f'{pattern}-{ship}'), chibi) if p.exists() else None
        else:
            p = DIR / f'{pattern}-{who}.jpg'
            piece = key_cut(Image.open(p), f'{pattern}-{who}') if p.exists() else None
        if piece is not None:
            bg = place(bg, piece, slot, colour)
    return bg.convert('RGB')


def label(im: Image.Image, title: str, sub: str) -> Image.Image:
    t = Image.new('RGB', (im.width, im.height + 56), (10, 12, 22))
    t.paste(im, (0, 56))
    d = ImageDraw.Draw(t)
    d.text((8, 4), title, fill=(245, 245, 245), font=ImageFont.truetype(FONT, 19))
    d.text((8, 30), sub, fill=(200, 200, 200), font=ImageFont.truetype(FONT, 15))
    return t


def pairing() -> Image.Image:
    """every player ship next to its mini boat"""
    tw, th = 150, 266
    cell = (tw + 170, th + 30)
    cols = 4
    rows = (len(SHIPS) + cols - 1) // cols
    g = Image.new('RGB', (cols * cell[0], rows * cell[1] + 40), (8, 9, 16))
    d = ImageDraw.Draw(g)
    d.text((8, 8), '再生画面の船（左）とホームのミニ船（右）— ミニ船は船ごとに一度だけ作る', fill=(240, 240, 240), font=ImageFont.truetype(FONT, 20))
    for i, s in enumerate(SHIPS):
        x0, y0 = (i % cols) * cell[0], 40 + (i // cols) * cell[1]
        sc = Image.open(SEA / f'sea-{s}.jpg').convert('RGB').resize((tw, th))
        g.paste(sc, (x0 + 4, y0 + 4))
        p = DIR / f'mini2-{s}.jpg'
        if not p.exists():
            p = DIR / f'mini-{s}.jpg'
        if p.exists():
            m = key_cut(Image.open(p), f'mini-{s}')
            m.thumbnail((160, 160), Image.LANCZOS)
            back = Image.new('RGBA', (160, th), (24, 34, 66, 255))
            back.alpha_composite(m, ((160 - m.width) // 2, (th - m.height) // 2))
            g.paste(back.convert('RGB'), (x0 + tw + 8, y0 + 4))
        d.text((x0 + 8, y0 + 8), s, fill=(255, 255, 255), font=ImageFont.truetype(FONT, 18))
    return g


def member_pairs() -> Image.Image:
    """per sample: their player ship, then each pattern's boat close up"""
    cols = ['klein', 'flash', 'mini', 'kmini', 'flash2', 'mini2', 'kmini2']
    names = {'klein': '1 klein', 'flash': '1 Flash', 'mini': '1 ミニ船＋合成', 'kmini': '1 ミニ船→klein', 'flash2': '2 Flash', 'mini2': '2 ミニ船＋合成', 'kmini2': '2 ミニ船→klein'}
    cw, chh = 210, 230
    g = Image.new('RGB', (cw * (len(cols) + 1), 34 + chh * len(SAMPLES)), (8, 9, 16))
    d = ImageDraw.Draw(g)
    for j, c in enumerate(['再生画面の船'] + [names[c] for c in cols]):
        d.text((j * cw + 6, 6), c, fill=(240, 240, 240), font=ImageFont.truetype(FONT, 16))
    for i, (who, chibi, ship, colour) in enumerate(SAMPLES):
        y0 = 34 + i * chh
        sc = Image.open(SEA / f'sea-{ship}.jpg').convert('RGB')
        sc.thumbnail((cw - 8, chh - 8))
        g.paste(sc, (4, y0 + 4))
        for j, c in enumerate(cols):
            if c in ('mini', 'mini2'):
                p = DIR / f'{c}-{ship}.jpg'
                piece = composite(key_cut(Image.open(p), ''), chibi) if p.exists() else None
            else:
                p = DIR / f'{c}-{who}.jpg'
                piece = key_cut(Image.open(p), '') if p.exists() else None
            if piece is None:
                continue
            piece.thumbnail((cw - 12, chh - 12), Image.LANCZOS)
            back = Image.new('RGBA', (cw - 8, chh - 8), (24, 34, 66, 255))
            back.alpha_composite(piece, ((back.width - piece.width) // 2, (back.height - piece.height) // 2))
            g.paste(back.convert('RGB'), ((j + 1) * cw + 4, y0 + 4))
    return g


def main():
    out = Path(sys.argv[1])
    tiles = [
        label(pattern_home('klein'), '1回目 一人ずつ klein', '一人 約0.5円 → 見た目作り 約29.9円'),
        label(pattern_home('flash'), '1回目 一人ずつ Flash', '一人 約2.9円 → 約32.3円（30円超え）'),
        label(pattern_home('mini'), '1回目 船ごとのミニ船＋合成', '一人 0円 → 約29.4円'),
        label(pattern_home('kmini'), '1回目 ミニ船を参照に klein', '一人 約0.5円 → 約29.9円'),
        label(pattern_home('flash2'), '2回目 一人ずつ Flash（強くデフォルメ）', '一人 約2.9円 → 約32.3円（30円超え）'),
        label(pattern_home('mini2'), '2回目 ミニ船＋合成', '一人 0円 → 約29.4円'),
        label(pattern_home('kmini2'), '2回目 ミニ船を参照に klein', '一人 約0.5円 → 約29.9円'),
    ]
    per = 4
    rows = (len(tiles) + per - 1) // per
    g = Image.new('RGB', (per * W + (per - 1) * 8, rows * (H + 56) + (rows - 1) * 8), (6, 6, 10))
    for i, t in enumerate(tiles):
        g.paste(t, ((i % per) * (W + 8), (i // per) * (H + 64)))
    g.save(out)
    pairing().save(out.with_name(out.stem + '-pairs.png'))
    member_pairs().save(out.with_name(out.stem + '-members.png'))
    print(out, g.size, 'boxed:', sorted(set(BOXED)))


if __name__ == '__main__':
    main()
