#!/usr/bin/env python3
"""
Mars on GPT (client 2026-12-06): the painted pictures of design/cast/mars4 (mars4-queue.py) → the app.

  rider-<cast>.jpg/.png   the cut (runware:109@1) loses the thin semi-transparent disc — its glowing rim and faint glass
                          are put back from the painting: on the plain grey background, every pixel of the lower part that
                          differs from the grey gets an alpha from how much it differs (the rim's glow, the glass), its
                          colour un-mixed from the grey; the figure keeps the cut's alpha
                          → apps/web/public/planets/mars-rider/cast-<cast>.webp (512×768)
  home-<x>.jpg, sky-<x>   → apps/web/public/planets/bg-mars.webp (the home) and continents/mars/sea.webp (the sky view): the picked HOME / SKY
  room-<d>-<colour>.jpg   → apps/web/public/planets/mars-room/room-<d>-<colour>.webp (720×1280) and the measured screen
                          (the dark square) → apps/web/lib/player/marsRoomLayouts.json

The API does the same disc restore on a member's rider (apps/api/src/look/mars-rider.ts riderWithDisc).

  python3 scripts/planet-home/mars4-export.py [--sheet OUT.jpg NAME...]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'design/cast/mars4'
PUB = ROOT / 'apps/web/public/planets'
HOME = 'home-a'
SKY = 'sky-a'
# the residents' rider names in the app (MISAKO⭐︎ and the cast keys of lib/player/marsRoom.ts)
RIDER_STORED = (512, 768)
ROOM_STORED = (720, 1280)
# screens the measuring misreads (dark pillars beside the screen), measured by eye: [cx, cy, side]
SCREEN_FIX = {'e-green': [0.5, 0.28, 0.57]}

# the disc restore: the part of the picture below this share of the height, the grey difference it starts at and spans
LOWER, LO, SPAN = 0.45, 16.0, 46.0


def restore(jpg: Path, png: Path) -> Image.Image:
    P = np.asarray(Image.open(jpg).convert('RGB')).astype(np.float32)
    C = np.asarray(Image.open(png).convert('RGBA').resize((P.shape[1], P.shape[0]))).astype(np.float32)
    h = P.shape[0]
    border = np.concatenate([P[:8].reshape(-1, 3), P[-8:].reshape(-1, 3), P[:, :8].reshape(-1, 3), P[:, -8:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    d = np.sqrt(((P - bg) ** 2).sum(-1))
    a = np.clip((d - LO) / SPAN, 0, 1)
    a = np.where(np.arange(h)[:, None] >= int(h * LOWER), a, 0)
    ca = C[..., 3] / 255
    na = np.maximum(ca, a)
    unmixed = (P - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 1e-3)
    rgb = np.where((a > ca)[..., None], np.clip(unmixed, 0, 255), C[..., :3])
    return Image.fromarray(np.dstack([rgb, na * 255]).astype(np.uint8), 'RGBA')


def stored_rider(im: Image.Image) -> Image.Image:
    bbox = im.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox()
    if bbox:
        im = im.crop(bbox)
    W, H = RIDER_STORED
    s = min(W * 0.94 / im.width, H * 0.96 / im.height)
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    out = Image.new('RGBA', RIDER_STORED, (0, 0, 0, 0))
    # the disc at the bottom (the app stands the rider on its disc's centre)
    out.alpha_composite(im, ((W - im.width) // 2, H - im.height - round(H * 0.02)))
    return out


# the 10 member colours (GACHA_PALETTE hexes)
HEX = {'red': '#E03A45', 'orange': '#F28A2E', 'yellow': '#F2C94C', 'green': '#3FA65B', 'sky': '#6CC6EE', 'blue': '#2F5BD3',
       'purple': '#7B52C7', 'pink': '#F28DB8', 'white': '#F5F2EA', 'black': '#25252E'}


def empty_disc(hex_: str) -> Image.Image:
    """the empty glowing disc (a rider not painted, or given up): a thin glass ellipse with a glowing rim, at the bottom"""
    W, H = RIDER_STORED
    r, g, b = (int(hex_[i:i + 2], 16) for i in (1, 3, 5))
    if hex_ == HEX['black']:
        r, g, b = 200, 210, 230  # obsidian: a silver-white edge light
    cx, cy, rx, ry = W / 2, H - 70, 220, 42
    box = (cx - rx, cy - ry, cx + rx, cy + ry)
    glass = Image.new('RGBA', RIDER_STORED, (0, 0, 0, 0))
    ImageDraw.Draw(glass).ellipse(box, fill=(r, g, b, 46))
    glow = Image.new('RGBA', RIDER_STORED, (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse(box, outline=(r, g, b, 255), width=14)
    glow = glow.filter(ImageFilter.GaussianBlur(10))
    rim = Image.new('RGBA', RIDER_STORED, (0, 0, 0, 0))
    ImageDraw.Draw(rim).ellipse(box, outline=(min(255, r + 70), min(255, g + 70), min(255, b + 70), 255), width=4)
    out = Image.new('RGBA', RIDER_STORED, (0, 0, 0, 0))
    for layer in (glow, glass, rim):
        out.alpha_composite(layer)
    return out


def measure_screen(jpg: Path) -> list[float]:
    """the dark square screen: the biggest near-black square in the upper middle → [cx, cy, side] as shares of the width / height"""
    im = Image.open(jpg).convert('L')
    w, h = im.size
    g = np.asarray(im).astype(np.float32)
    dark = g < 40
    # columns / rows of the upper 70% where most pixels are dark
    top = dark[: int(h * 0.7)]
    cols = top.mean(0)
    best = None
    for thr in (0.5, 0.4, 0.3):
        xs = np.where(cols > thr * cols.max())[0]
        if len(xs) < w * 0.25:
            continue
        # the longest run of dark columns
        runs, start = [], xs[0]
        for p, q in zip(xs, xs[1:]):
            if q != p + 1:
                runs.append((start, p))
                start = q
        runs.append((start, xs[-1]))
        x0, x1 = max(runs, key=lambda r: r[1] - r[0])
        rows = dark[: int(h * 0.75), x0:x1 + 1].mean(1)
        ys = np.where(rows > 0.6)[0]
        if len(ys) < 10:
            continue
        runs, start = [], ys[0]
        for p, q in zip(ys, ys[1:]):
            if q > p + 3:
                runs.append((start, p))
                start = q
        runs.append((start, ys[-1]))
        y0, y1 = max(runs, key=lambda r: r[1] - r[0])
        best = (x0, x1, y0, y1)
        break
    if not best:
        return [0.5, 0.36, 0.6]
    x0, x1, y0, y1 = best
    side = min(x1 - x0, y1 - y0)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    return [round(cx / w, 4), round(cy / h, 4), round(side / w, 4)]


def room_sheet(out: str) -> None:
    """every room with its measured screen drawn on it (a row per design)"""
    from PIL import ImageDraw
    rooms = sorted(SRC.glob('room-*.jpg'))
    designs = sorted({p.stem.split('-')[1] for p in rooms})
    cols = ['red', 'orange', 'yellow', 'green', 'sky', 'blue', 'purple', 'pink', 'white', 'black']
    tw, th = 162, 288
    s = Image.new('RGB', (tw * 10, th * len(designs)), (20, 10, 30))
    for r, d in enumerate(designs):
        for c, col in enumerate(cols):
            p = SRC / f'room-{d}-{col}.jpg'
            if not p.exists():
                continue
            im = Image.open(p).convert('RGB').resize((tw, th))
            cx, cy, side = measure_screen(p)
            g = ImageDraw.Draw(im)
            half = side * tw / 2
            g.rectangle((cx * tw - half, cy * th - half, cx * tw + half, cy * th + half), outline=(0, 255, 0), width=2)
            s.paste(im, (c * tw, r * th))
    s.save(out, quality=85)


def sheet(out: str, names: list[str]) -> None:
    tiles = []
    for n in names:
        old = Image.open(SRC / f'{n}.png').convert('RGBA')
        new = restore(SRC / f'{n}.jpg', SRC / f'{n}.png')
        for x in (old, new):
            bg = Image.new('RGBA', x.size, (40, 18, 64, 255))
            bg.alpha_composite(x)
            tiles.append(bg.convert('RGB').resize((256, 384)))
    s = Image.new('RGB', (256 * len(tiles), 384))
    for i, t in enumerate(tiles):
        s.paste(t, (256 * i, 0))
    s.save(out, quality=85)


def main() -> None:
    if len(sys.argv) > 2 and sys.argv[1] == '--rooms':
        room_sheet(sys.argv[2])
        return
    if len(sys.argv) > 2 and sys.argv[1] == '--sheet':
        sheet(sys.argv[2], sys.argv[3:])
        return
    (PUB / 'mars-rider').mkdir(parents=True, exist_ok=True)
    (PUB / 'mars-room').mkdir(parents=True, exist_ok=True)
    for png in sorted(SRC.glob('rider-*.png')):
        k = png.stem.removeprefix('rider-')
        stored_rider(restore(png.with_suffix('.jpg'), png)).save(PUB / f'mars-rider/cast-{k}.webp', quality=88, method=6)
    for c, hx in HEX.items():
        empty_disc(hx).save(PUB / f'mars-rider/disc-{c}.webp', quality=90, method=6)
    for out, src in (('bg-mars.webp', HOME), ('continents/mars/sea.webp', SKY)):
        if (SRC / f'{src}.jpg').exists():
            Image.open(SRC / f'{src}.jpg').convert('RGB').resize((720, 1280), Image.LANCZOS).save(PUB / out, quality=86, method=6)
    layouts = {}
    for jpg in sorted(SRC.glob('room-*.jpg')):
        k = jpg.stem.removeprefix('room-')
        Image.open(jpg).convert('RGB').resize(ROOM_STORED, Image.LANCZOS).save(PUB / f'mars-room/room-{k}.webp', quality=84, method=6)
        layouts[k] = SCREEN_FIX.get(k) or measure_screen(jpg)
    out = ROOT / 'apps/web/lib/player/marsRoomScreens.json'
    out.write_text('{\n' + ',\n'.join(f'  "{k}": {json.dumps(v)}' for k, v in sorted(layouts.items())) + '\n}\n')
    print(len(layouts), 'rooms;', len(list(SRC.glob('rider-*.png'))), 'riders')


if __name__ == '__main__':
    main()
