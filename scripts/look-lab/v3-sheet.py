#!/usr/bin/env python3
"""Contact sheet of the own-look gacha v3 samples (client 2026-12-08), readable on a phone.

  PYTHONPATH=<opencv 4> python3 scripts/look-lab/v3-sheet.py <out.png> [<gpt split dir>]

Per set (person × colour/planet × animal): the v2 look of the same person (design/cast/look-v2-round2/r2-*), the v3 row at
4.5 heads, and where painted the 6–7-head row and the iterated row. Then the other animals, and the GPT 8-up pilot beside
the Flash row of the same person. Under every picture its measured head ratio (scripts/look-lab/head-ratio.py; `?` = no
face found). Each picture is keyed off its flat background (display only) onto light grey.
"""
import glob
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
hr = __import__("head-ratio")

OUT = sys.argv[1]
SPLIT = sys.argv[2] if len(sys.argv) > 2 else None
V2 = "design/cast/look-v2-round2"
V3 = "design/cast/look-v3"
TW, TH = 176, 250
LABEL = 150
FONTS = ["/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf", "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"]


def font(n):
    for f in FONTS:
        try:
            return ImageFont.truetype(f, n)
        except Exception:
            pass
    return ImageFont.load_default()


F_LABEL, F_SMALL, F_HEAD = font(17), font(15), font(26)


def tile(path):
    m, rgb = hr.mask_of(path)
    r = hr.measure(m, rgb)
    im = rgb.convert("RGBA")
    a = Image.fromarray((m * 255).astype(np.uint8))
    im.putalpha(a)
    bbox = a.getbbox()
    if bbox:
        im = im.crop(bbox)
    im.thumbnail((TW - 8, TH - 30))
    t = Image.new("RGB", (TW, TH), (232, 232, 238))
    t.paste(im, ((TW - im.size[0]) // 2, TH - 26 - im.size[1]), im)
    d = ImageDraw.Draw(t)
    txt = f"{r[0]:.1f}頭身" if r else "?"
    d.text((TW // 2, TH - 4), txt, fill=(40, 40, 60), font=F_SMALL, anchor="md")
    return t, (r[0] if r else None)


rows = []  # (title, label, [paths])


def add(label, paths, title=None):
    if paths:
        rows.append((title, label, paths))


SETS = [("b", "blue", "neptune", "cat", "16歳・男 青/海王星 ねこ"), ("c", "blue", "neptune", "fox", "18歳・女 青/海王星 きつね"), ("c", "white", "earth", "rabbit", "18歳・女 白/地球 うさぎ"), ("e", "white", "earth", "bear", "20歳・中性 白/地球 くま")]
V2OF = {("b", "blue", "neptune"): "r2-b-blue-neptune", ("c", "blue", "neptune"): "r2-c-blue-neptune", ("c", "white", "earth"): "r2-c-white-earth", ("e", "white", "earth"): "r2-e-green-pluto"}
for p, c, pl, an, ja in SETS:
    v2 = V2OF[(p, c, pl)]
    add("v2（今）" + ("\n※緑/冥王星" if v2.endswith("pluto") else ""), sorted(glob.glob(f"{V2}/{v2}-0*.jpg")), title=ja)
    add("v3 4.5頭身", sorted(glob.glob(f"{V3}/v3-{p}-{c}-{pl}-{an}-0*.jpg")))
    add("v3 6〜7頭身", sorted(glob.glob(f"{V3}/v3t-{p}-{c}-{pl}-{an}-0*.jpg")))
    add("v3 4.5頭身\n改善1回", sorted(glob.glob(f"{V3}/v3b-{p}-{c}-{pl}-{an}-0*.jpg")))
add("いぬ×2 パンダ×2\nりす×2 おおかみ×2", sorted(glob.glob(f"{V3}/an-*.jpg")), title="ほかの動物（各2体：耳／カチューシャ）")
if SPLIT:
    add("GPT 8体1枚\n(分割)", sorted(glob.glob(f"{SPLIT}/sh-b-*.png")), title="試し：GPT-2.5 の8体1枚 vs Flash（同じ人）")
    add("Flash 1体ずつ", sorted(glob.glob(f"{V3}/v3-b-blue-neptune-cat-0*.jpg")))
    add("GPT 8体1枚\n(分割)", sorted(glob.glob(f"{SPLIT}/sh-c-*.png")))
    add("Flash 1体ずつ", sorted(glob.glob(f"{V3}/v3-c-white-earth-rabbit-0*.jpg")))

W = LABEL + 8 * TW
H = 70 + sum(TH + (44 if t else 0) for t, _, _ in rows)
sheet = Image.new("RGB", (W, H), "white")
d = ImageDraw.Draw(sheet)
d.text((12, 18), "自分の姿ガチャ v3 — 動物・見た目だけ・手ぶら・くっきり色・4.5頭身（数字＝測った頭身）", fill=(20, 20, 30), font=F_HEAD)
y = 70
stats = []
for title, label, paths in rows:
    if title:
        d.rectangle([0, y, W, y + 40], fill=(40, 40, 70))
        d.text((12, y + 8), title, fill="white", font=F_LABEL)
        y += 44
    d.multiline_text((10, y + TH // 2 - 20), label, fill=(30, 30, 40), font=F_LABEL, spacing=4)
    ratios = []
    for k, pth in enumerate(paths[:8]):
        t, r = tile(pth)
        sheet.paste(t, (LABEL + k * TW, y))
        if r:
            ratios.append(r)
    stats.append((label.replace("\n", " "), [round(x, 2) for x in ratios]))
    y += TH
sheet.save(OUT)
for label, rs in stats:
    med = sorted(rs)[len(rs) // 2] if rs else None
    print(f"{label}\tmedian {med}\t{rs}")
