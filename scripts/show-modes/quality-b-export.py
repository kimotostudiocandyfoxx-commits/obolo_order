#!/usr/bin/env python3
"""Export the quality pass's pictures (design/cast/quality-b, painted by design/quality-b-art-queue.json) into the app:

  cover-<genre>.jpg  → apps/web/public/planets/game-covers/cover-<genre>.webp  (600×800)
  book-paper.jpg     → apps/web/public/planets/pluto-book/paper.webp          (768×768)
  book-corner.png    → apps/web/public/planets/pluto-book/corner.webp         (the cut-out, trimmed, 256 px)
  logo-*.png         → apps/web/public/planets/mode-logos/logo-*.webp        (the cut-out, trimmed, ≤960 px wide)
  empty-<planet>.jpg → apps/web/public/planets/empty/empty-<planet>.webp     (600×800)

  python3 scripts/show-modes/quality-b-export.py
"""
import os
from PIL import Image

SRC = "design/cast/quality-b"
PUB = "apps/web/public/planets"


def trim(im: Image.Image) -> Image.Image:
    a = im.getchannel("A")
    box = a.point(lambda v: 255 if v > 12 else 0).getbbox()
    return im.crop(box) if box else im


def save(im: Image.Image, out: str, q: int, alpha=False):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out, "WEBP", quality=q, method=6, **({"exact": True} if alpha else {}))
    print(out, im.size, os.path.getsize(out) // 1024, "KB")


def fit(im: Image.Image, w: int, h: int) -> Image.Image:
    return im.convert("RGB").resize((w, h), Image.LANCZOS)


def grey_cut(jpg: str) -> Image.Image:
    """the cut-out made here when Runware's cut failed: the flat grey (#C8C8C8) around it removed by a flood from the edges"""
    im = Image.open(jpg).convert("RGBA")
    w, h = im.size
    px = im.load()
    grey = lambda p: abs(p[0] - 200) < 22 and abs(p[1] - 200) < 22 and abs(p[2] - 200) < 22 and max(p[:3]) - min(p[:3]) < 14
    seen = bytearray(w * h)
    stack = [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
    while stack:
        x, y = stack.pop()
        k = y * w + x
        if seen[k]:
            continue
        seen[k] = 1
        if not grey(px[x, y]):
            continue
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx]:
                stack.append((nx, ny))
    return im


# a logo whose cut failed on the workflow: cut it here from its flat grey background
for name in sorted(os.listdir(SRC)):
    stem, ext = os.path.splitext(name)
    if stem.startswith("logo-") and ext == ".jpg" and not os.path.exists(os.path.join(SRC, stem + ".png")):
        grey_cut(os.path.join(SRC, name)).save(os.path.join(SRC, stem + ".png"))
        print("cut here:", stem)

for name in sorted(os.listdir(SRC)):
    p = os.path.join(SRC, name)
    stem, ext = os.path.splitext(name)
    if stem.startswith("cover-") and ext == ".jpg":
        save(fit(Image.open(p), 600, 800), f"{PUB}/game-covers/{stem}.webp", 82)
    elif stem.startswith("empty-") and ext == ".jpg":
        save(fit(Image.open(p), 600, 800), f"{PUB}/empty/{stem}.webp", 80)
    elif stem == "book-paper" and ext == ".jpg":
        save(fit(Image.open(p), 768, 768), f"{PUB}/pluto-book/paper.webp", 78)
    elif stem == "book-corner" and ext == ".png":
        im = trim(Image.open(p).convert("RGBA"))
        im.thumbnail((256, 256), Image.LANCZOS)
        save(im, f"{PUB}/pluto-book/corner.webp", 86, alpha=True)
    elif stem.startswith("logo-") and ext == ".png":
        im = trim(Image.open(p).convert("RGBA"))
        im.thumbnail((960, 540), Image.LANCZOS)
        save(im, f"{PUB}/mode-logos/{stem}.webp", 86, alpha=True)
