#!/usr/bin/env python3
"""
Client 2026-12-04/05 (水星の船が海から浮いて見える): how far does compositing go, against painting the ship IN the sea?
Lab only. Columns per ship and sample look (fox, rabbit — sample looks, never member photos):
  current  — the keyed ship pasted on the night sea as the app does now
  A        — the same picture composited better: despilled, choked and feathered edges, the hull sunk below a waterline,
             a rippled reflection, foam and splash at the waterline, a contact shadow, colour grading toward the night
  B        — the ship painted per member as one whole scene IN the sea (Seedream Flash, design/ship-blend-art-queue.json)
  disc     — a sail-less ship painted the same way, with the song as a round glowing record floating above it
             (1: the jacket cut to a circle and spinning; 2: M-R409-safe — the square jacket whole inside a spinning ring)
Each at player size (big) and home size (small). The jacket is warped onto the blank sail where there is one.

  python3 scripts/planet-home/ship-blend.py <out dir>
"""
import math
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(__file__))
from importlib import import_module  # noqa: E402

uf = import_module("ship-userfit")

SEL = "design/cast/ship-select"
LAB = "design/cast/ship-blend"
BG = "apps/web/public/planets/bg-mercury.webp"
JACKET = "apps/web/public/planets/sample/art-1.webp"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ship-blend"
os.makedirs(OUT, exist_ok=True)
FONT = "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf"


def bg_crop(w, h):
    bg = Image.open(BG).convert("RGBA")
    s = max(w / bg.width, h / bg.height)
    bg = bg.resize((int(bg.width * s) + 1, int(bg.height * s) + 1), Image.LANCZOS)
    return bg.crop(((bg.width - w) // 2, (bg.height - h) // 2, (bg.width - w) // 2 + w, (bg.height - h) // 2 + h))


def clean_cut(path):
    """key the green, despill the fringe, choke 1 px and feather"""
    im = Image.open(path).convert("RGB")
    rgb = np.asarray(im).astype(np.float32)
    a = uf.key_alpha(rgb.astype(np.uint8))
    a8 = (a * 255).astype(np.uint8)
    a8 = cv2.erode(a8, np.ones((3, 3), np.uint8))
    a8 = cv2.GaussianBlur(a8, (0, 0), 0.9)
    lim = np.maximum(rgb[..., 0], rgb[..., 2])
    g = rgb[..., 1]
    rgb[..., 1] = np.where(g > lim, lim + (g - lim) * 0.15, g)  # despill everywhere (green never dominates)
    return Image.fromarray(np.dstack([rgb.clip(0, 255).astype(np.uint8), a8]), "RGBA")


def hull_bottom(rgba):
    a = np.asarray(rgba.getchannel("A"))
    rows = np.where((a > 128).sum(1) > rgba.width * 0.04)[0]
    return int(rows.max()) if len(rows) else rgba.height


def grade_night(rgba, amount=0.18):
    a = np.asarray(rgba).astype(np.float32)
    rgb = a[..., :3]
    # cool moonlight + a violet aurora cast, slightly lower contrast (atmosphere), lights kept
    lum = rgb.mean(-1, keepdims=True)
    cool = rgb * np.array([0.86, 0.9, 1.08])
    rgb = rgb * (1 - amount) + cool * amount
    hi = np.clip((lum - 170) / 85, 0, 1)  # keep the bright lights warm
    rgb = rgb * (1 - hi * amount) + a[..., :3] * (hi * amount)
    rgb = rgb * 0.94 + np.array([6, 8, 18]) * 0.6
    a[..., :3] = rgb
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def improved(path, jacket=True):
    """A: the ship sunk into the sea with reflection, foam and grading — returned on a transparent canvas taller than the ship"""
    ship = clean_cut(path)
    if jacket:
        ship = uf.put_jacket(ship)
    ship = grade_night(ship)
    W, H = ship.size
    bot = hull_bottom(ship)
    top = int(np.where((np.asarray(ship.getchannel("A")) > 128).sum(1) > 4)[0].min())
    sh_h = bot - top
    wl = int(bot - sh_h * 0.10)  # waterline: the lowest tenth of the hull goes under
    canvas = Image.new("RGBA", (W, H + int(sh_h * 0.5)), (0, 0, 0, 0))
    # reflection: the hull above the waterline flipped, darkened, blurred, rippled, fading
    above = ship.crop((0, max(0, wl - int(sh_h * 0.55)), W, wl))
    refl = above.transpose(Image.FLIP_TOP_BOTTOM)
    r = np.asarray(refl).astype(np.float32)
    yy = np.arange(r.shape[0])[:, None]
    shift = (np.sin(yy / 3.2) * 3 + np.sin(yy / 9.0) * 2).astype(np.int32)
    out = np.zeros_like(r)
    for y in range(r.shape[0]):
        out[y] = np.roll(r[y], int(shift[y, 0]), axis=0)
    out[..., :3] = out[..., :3] * np.array([0.55, 0.6, 0.85])
    fade = np.clip(1 - yy / max(1, r.shape[0]), 0, 1) ** 1.6
    out[..., 3] = out[..., 3] * 0.55 * fade
    refl = Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGBA").filter(ImageFilter.GaussianBlur(2.2))
    canvas.alpha_composite(refl, (0, wl))
    # contact shadow / dark water just under the hull
    sh = Image.new("L", canvas.size, 0)
    alpha_row = np.asarray(ship.getchannel("A"))[wl]
    xs = np.where(alpha_row > 100)[0]
    x0, x1 = (int(xs.min()), int(xs.max())) if len(xs) else (int(W * 0.15), int(W * 0.85))
    ImageDraw.Draw(sh).ellipse([x0, wl - 10, x1, wl + 26], fill=150)
    canvas.paste(Image.new("RGBA", canvas.size, (4, 8, 22, 255)), (0, 0), sh.filter(ImageFilter.GaussianBlur(10)))
    # the ship, its bottom fading into the water below the waterline with a blue tint
    s = np.asarray(ship).astype(np.float32)
    ys = np.arange(H)[:, None]
    under = np.clip((ys - wl) / max(1, bot - wl), 0, 1)
    s[..., :3] = s[..., :3] * (1 - under[..., None] * 0.6) + np.array([10, 24, 60]) * under[..., None] * 0.6
    s[..., 3] = s[..., 3] * (1 - under ** 0.7)
    canvas.alpha_composite(Image.fromarray(s.clip(0, 255).astype(np.uint8), "RGBA"), (0, 0))
    # foam along the waterline and a splash at the bow
    rng = np.random.default_rng(7)
    foam = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(foam)
    for _ in range(int((x1 - x0) * 1.4)):
        x = rng.uniform(x0 - 8, x1 + 8)
        y = wl + rng.normal(0, 4)
        rr = rng.uniform(1.2, 4.2)
        d.ellipse([x - rr * 1.8, y - rr * 0.7, x + rr * 1.8, y + rr * 0.7], fill=(235, 242, 255, int(rng.uniform(90, 220))))
    for side in (x0, x1):
        for _ in range(60):
            x = side + rng.normal(0, 10)
            y = wl - abs(rng.normal(0, 16))
            rr = rng.uniform(1, 3)
            d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(240, 246, 255, int(rng.uniform(80, 200))))
    canvas.alpha_composite(foam.filter(ImageFilter.GaussianBlur(0.8)))
    return canvas, wl


def lights_on_water(base, colour, cx, wl, width):
    glow = Image.new("L", base.size, 0)
    d = ImageDraw.Draw(glow)
    for k in range(9):
        y = wl + 8 + k * 10
        w = width * (0.9 - k * 0.07)
        d.rectangle([cx - w / 2, y, cx + w / 2, y + 3], fill=int(110 - k * 10))
    glow = glow.filter(ImageFilter.GaussianBlur(4))
    base.paste(Image.new("RGBA", base.size, colour + (255,)), (0, 0), glow)


def scene_current(path, w, h, frac):
    return uf.scene(uf.put_jacket(uf.cut(path)), w, h, frac)


def scene_improved(path, w, h, frac, jacket=True, side_ships=()):
    bg = bg_crop(w, h)
    for sp, sx, sscale, dim in side_ships:
        s2, wl2 = improved(sp)
        sw2 = int(w * frac * sscale)
        s2 = s2.resize((sw2, int(sw2 * s2.height / s2.width)), Image.LANCZOS)
        arr = np.asarray(s2).astype(np.float32)
        arr[..., :3] = arr[..., :3] * dim + np.array([14, 18, 40]) * (1 - dim)
        s2 = Image.fromarray(arr.clip(0, 255).astype(np.uint8), "RGBA").filter(ImageFilter.GaussianBlur(1.2))
        bg.alpha_composite(s2, (int(sx - sw2 / 2), int(h * 0.60 - wl2 * sw2 / 768)))
    s, wl = improved(path, jacket)
    sw = int(w * frac)
    k = sw / s.width
    s = s.resize((sw, int(s.height * k)), Image.LANCZOS)
    y0 = int(h * 0.62 - wl * k)
    lights_on_water(bg, (255, 170, 210), w // 2, int(h * 0.62), sw * 0.5)
    bg.alpha_composite(s, ((w - sw) // 2, y0))
    return bg


def scene_painted(path, w, h, jacket=True):
    im = Image.open(path).convert("RGBA")
    if jacket:
        im = uf.put_jacket(im)
    if h < 300:
        # home size: the painted scene can't be cut from its sea, so it shows as a small framed card on the home sea
        bg = bg_crop(w, h)
        ch = int(h * 0.9)
        card = im.resize((int(ch * im.width / im.height), ch), Image.LANCZOS)
        m = Image.new("L", card.size, 0)
        ImageDraw.Draw(m).rounded_rectangle([0, 0, card.width - 1, card.height - 1], radius=10, fill=255)
        bg.paste(card, ((w - card.width) // 2, (h - ch) // 2), m)
        return bg
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s) + 1, int(im.height * s) + 1), Image.LANCZOS)
    # player: the scene IS the background (cropped to the frame, ship centred)
    return im.crop(((im.width - w) // 2, int((im.height - h) * 0.35), (im.width - w) // 2 + w, int((im.height - h) * 0.35) + h))


def disc(jacket_path, d, angle, mode, colour=(255, 120, 200)):
    """a floating glowing record: mode 'circle' = the jacket cut round (spinning); 'square' = the jacket whole in a spinning ring"""
    S = int(d * 1.5)
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    c = S / 2
    halo = Image.new("L", (S, S), 0)
    ImageDraw.Draw(halo).ellipse([c - d * 0.62, c - d * 0.62, c + d * 0.62, c + d * 0.62], fill=170)
    out.paste(Image.new("RGBA", (S, S), colour + (255,)), (0, 0), halo.filter(ImageFilter.GaussianBlur(d * 0.09)))
    rec = Image.new("RGBA", (d, d), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rec)
    rd.ellipse([0, 0, d - 1, d - 1], fill=(14, 12, 20, 255))
    for k in range(6, d // 2, 5):
        rd.ellipse([k, k, d - 1 - k, d - 1 - k], outline=(40, 36, 52, 255))
    jk = Image.open(jacket_path).convert("RGBA")
    if mode == "circle":
        j = jk.resize((int(d * 0.9), int(d * 0.9)), Image.LANCZOS)
        m = Image.new("L", j.size, 0)
        ImageDraw.Draw(m).ellipse([0, 0, j.width - 1, j.height - 1], fill=255)
        rec.paste(j, ((d - j.width) // 2, (d - j.height) // 2), m)
        hole = d * 0.04
        rd.ellipse([d / 2 - hole, d / 2 - hole, d / 2 + hole, d / 2 + hole], fill=(10, 10, 14, 255))
        rec = rec.rotate(angle, resample=Image.BICUBIC)
        out.alpha_composite(rec, (int(c - d / 2), int(c - d / 2)))
    else:
        rec = rec.rotate(angle, resample=Image.BICUBIC)
        out.alpha_composite(rec, (int(c - d / 2), int(c - d / 2)))
        side = int(d * 0.64)
        j = jk.resize((side, side), Image.LANCZOS)
        out.alpha_composite(j, (int(c - side / 2), int(c - side / 2)))
        ImageDraw.Draw(out).rectangle([c - side / 2 - 2, c - side / 2 - 2, c + side / 2 + 1, c + side / 2 + 1], outline=(255, 230, 190, 220), width=2)
    # rim light and a few sparkles / runes
    ring = Image.new("L", (S, S), 0)
    ImageDraw.Draw(ring).ellipse([c - d / 2, c - d / 2, c + d / 2, c + d / 2], outline=255, width=max(2, d // 60))
    out.paste(Image.new("RGBA", (S, S), (255, 220, 250, 255)), (0, 0), ring.filter(ImageFilter.GaussianBlur(1.2)))
    dd = ImageDraw.Draw(out)
    rng = np.random.default_rng(3)
    for i in range(14):
        t = i / 14 * math.tau + math.radians(angle) * 0.3
        rr = d * (0.56 + rng.uniform(0, 0.08))
        x, y = c + math.cos(t) * rr, c + math.sin(t) * rr
        s = rng.uniform(1.5, 3.5)
        dd.ellipse([x - s, y - s, x + s, y + s], fill=(255, 240, 255, 230))
    return out


def scene_disc(path, w, h, mode):
    base = scene_painted(path, w, h, jacket=False)
    d = int(w * 0.46)
    dsk = disc(JACKET, d, 24, mode)
    base.alpha_composite(dsk, ((w - dsk.width) // 2, int(h * 0.02)))
    return base


def label(img, text, size=20):
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, size)
    d.rectangle([0, 0, img.width, size + 12], fill=(0, 0, 0, 200))
    d.text((8, 4), text, font=f, fill=(255, 255, 255))
    return img


def tile(img_big, img_small, name):
    cell = Image.new("RGBA", (img_big.width, img_big.height + img_small.height + 6), (12, 12, 16, 255))
    cell.paste(img_big, (0, 0))
    cell.paste(img_small, (0, img_big.height + 6))
    return label(cell, name)


def main():
    W, H = 390, 690
    HW, HH = 390, 170
    ships = [("11", "flash2-11"), ("01", "flash2-01"), ("19", "flash2-19")]
    rows = []
    for s, cur in ships:
        for l in ("fox", "rabbit"):
            cpath = f"{SEL}/{cur}-{l}.jpg"
            if not os.path.exists(cpath):
                cpath = f"design/cast/ship-userfit/flash-{s}-{l}.jpg"
            cells = []
            cells.append(tile(scene_current(cpath, W, H, 0.95), scene_current(cpath, HW, HH, 0.3), f"{s}/{l} 今"))
            side = [(f"{SEL}/flash2-04-{l}.jpg", -W * 0.05, 0.7, 0.55), (f"{SEL}/flash2-18-{l}.jpg", W * 1.05, 0.7, 0.55)]
            side = [x for x in side if os.path.exists(x[0])]
            cells.append(tile(scene_improved(cpath, W, H, 0.95, side_ships=side), scene_improved(cpath, HW, HH, 0.3), f"{s}/{l} A 合成を改良"))
            bp = f"{LAB}/scene-{s}-{l}.jpg"
            if os.path.exists(bp):
                cells.append(tile(scene_painted(bp, W, H), scene_painted(bp, HW, HH), f"{s}/{l} B 海ごと描く"))
            row = Image.new("RGBA", (len(cells) * (W + 6), cells[0].height), (12, 12, 16, 255))
            for i, c in enumerate(cells):
                row.paste(c, (i * (W + 6), 0))
            rows.append(row)
    sheet = Image.new("RGBA", (max(r.width for r in rows), sum(r.height + 8 for r in rows)), (12, 12, 16, 255))
    y = 0
    for r in rows:
        sheet.paste(r, (0, y))
        y += r.height + 8
    sheet.convert("RGB").save(f"{OUT}/ship-blend-ab.png")
    print(f"{OUT}/ship-blend-ab.png")
    # the sail-less ships with the floating record
    cells = []
    for nm in sorted(os.listdir(LAB)):
        if not nm.startswith("nosail-") or not nm.endswith(".jpg"):
            continue
        p = f"{LAB}/{nm}"
        cells.append(tile(scene_disc(p, W, H, "circle"), scene_disc(p, HW, HH, "circle"), nm[7:-4] + " 円盤①"))
        cells.append(tile(scene_disc(p, W, H, "square"), scene_disc(p, HW, HH, "square"), nm[7:-4] + " 円盤②"))
    if cells:
        per = 4
        rws = [cells[i : i + per] for i in range(0, len(cells), per)]
        sh = Image.new("RGBA", (per * (W + 6), len(rws) * (cells[0].height + 8)), (12, 12, 16, 255))
        for ri, rw in enumerate(rws):
            for ci, c in enumerate(rw):
                sh.paste(c, (ci * (W + 6), ri * (cells[0].height + 8)))
        sh.convert("RGB").save(f"{OUT}/ship-blend-disc.png")
        print(f"{OUT}/ship-blend-disc.png")


if __name__ == "__main__":
    main()
