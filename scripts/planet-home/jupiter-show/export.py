"""Jupiter ショータイム: design/cast/jupiter-show/* → apps/web/public/planets/jupiter/show/*.webp (resized, webp).
The frame's grey (outside and inside the gold) is keyed out here by flood fill from the edges and from the centre
(its Runware cut failed; this is free). Run from the repo root: python3 scripts/planet-home/jupiter-show/export.py"""
from collections import deque
from pathlib import Path

from PIL import Image

SRC = Path("design/cast/jupiter-show")
OUT = Path("apps/web/public/planets/jupiter/show")
OUT.mkdir(parents=True, exist_ok=True)

# name → (source, max width, keep alpha)
ITEMS = {
    "a-far": ("a-far.jpg", 1536, False),
    "a-mid": ("a-mid.png", 1536, True),
    "a-front": ("a-front.png", 1536, True),
    "b-trunk": ("b-trunk.jpg", 864, False),
    "plane-side": ("plane-side.png", 640, True),
    "plane-rear": ("plane-rear.png", 640, True),
    "bfly-pink": ("bfly-pink.png", 384, True),
    "bfly-sky": ("bfly-sky.png", 384, True),
    "bfly-gold": ("bfly-gold.png", 384, True),
    # 森の旅's forest floor and パーティー's stage (client 2026-12-07 after R55)
    "floor-back": ("floor-back.jpg", 1536, False),
    "party": ("party.jpg", 864, False),
    "throne": ("throne.png", 768, True),
}


def key_grey(im: Image.Image, tol: int = 26) -> Image.Image:
    """flood the flat light grey (#C8C8C8) from every edge pixel and the centre, making it transparent (soft edge)"""
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    q: deque = deque()

    def grey(p):
        r, g, b, _ = p
        return abs(r - 200) < tol and abs(g - 200) < tol and abs(b - 200) < tol and max(r, g, b) - min(r, g, b) < 14

    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))
    q.append((w // 2, h // 2))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i] or not grey(px[x, y]):
            continue
        seen[i] = 1
        px[x, y] = (0, 0, 0, 0)
        if x > 0:
            q.append((x - 1, y))
        if x < w - 1:
            q.append((x + 1, y))
        if y > 0:
            q.append((x, y - 1))
        if y < h - 1:
            q.append((x, y + 1))
    return im


def save(name: str, im: Image.Image, maxw: int, alpha: bool):
    if im.width > maxw:
        im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    im = im.convert("RGBA" if alpha else "RGB")
    im.save(OUT / f"{name}.webp", "WEBP", quality=82, method=6)
    print(name, im.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


for name, (src, maxw, alpha) in ITEMS.items():
    save(name, Image.open(SRC / src), maxw, alpha)
# the roots: only their band (the cut's empty top is dropped, so the strip's height is the roots')
ff = Image.open(SRC / "floor-front.png").convert("RGBA")
save("floor-front", ff.crop((0, ff.getbbox()[1], ff.width, ff.height)), 1536, True)
save("frame", key_grey(Image.open(SRC / "frame.jpg")), 768, True)
