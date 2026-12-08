#!/usr/bin/env python3
"""A labelled contact grid of look pictures, readable on a phone (client 2026-12-08: v2 round 2, the model bake-off).

  python3 scripts/look-lab/v2-grid.py <spec.json> <out.png>

spec: {"title": str, "cw": 220, "cols": 8, "rows": [{"label": str, "cells": [{"path": str, "label"?: str, "note"?: str,
       "crop"?: [x, y, w, h]} | null]}]}
A cell's picture is fitted into a 3:4 box on light grey. A PNG with alpha is laid as it is; anything else is keyed off its
flat chroma background (the most common border colour; display only, not the app's cut). A missing file is left empty.
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

SPEC, OUT = sys.argv[1], sys.argv[2]
FONTS = ["/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf", "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"]


def font(n):
    for f in FONTS:
        try:
            return ImageFont.truetype(f, n)
        except Exception:
            pass
    return ImageFont.load_default()


GREY = (226, 226, 232, 255)


def picture(c):
    im = Image.open(c["path"])
    if c.get("crop"):
        x, y, w, h = c["crop"]
        im = im.crop((x, y, x + w, y + h))
    if im.mode == "RGBA" and im.getextrema()[3][0] < 250:
        return im
    im = im.convert("RGB")
    small = im.resize((max(1, im.size[0] // 4), max(1, im.size[1] // 4)))
    px = small.load()
    W, H = small.size
    border = [px[x, 0] for x in range(W)] + [px[0, y] for y in range(H)] + [px[W - 1, y] for y in range(H)]
    # quantise so a slightly noisy key still counts as one colour
    q = [(r // 16, g // 16, b // 16) for r, g, b in border]
    kq = max(set(q), key=q.count)
    kr, kg, kb = [v * 16 + 8 for v in kq]
    rgba = im.convert("RGBA")
    data = [(0, 0, 0, 0) if abs(r - kr) + abs(g - kg) + abs(b - kb) < 120 else (r, g, b, a) for r, g, b, a in rgba.getdata()]
    rgba.putdata(data)
    return rgba


spec = json.load(open(SPEC))
CW = spec.get("cw", 220)
COLS = spec.get("cols", 8)
CH = int(CW * 4 / 3)
LABEL, TOP = 46, 64
rows = spec["rows"]
sheet = Image.new("RGB", (CW * COLS, TOP + sum(LABEL + CH for _ in rows)), (18, 18, 28))
d = ImageDraw.Draw(sheet)
d.text((10, 14), spec["title"], fill=(255, 220, 150), font=font(28))
y = TOP
for r in rows:
    d.text((10, y + 8), r["label"], fill=(255, 255, 255), font=font(25))
    y += LABEL
    for i, c in enumerate(r["cells"][:COLS]):
        x0 = i * CW
        if not c:
            continue
        box = Image.new("RGBA", (CW, CH), GREY)
        if os.path.exists(c["path"]):
            try:
                im = picture(c)
                s = min(CW / im.size[0], CH / im.size[1])
                im = im.resize((max(1, int(im.size[0] * s)), max(1, int(im.size[1] * s))), Image.LANCZOS)
                box.alpha_composite(im, ((CW - im.size[0]) // 2, CH - im.size[1]))
            except Exception as e:
                print("skip", c["path"], e)
        sheet.paste(box.convert("RGB"), (x0, y))
        if c.get("label"):
            d.text((x0 + 6, y + 4), c["label"], fill=(70, 70, 95), font=font(17))
        if c.get("note"):
            d.text((x0 + 6, y + CH - 24), c["note"], fill=(150, 30, 60), font=font(16))
    y += CH
sheet.save(OUT, optimize=True)
print(OUT, sheet.size)
