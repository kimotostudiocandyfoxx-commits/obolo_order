#!/usr/bin/env python3
"""
Client 2026-12-04 (水星): where each painted ship's sail is, as four corners in the sail's plane, and the deck under it
where the DJ stands. The sail cloth is the biggest blob of cream in the upper three quarters; its outline is fitted
with a four-cornered polygon (top-left, top-right, bottom-right, bottom-left), narrowed to a square on the sail when the
sail is not square (the rest of the sail shows around the jacket) and pulled in a little from the edges. The app warps
the square jacket onto these corners (apps/web/lib/player/ship.ts squareToQuad). Prints the SHIP_LAYOUTS entries and,
with a path, writes a check picture of every ship with its patch and deck drawn.

  python3 -I scripts/planet-home/mercury-sails.py /tmp/check.jpg
"""
import json
import math
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

# the final ships (design/mercury-ship3-art-queue.json; Earth, Mars and Neptune from the ship lab)
SOURCES = {
    "earth": "design/cast/ship-lab/pro-galleon.jpg",
    "mars": "design/cast/ship-lab/pro-junk.jpg",
    "neptune": "design/cast/ship-lab/pro-crystal.jpg",
    "mercury": "design/cast/mercury-ship3/ship-mercury.jpg",
    "venus": "design/cast/mercury-ship3/ship-venus.jpg",
    "jupiter": "design/cast/mercury-ship3/ship-jupiter.jpg",
    "saturn": "design/cast/mercury-ship3/ship-saturn.jpg",
    "uranus": "design/cast/mercury-ship3/ship-uranus.jpg",
    "pluto": "design/cast/mercury-ship3/ship-pluto.jpg",
}
# where each ship's DJ stands (chosen by eye on the check picture: the lit deck stage under the mast): the booth's
# front-edge middle (x, y), the booth's width and the DJ's height, as picture fractions — the jacket's patch is pulled up
# so it ends just above the DJ's head (it never covers the jacket)
DECKS: dict = {
    "earth": (0.53, 0.665, 0.18, 0.17),
    "mars": (0.5, 0.66, 0.2, 0.2),
    "neptune": (0.47, 0.69, 0.2, 0.2),
    "venus": (0.5, 0.68, 0.2, 0.2),
    "uranus": (0.5, 0.66, 0.2, 0.2),
    "pluto": (0.5, 0.71, 0.2, 0.2),
    "mercury": (0.5, 0.68, 0.2, 0.2),
    "jupiter": (0.5, 0.68, 0.2, 0.2),
    "saturn": (0.5, 0.68, 0.2, 0.2),
}
# the booth picture's height / width, and how much of it hides the DJ (as apps/web/components/player/ShipArt.tsx)
BOOTH_ASPECT = 190 / 489
BOOTH_HIDES = 0.55
# how far the patch stays inside the sail's edges (a fraction of the patch)
MARGIN = 0.07
# a sail the colour test misses (measured by eye on the check picture): planet → the sail's four corners (fractions)
QUADS: dict = {"jupiter": [(0.25, 0.212), (0.716, 0.285), (0.708, 0.585), (0.262, 0.535)]}


def cloth_mask(rgb: np.ndarray) -> np.ndarray:
    a = rgb.astype(float) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    cloth = (mx > 0.6) & (sat < 0.4) & (r >= g - 0.03) & (g >= b - 0.03) & ~((g > r + 0.05) & (g > b + 0.05))
    cloth[int(cloth.shape[0] * 0.75):, :] = False
    lab, n = ndimage.label(cloth)
    if not n:
        return np.zeros_like(cloth)
    k = int(np.argmax(ndimage.sum(cloth, lab, range(1, n + 1)))) + 1
    blob = ndimage.binary_fill_holes(lab == k)
    return ndimage.binary_opening(blob, iterations=3)


def order(pts: np.ndarray) -> np.ndarray:
    """top-left, top-right, bottom-right, bottom-left"""
    s = pts.sum(axis=1)
    d = pts[:, 0] - pts[:, 1]
    return np.array([pts[np.argmin(s)], pts[np.argmax(d)], pts[np.argmax(s)], pts[np.argmin(d)]], dtype=float)


def four_corners(blob: np.ndarray) -> np.ndarray:
    cs, _ = cv2.findContours(blob.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)
    hull = cv2.convexHull(c)
    peri = cv2.arcLength(hull, True)
    for eps in np.linspace(0.01, 0.12, 40):
        ap = cv2.approxPolyDP(hull, eps * peri, True)
        if len(ap) == 4:
            return order(ap.reshape(-1, 2).astype(float))
    return order(cv2.boxPoints(cv2.minAreaRect(c)))


def at(q: np.ndarray, u: float, v: float) -> np.ndarray:
    tl, tr, br, bl = q
    return (1 - v) * ((1 - u) * tl + u * tr) + v * ((1 - u) * bl + u * br)


def squarify(q: np.ndarray) -> np.ndarray:
    tl, tr, br, bl = q
    w = (np.linalg.norm(tr - tl) + np.linalg.norm(br - bl)) / 2
    h = (np.linalg.norm(bl - tl) + np.linalg.norm(br - tr)) / 2
    u0, u1, v0, v1 = 0.0, 1.0, 0.0, 1.0
    if w > h:
        k = (1 - h / w) / 2
        u0, u1 = k, 1 - k
    elif h > w:
        k = (1 - w / h) / 2
        v0, v1 = k, 1 - k
    m = MARGIN
    u0, u1 = u0 + (u1 - u0) * m, u1 - (u1 - u0) * m
    v0, v1 = v0 + (v1 - v0) * m, v1 - (v1 - v0) * m
    return (u0, u1, v0, v1)


def dj_top(deck) -> float:
    x, y, w, h = deck
    bh = w * BOOTH_ASPECT * 0.75
    return y - bh + bh * BOOTH_HIDES - h


def fit_above(q: np.ndarray, uv, limit_px: float) -> np.ndarray:
    """shrink the square patch (about its top middle, in the sail's plane) until its bottom is above `limit_px`"""
    u0, u1, v0, v1 = uv
    cu = (u0 + u1) / 2

    def patch(k: float) -> np.ndarray:
        a, b = cu - (cu - u0) * k, cu + (u1 - cu) * k
        d = v0 + (v1 - v0) * k
        return np.array([at(q, a, v0), at(q, b, v0), at(q, b, d), at(q, a, d)])

    lo, hi = 0.2, 1.0
    if max(patch(1.0)[2][1], patch(1.0)[3][1]) <= limit_px:
        return patch(1.0)
    for _ in range(30):
        k = (lo + hi) / 2
        pts = patch(k)
        if max(pts[2][1], pts[3][1]) <= limit_px:
            lo = k
        else:
            hi = k
    return patch(lo)


def measure(planet: str, path: str):
    im = Image.open(path).convert("RGB")
    rgb = np.asarray(im)
    H, W = rgb.shape[:2]
    blob = cloth_mask(rgb)
    if not blob.any():
        return None, im
    sail = np.array([(x * W, y * H) for x, y in QUADS[planet]]) if planet in QUADS else four_corners(blob)
    dk = DECKS[planet]
    patch = fit_above(sail, squarify(sail), (dj_top(dk) - 0.008) * H)
    deck = {"x": dk[0], "y": dk[1], "w": dk[2], "h": dk[3]}
    lay = {"sail": [[round(x / W, 4), round(y / H, 4)] for x, y in patch], "deck": deck}
    d = ImageDraw.Draw(im)
    d.line([tuple(p) for p in sail] + [tuple(sail[0])], fill=(255, 210, 0), width=4)
    d.line([tuple(p) for p in patch] + [tuple(patch[0])], fill=(255, 0, 0), width=6)
    d.ellipse([deck["x"] * W - 12, deck["y"] * H - 12, deck["x"] * W + 12, deck["y"] * H + 12], fill=(255, 0, 255))
    return lay, im


def main() -> None:
    out = {}
    pics = []
    import os
    for planet, f in SOURCES.items():
        if not os.path.exists(f):
            print('missing:', f)
            continue
        lay, im = measure(planet, f)
        if not lay:
            print("no sail found:", f)
            continue
        out[planet] = lay
        pics.append(im.resize((300, 400)))
    for k, v in out.items():
        q = ", ".join(f"[{x}, {y}]" for x, y in v["sail"])
        dk = v["deck"]
        print(f'  {k}: {{ sail: [{q}], deck: {{ x: {dk["x"]}, y: {dk["y"]}, w: {dk["w"]}, h: {dk["h"]} }} }},')
    if "--json" in sys.argv:
        print(json.dumps(out))
    pic = [a for a in sys.argv[1:] if not a.startswith('--')]
    if pic and pics:
        cols = 5
        sheet = Image.new("RGB", (cols * 304, math.ceil(len(pics) / cols) * 404), (30, 30, 30))
        for i, p in enumerate(pics):
            sheet.paste(p, ((i % cols) * 304, (i // cols) * 404))
        sheet.save(pic[0])


if __name__ == "__main__":
    main()
