#!/usr/bin/env python3
"""Contact sheet of the own-look gacha v1plus curation pilot (client 2026-12-09), readable on a phone.

  PYTHONPATH=<opencv 4> python3 scripts/look-lab/v1plus-sheet.py <out.png> [v1-rows.png]

Per planet: the v1 original row (cropped from the 2026-12-08 comparison, when given), then the KEPT designs of each lean
(cool on the boy and the neutral person, cute on the girl and the neutral person; the newest painting of a design wins:
r2- over the first), then the REJECTED ones, each pair under its reason. The verdicts are in
design/cast/look-v1plus/review.json {"<design id>": {"keep": bool, "why": "…"}}; under each picture its head ratio.
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
hr = __import__("head-ratio")

D = "design/cast/look-v1plus"
TW, TH = 168, 250
LABEL = 132
FONTS = ["/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf", "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf", "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"]


def font(n):
    for f in FONTS:
        try:
            return ImageFont.truetype(f, n)
        except Exception:
            pass
    return ImageFont.load_default()


F_LABEL, F_SMALL, F_HEAD, F_TITLE = font(16), font(13), font(24), font(30)
review = json.load(open(f"{D}/review.json"))
ja = {}
for qf in ("design/look-v1plus-queue.json", "design/look-v1plus-more-queue.json"):
    for it in json.load(open(qf))["items"] if os.path.exists(qf) else []:
        did = it["id"].split("--")[0].removeprefix("r2-")
        ja[did] = it["ja"].split(" ", 2)[-1]


def latest(did, person):
    found = sorted(glob.glob(f"{D}/r2-{did}--{person}-*.jpg")) or sorted(glob.glob(f"{D}/{did}--{person}-*.jpg"))
    return found[0] if found else None


def tile(path, caption):
    t = Image.new("RGB", (TW, TH), (232, 232, 238))
    d = ImageDraw.Draw(t)
    if path:
        m, rgb = hr.mask_of(path)
        r = hr.measure(m, rgb)
        im = rgb.convert("RGBA")
        a = Image.fromarray((m * 255).astype(np.uint8))
        im.putalpha(a)
        bbox = a.getbbox()
        if bbox:
            im = im.crop(bbox)
        im.thumbnail((TW - 8, TH - 44))
        t.paste(im, ((TW - im.size[0]) // 2, TH - 40 - im.size[1]), im)
        if len(caption) <= 12:
            d.text((TW // 2, TH - 22), f"{r[0]:.1f}頭身" if r else "?", fill=(70, 70, 90), font=F_SMALL, anchor="md")
    if len(caption) > 12:  # a reason: two lines (in place of the head ratio)
        d.text((TW // 2, TH - 22), caption[:12], fill=(30, 30, 50), font=F_SMALL, anchor="md")
        d.text((TW // 2, TH - 4), caption[12:24], fill=(30, 30, 50), font=F_SMALL, anchor="md")
    else:
        d.text((TW // 2, TH - 4), caption, fill=(30, 30, 50), font=F_SMALL, anchor="md")
    return t


def band(text, w, h=40, bg=(34, 36, 64), fg=(240, 240, 250), f=None):
    b = Image.new("RGB", (w, h), bg)
    ImageDraw.Draw(b).text((12, h // 2), text, fill=fg, font=f or F_HEAD, anchor="lm")
    return b


def row(label, tiles, w):
    r = Image.new("RGB", (w, TH), (255, 255, 255))
    ImageDraw.Draw(r).multiline_text((8, TH // 2), label, fill=(30, 30, 50), font=F_LABEL, anchor="lm")
    for i, t in enumerate(tiles):
        r.paste(t, (LABEL + i * TW, 0))
    return r


OUT = sys.argv[1]
V1 = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] != "-" else None
# PLANETS=mercury,venus … : a sheet of those planets (default: the pilot's Saturn and Earth)
PJ = {"mercury": "水星", "venus": "金星", "earth": "地球", "mars": "火星", "jupiter": "木星", "saturn": "土星", "uranus": "天王星", "neptune": "海王星", "pluto": "冥王星"}
PLANETS = os.environ.get("PLANETS", "saturn,earth").split(",")
COLS = 8
W = LABEL + COLS * TW
PEOPLE = {"cool": ["b", "e"], "cute": ["c", "e"]}
PJA = {"b": "男の子", "c": "女の子", "e": "中性的"}
parts = [band(f"自分の姿のガチャ v1plus（{'・'.join(PJ[p] for p in PLANETS)}）— 上：残したもの／下：落としたもの（理由つき）", W, 56, f=F_TITLE)]
v1rows = Image.open(V1) if V1 and os.path.exists(V1) else None
for planet, pja, v1row in ((p, PJ[p], {"saturn": 0, "earth": 1}.get(p)) for p in PLANETS):
    parts.append(band(f"{pja}", W, 48, bg=(20, 20, 40)))
    if v1rows is not None and v1row is not None:
        h = v1rows.size[1] // 3
        strip = v1rows.crop((0, v1row * h, v1rows.size[0], (v1row + 1) * h))
        strip = strip.resize((W, int(h * W / v1rows.size[0])))
        parts.append(band("いまの v1（くらべる用）", W, 32, bg=(120, 120, 140), f=F_LABEL))
        parts.append(strip)
    for lean, lja in (("cool", "かっこいい寄り"), ("cute", "かわいい寄り")):
        ids = [k for k, v in review.items() if k.startswith(f"{planet}-p-{'m' if lean == 'cool' else 'f'}-") and v["keep"]][:8]
        parts.append(band(f"残した8つ — {lja}", W, 34, bg=(44, 96, 70), f=F_LABEL))
        for p in PEOPLE[lean]:
            parts.append(row(f"{PJA[p]}", [tile(latest(i, p), ja.get(i, i)) for i in ids], W))
    rej = [k for k, v in review.items() if k.startswith(f"{planet}-p-") and not v["keep"]]
    if rej:
        parts.append(band("落としたもの（上：1人目／下：2人目、下に理由）", W, 34, bg=(140, 50, 50), f=F_LABEL))
        for k in range(0, len(rej), COLS):
            chunk = rej[k : k + COLS]
            for n in (0, 1):
                tiles = []
                for i in chunk:
                    lean = review[i].get("lean") or ("cool" if "-p-m-" in i else "cute")
                    p = PEOPLE[lean][n]
                    tiles.append(tile(latest(i, p), ja.get(i, i) if n == 0 else review[i]["why"]))
                parts.append(row("" if n else "落とした", tiles, W))
sheet = Image.new("RGB", (W, sum(p.size[1] for p in parts)), (255, 255, 255))
y = 0
for p in parts:
    sheet.paste(p, (0, y))
    y += p.size[1]
sheet.save(OUT)
print(OUT, sheet.size)
