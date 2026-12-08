#!/usr/bin/env python3
"""Contact sheet of the own-look gacha "hood + sunglasses" samples (client 2026-12-09), readable on a phone.

  PYTHONPATH=<opencv 4> python3 scripts/look-lab/v4-sheet.py <out.png>

Per set (person x colour/planet x animal): the v3 row of 2026-12-08 (design/cast/look-v3/v3-*) the client found ダサい,
then the hood + sunglasses row (design/cast/look-v4/hs-*) and, where painted, the iterated row (hsb-*). Under every
picture its measured head ratio (scripts/look-lab/head-ratio.py; `?` = no face found).
"""
import glob
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import ImageFont
hr = __import__("head-ratio")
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



OUT = sys.argv[1]
V3 = "design/cast/look-v3"
V4 = "design/cast/look-v4"

rows = []


def add(label, paths, title=None):
    if paths:
        rows.append((title, label, paths))


SETS = [("b", "blue", "neptune", "cat", "16歳・男 青/海王星 ねこ"), ("c", "blue", "neptune", "fox", "18歳・女 青/海王星 きつね"), ("c", "white", "earth", "rabbit", "18歳・女 白/地球 うさぎ"), ("e", "white", "earth", "bear", "20歳・中性 白/地球 くま")]
LOOKS = "パーカー / ジップ＋ジャケット / アノラック / ローブ / ケープ / フードコート / ニットフード / ポンチョ"
for p, c, pl, an, ja in SETS:
    add("前の v3", sorted(glob.glob(f"{V3}/v3-{p}-{c}-{pl}-{an}-0*.jpg")), title=ja)
    add("フード＋\nサングラス", sorted(glob.glob(f"{V4}/hs-{p}-{c}-{pl}-{an}-0*.jpg")))
    add("フード＋\nサングラス\n改善1回", sorted(glob.glob(f"{V4}/hsb-{p}-{c}-{pl}-{an}-0*.jpg")))

W = LABEL + 8 * TW
H = 110 + sum(TH + (44 if t else 0) for t, _, _ in rows)
sheet = Image.new("RGB", (W, H), "white")
d = ImageDraw.Draw(sheet)
d.text((12, 14), "自分の姿ガチャ — フード＋サングラス（落ち着いた色＋差し色1つ・4.5頭身・数字＝測った頭身）", fill=(20, 20, 30), font=F_HEAD)
d.text((LABEL, 60), LOOKS, fill=(70, 70, 90), font=F_SMALL)
y = 110
stats = []
for title, label, paths in rows:
    if title:
        d.rectangle([0, y, W, y + 40], fill=(40, 40, 70))
        d.text((12, y + 8), title, fill="white", font=F_LABEL)
        y += 44
    d.multiline_text((10, y + TH // 2 - 30), label, fill=(30, 30, 40), font=F_LABEL, spacing=4)
    ratios = []
    for k, pth in enumerate(paths[:8]):
        t, r = tile(pth)
        sheet.paste(t, (LABEL + k * TW, y))
        if r:
            ratios.append(r)
    stats.append((f"{title or ''} {label}".replace("\n", " "), [round(x, 2) for x in ratios]))
    y += TH
sheet.save(OUT)
for label, rs in stats:
    med = sorted(rs)[len(rs) // 2] if rs else None
    print(f"{label}\tmedian {med}\t{rs}")
