#!/usr/bin/env python3
"""
Client 2026-12-04 (水星): the song player's ships and DJs, cut from their green-backed paintings
(design/mercury-ship-art-queue.json → design/cast/mercury-ship, design/mercury-ship2-art-queue.json →
design/cast/mercury-ship2) into apps/web/public/planets/mercury-ship:
  - dj-<key>.webp, dj-booth.webp: cut on the green key, trimmed to the figure;
  - ship-<planet>.webp: the ship cut on the green key, kept on its 3:4 canvas (the app lays the jacket and the DJ by
    fractions of it), and ship-<planet>-tint.webp: the mask of its pearl-white paintwork (white where the app tints it
    with the person's colour; gold, lamps and the sail are left out);
  - with --night: bg-mercury.webp (the home's fantasy night sea) and continents/mercury/sea.webp (the sky view's sea)
    from design/cast/mercury-night (design/mercury-night-art-queue.json).

  python3 scripts/planet-home/mercury-ships.py
"""
import glob
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

OUT = "apps/web/public/planets/mercury-ship"
os.makedirs(OUT, exist_ok=True)


def key_alpha(rgb: np.ndarray) -> np.ndarray:
    """alpha from a flat green background: green that clearly beats red and blue goes; the edge is softened and the
    green spill on it is pulled back"""
    r, g, b = rgb[..., 0].astype(float), rgb[..., 1].astype(float), rgb[..., 2].astype(float)
    over = g - np.maximum(r, b)
    a = np.clip(1.0 - (over - 30.0) / 70.0, 0.0, 1.0)
    return a


def despill(rgb: np.ndarray, a: np.ndarray) -> np.ndarray:
    out = rgb.astype(float).copy()
    lim = np.maximum(out[..., 0], out[..., 2])
    edge = a < 0.98
    out[..., 1] = np.where(edge, np.minimum(out[..., 1], lim + 8), out[..., 1])
    return out.clip(0, 255).astype(np.uint8)


def cut(path: str, trim: bool) -> Image.Image:
    im = Image.open(path).convert("RGB")
    rgb = np.asarray(im)
    a = key_alpha(rgb)
    # small islands of leftover key colour and specks: an opening of the mask
    m = Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    a = np.minimum(a, np.asarray(m) / 255.0 + 0.0)
    rgba = np.dstack([despill(rgb, a), (a * 255).astype(np.uint8)])
    out = Image.fromarray(rgba, "RGBA")
    if trim:
        box = out.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
        if box:
            pad = 6
            out = out.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(out.width, box[2] + pad), min(out.height, box[3] + pad)))
    return out


def sail_blob(rgb: np.ndarray) -> np.ndarray:
    """the sail cloth: the biggest blob of cream cloth in the upper three quarters (as mercury-sails.py measures it)"""
    from scipy import ndimage

    a = rgb.astype(float) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    cloth = (mx > 0.62) & (sat < 0.38) & (r >= g - 0.02) & (g >= b - 0.02) & ~((g > r + 0.05) & (g > b + 0.05))
    cloth[int(cloth.shape[0] * 0.75):, :] = False
    lab, n = ndimage.label(cloth)
    if not n:
        return np.zeros_like(cloth)
    k = int(np.argmax(ndimage.sum(cloth, lab, range(1, n + 1)))) + 1
    blob = ndimage.binary_fill_holes(lab == k)
    return ndimage.binary_dilation(blob, iterations=6)


def tint_mask(ship: Image.Image) -> Image.Image:
    """the pearl paintwork: light, low-saturation pixels of the ship (not the gold, not the warm lamps, not the sail —
    the jacket covers it), blurred a little"""
    arr = np.asarray(ship).astype(float) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    mx, mn = rgb.max(axis=2), rgb.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    pearl = (mx > 0.5) & (sat < 0.3) & (a > 0.5) & ~sail_blob(np.asarray(ship)[..., :3])
    m = Image.fromarray((pearl * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    return m


def lights_mask(ship: Image.Image) -> Image.Image:
    """client 2026-12-04: the ship's lights — its glowing speaker portholes and lanterns (bright, warm, fairly saturated
    pixels; not the sail, which the jacket covers) — the person's colour is laid on these only; the hull stays natural"""
    arr = np.asarray(ship).astype(float) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(axis=2), rgb.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    lit = (mx > 0.72) & (sat > 0.3) & (r >= g) & (g >= b - 0.02) & (a > 0.5) & ~sail_blob(np.asarray(ship)[..., :3])
    return Image.fromarray((lit * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.6))


def main() -> None:
    for f in sorted(glob.glob("design/cast/mercury-ship/dj-*.jpg")):
        name = os.path.basename(f)[:-4]
        cut(f, trim=True).save(f"{OUT}/{name}.webp", "WEBP", quality=88, method=6)
        print("dj", name)
    # the final ships (best model, natural wood and gold): mercury-sails.py SOURCES
    import importlib.util

    spec = importlib.util.spec_from_file_location("sails", os.path.join(os.path.dirname(__file__), "mercury-sails.py"))
    sails = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sails)
    for planet, f in sails.SOURCES.items():
        if not os.path.exists(f):
            print("missing", f)
            continue
        name = f"ship-{planet}"
        ship = cut(f, trim=False)
        ship.save(f"{OUT}/{name}.webp", "WEBP", quality=88, method=6)
        # a CSS mask reads the alpha: white, its alpha the mask
        m = lights_mask(ship).convert("L")
        rgba = Image.new("RGBA", m.size, (255, 255, 255, 0))
        rgba.putalpha(m)
        rgba.save(f"{OUT}/{name}-lights.webp", "WEBP", quality=80)
        old = f"{OUT}/{name}-tint.webp"
        if os.path.exists(old):
            os.remove(old)
        print("ship", name)
    # the home's fantasy night sea and the sky view's sea of glowing islands (client 2026-12-04; --night)
    night = "design/cast/mercury-night"
    if "--night" in sys.argv:
        for src, dst in [("bg-mercury-fantasy.jpg", "apps/web/public/planets/bg-mercury.webp"), ("sky-mercury-sea.jpg", "apps/web/public/planets/continents/mercury/sea.webp")]:
            if os.path.exists(f"{night}/{src}"):
                Image.open(f"{night}/{src}").convert("RGB").resize((720, 1280), Image.LANCZOS).save(dst, "WEBP", quality=84, method=6)
                print("night", dst)

if __name__ == "__main__":
    main()
