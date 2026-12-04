#!/usr/bin/env python3
"""
Client 2026-12-04 (水星の船): the kept catalog ships for the members' own ships (packages/shared mercuryShip.ts).
  - apps/web/public/planets/mercury-ship/catalog/cat-NN.jpg: the green-backed painting (768x1024), the first reference
    the API paints a member's ship from (MercuryShipService) and the empty ship it compares the sail with;
  - .../catalog/cat-NN.webp: the same cut on the green (the whole 3:4 canvas kept), the empty ship the app shows until a
    member's own picture is painted (and for residents with none);
  - prints SHIP_SAILS: the patch of the sail the square jacket is laid on — the blank cream sail (the largest bright,
    smooth blob), pulled in from its edges and narrowed to a square: at the TOP of a tall sail (the DJ's ears and hood
    may reach the bottom of the sail; the jacket stays above them), in the middle of a wide one;
  - with --check: the API's sail check (the share of the patch that differs from the empty ship) on every test picture
    of the selection (design/cast/ship-select/flash2-NN-<look>.jpg), and a check sheet with the patches drawn.

  python3 -I scripts/planet-home/ship-catalog.py [--check out.jpg]
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

KEPT = ["01", "02", "03", "04", "08", "11", "12", "14", "16", "17", "18", "19", "20", "23"]
CAT = "design/cast/ship-catalog"
SEL = "design/cast/ship-select"
OUT = "apps/web/public/planets/mercury-ship/catalog"
W, H = 768, 1024
INSET = 0.86
# a sail whose bottom the DJ's ears may reach (round 2: ship 03's fox): the patch starts higher up
BOTTOM_TRIM = {"03": 0.12}


def key_alpha(rgb):
    r, g, b = (rgb[..., i].astype(float) for i in range(3))
    over = g - np.maximum(r, b)
    return np.clip(1.0 - (over - 30.0) / 70.0, 0.0, 1.0)


def cut(im):
    rgb = np.asarray(im.convert("RGB"))
    a = key_alpha(rgb)
    out = rgb.astype(float).copy()
    lim = np.maximum(out[..., 0], out[..., 2])
    out[..., 1] = np.where(a < 0.98, np.minimum(out[..., 1], lim + 8), out[..., 1])
    return Image.fromarray(np.dstack([out.clip(0, 255).astype(np.uint8), (a * 255).astype(np.uint8)]), "RGBA")


def sail_corners(rgb):
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
    mu = cv2.blur(g, (7, 7))
    sd = np.sqrt(np.clip(cv2.blur(g * g, (7, 7)) - mu * mu, 0, None))
    r = rgb[..., 0].astype(int)
    b = rgb[..., 2].astype(int)
    green = (rgb[..., 1].astype(int) - np.maximum(r, b)) > 30
    m = ((hsv[..., 2] > 165) & (sd < 7) & ~green & (r >= b)).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m)
    k = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    blob = (lab == k).astype(np.uint8) * 255
    cs, _ = cv2.findContours(blob, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    pts = cv2.convexHull(max(cs, key=cv2.contourArea)).reshape(-1, 2).astype(np.float32)
    s = pts.sum(1)
    d = np.diff(pts, axis=1).ravel()
    return np.array([pts[np.argmin(s)], pts[np.argmin(d)], pts[np.argmax(s)], pts[np.argmax(d)]], np.float32)


def patch(q, n=""):
    c = q.mean(0)
    q = c + (q - c) * INSET
    tl, tr, br, bl = q
    t = BOTTOM_TRIM.get(n, 0)
    bl, br = tl + (bl - tl) * (1 - t), tr + (br - tr) * (1 - t)
    w = (np.linalg.norm(tr - tl) + np.linalg.norm(br - bl)) / 2
    h = (np.linalg.norm(bl - tl) + np.linalg.norm(br - tr)) / 2
    lerp = lambda p, q_, t: p + (q_ - p) * t
    if h > w:
        # a square at the top of a tall sail
        t = w / h
        bl, br = lerp(tl, bl, t), lerp(tr, br, t)
    elif w > h:
        t0 = (1 - h / w) / 2
        tl, tr, br, bl = lerp(tl, tr, t0), lerp(tl, tr, 1 - t0), lerp(bl, br, 1 - t0), lerp(bl, br, t0)
    return np.array([tl, tr, br, bl], np.float32)


def in_quad(q, x, y):
    sign = 0
    for k in range(4):
        x0, y0 = q[k]
        x1, y1 = q[(k + 1) % 4]
        c = (x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)
        if c:
            s = 1 if c > 0 else -1
            if sign and s != sign:
                return False
            sign = s
    return True


def changed(painted, empty, qf):
    """as apps/api look/mercury-ship.ts sailChanged: 96x128 grey, blur 1, the patch pulled in 6%, |diff| > 38"""
    def grey(im):
        im = Image.alpha_composite(Image.new("RGBA", im.size, (0, 255, 0, 255)), im.convert("RGBA")) if im.mode == "RGBA" else im
        return np.asarray(im.convert("L").resize((96, 128), Image.BILINEAR).filter(ImageFilter.GaussianBlur(1))).astype(int)
    a, c = grey(painted), grey(empty)
    cx, cy = qf.mean(0)
    q = np.array([[cx + (x - cx) * 0.94, cy + (y - cy) * 0.94] for x, y in qf])
    inside = ch = 0
    for y in range(128):
        for x in range(96):
            if in_quad(q, (x + 0.5) / 96, (y + 0.5) / 128):
                inside += 1
                ch += abs(a[y, x] - c[y, x]) > 38
    return ch / max(1, inside)


def main():
    os.makedirs(OUT, exist_ok=True)
    sails = {}
    for n in KEPT:
        im = Image.open(f"{CAT}/cat-{n}.jpg").convert("RGB").resize((W, H), Image.LANCZOS)
        im.save(f"{OUT}/cat-{n}.jpg", quality=90)
        cut(im).save(f"{OUT}/cat-{n}.webp", quality=88)
        q = patch(sail_corners(np.asarray(im)), n)
        sails[n] = q / np.array([W, H], np.float32)
    print("export const SHIP_SAILS: Readonly<Record<string, ShipQuad>> = {")
    for n, q in sails.items():
        print(f"  '{n}': [{', '.join(f'[{x:.4f}, {y:.4f}]' for x, y in q)}],")
    print("};")
    if "--check" in sys.argv:
        out = sys.argv[sys.argv.index("--check") + 1]
        tiles = []
        for n in KEPT:
            empty = Image.open(f"{OUT}/cat-{n}.jpg")
            row = [empty]
            for who in ("fox", "rabbit"):
                p = f"{SEL}/flash2-{n}-{who}.jpg"
                im = Image.open(p).convert("RGB").resize((W, H))
                c = changed(im, empty, sails[n])
                print(f"{n} {who}: sail patch changed {c * 100:.1f}%{'  FAIL' if c > 0.04 else ''}")
                row.append(im)
            tiles.append(row)
        tw, th = 240, 320
        sheet = Image.new("RGB", (3 * tw * 2, th * ((len(tiles) + 1) // 2)), (16, 16, 24))
        for i, row in enumerate(tiles):
            for j, im in enumerate(row):
                t = im.resize((tw, th))
                d = ImageDraw.Draw(t)
                d.polygon([(x * tw, y * th) for x, y in sails[KEPT[i]]], outline=(255, 0, 255), width=2)
                d.text((4, 4), KEPT[i], fill=(255, 255, 255))
                sheet.paste(t, ((i % 2) * 3 * tw + j * tw, (i // 2) * th))
        sheet.save(out, quality=86)
    if "--cast" in sys.argv:
        # the residents', KIMORIN's and MIKIE's own ships (design/mercury-cast-ships-art-queue.json): checked like a
        # member's, cut into public/planets/mercury-ship/cast/ship-<key>.webp
        import json
        out = sys.argv[sys.argv.index("--cast") + 1]
        cast = json.load(open("design/cast/mercury-cast-ships-map.json"))
        os.makedirs("apps/web/public/planets/mercury-ship/cast", exist_ok=True)
        tiles = []
        for key, n in cast.items():
            im = Image.open(f"design/cast/mercury-cast-ships/cast-{key}.jpg").convert("RGB").resize((W, H), Image.LANCZOS)
            c = changed(im, Image.open(f"{OUT}/cat-{n}.jpg"), sails[n])
            print(f"cast {key} on {n}: sail patch changed {c * 100:.1f}%{'  FAIL' if c > 0.04 else ''}")
            cut(im).save(f"apps/web/public/planets/mercury-ship/cast/ship-{key}.webp", quality=88)
            t = im.resize((240, 320))
            d = ImageDraw.Draw(t)
            d.polygon([(x * 240, y * 320) for x, y in sails[n]], outline=(255, 0, 255), width=2)
            d.text((4, 4), f"{key} {n}", fill=(255, 255, 255))
            tiles.append(t)
        sheet = Image.new("RGB", (240 * 5, 320 * ((len(tiles) + 4) // 5)), (16, 16, 24))
        for i, t in enumerate(tiles):
            sheet.paste(t, ((i % 5) * 240, (i // 5) * 320))
        sheet.save(out, quality=86)


main()
