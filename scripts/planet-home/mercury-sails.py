#!/usr/bin/env python3
"""
Client 2026-12-04 (水星): where each painted ship's sail is (design/cast/mercury-ship2/ship-*.jpg) — the biggest blob of
cream sail cloth in the upper part — and the square the app lays the song's jacket on (inside the sail, a little smaller),
and the deck under it where the DJ stands. Prints the SHIP_LAYOUTS entries of apps/web/lib/player/ship.ts and writes a
check picture of every ship with the boxes drawn (argv[1], optional).

  python3 -I scripts/planet-home/mercury-sails.py /tmp/check.jpg
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage


def measure(path: str):
    im = Image.open(path).convert("RGB")
    a = np.asarray(im).astype(float) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    cloth = (mx > 0.62) & (sat < 0.38) & (r >= g - 0.02) & (g >= b - 0.02) & ~((g > r + 0.05) & (g > b + 0.05))
    h, w = cloth.shape
    cloth[int(h * 0.75):, :] = False
    lab, n = ndimage.label(cloth)
    if not n:
        return None
    sizes = ndimage.sum(cloth, lab, range(1, n + 1))
    k = int(np.argmax(sizes)) + 1
    ys, xs = np.where(lab == k)
    # the sail's solid middle: the rows / columns where most of it is cloth
    x0, x1 = np.percentile(xs, 6), np.percentile(xs, 94)
    y0, y1 = np.percentile(ys, 6), np.percentile(ys, 94)
    side = min(x1 - x0, y1 - y0) * 0.95
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    sail = {"x": round((cx - side / 2) / w, 3), "y": round((cy - side / 2) / h, 3), "w": round(side / w, 3)}
    # the deck: under the sail's bottom, a little forward
    deck_y = min(0.9, (y1 / h) + 0.17)
    deck = {"x": round(cx / w, 3), "y": round(deck_y, 3), "w": 0.4}
    return {"sail": sail, "deck": deck}, im


def main() -> None:
    out = {}
    pics = []
    for f in sorted(glob.glob("design/cast/mercury-ship2/ship-*.jpg")):
        planet = os.path.basename(f)[5:-4]
        m = measure(f)
        if not m:
            print("no sail found:", f)
            continue
        lay, im = m
        out[planet] = lay
        d = ImageDraw.Draw(im)
        W, H = im.size
        s = lay["sail"]
        d.rectangle([s["x"] * W, s["y"] * H, (s["x"] + s["w"]) * W, s["y"] * H + s["w"] * W], outline=(255, 0, 0), width=5)
        dk = lay["deck"]
        d.ellipse([dk["x"] * W - 10, dk["y"] * H - 10, dk["x"] * W + 10, dk["y"] * H + 10], fill=(255, 0, 255))
        pics.append(im.resize((240, 320)))
    print(json.dumps(out, indent=1))
    if len(sys.argv) > 1 and pics:
        sheet = Image.new("RGB", (5 * 244, 2 * 324), (30, 30, 30))
        for i, p in enumerate(pics):
            sheet.paste(p, ((i % 5) * 244, (i // 5) * 324))
        sheet.save(sys.argv[1])


if __name__ == "__main__":
    main()
