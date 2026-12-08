#!/usr/bin/env python3
"""Contact sheet of the own-look gacha v1/v2 samples (client 2026-12-08).

  python3 scripts/look-lab/v2-sheet.py <pictures dir> <out.png>

Rows: v2 sets (person × colour/planet), the v1 sets beside the matching v2 rows, and the 似せ度 row. Each picture is
keyed off its flat chroma background locally (display only) and laid on light grey, 8 per row, readable on a phone.
"""
import json, os, re, sys
from PIL import Image, ImageDraw, ImageFont

SRC, OUT = sys.argv[1], sys.argv[2]
FONTS = [
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf",
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
]
def font(n):
    for f in FONTS:
        try:
            return ImageFont.truetype(f, n)
        except Exception:
            pass
    return ImageFont.load_default()

KEYS = {"g": (0, 255, 0), "m": (255, 0, 255), "b": (0, 0, 255), "r": (255, 0, 0), "c": (0, 255, 255)}
def keyed(path, w):
    im = Image.open(path).convert("RGB")
    im = im.resize((w, int(w * im.size[1] / im.size[0])), Image.LANCZOS)
    # the key is the most common border colour
    px = im.load(); W, H = im.size
    border = [px[x, 0] for x in range(0, W, 8)] + [px[0, y] for y in range(0, H, 8)]
    kr, kg, kb = max(set(border), key=border.count)
    rgba = im.convert("RGBA"); p = rgba.load()
    for y in range(H):
        for x in range(W):
            r, g, b, _ = p[x, y]
            if abs(r - kr) + abs(g - kg) + abs(b - kb) < 120:
                p[x, y] = (0, 0, 0, 0)
    bg = Image.new("RGBA", (W, H), (226, 226, 232, 255)); bg.alpha_composite(rgba)
    h = int(w * H / W)
    return bg.convert("RGB").resize((w, h), Image.LANCZOS)

files = sorted(f for f in os.listdir(SRC) if f.endswith(".jpg"))
groups = {}
for f in files:
    m = re.match(r"(v[12]-[a-z]-c\d(?:-soft|-close|-fix)?)-(\d\d)\.jpg", f)
    if m:
        groups.setdefault(m.group(1), []).append(f)

PEOPLE = {"b": "16歳・男の子（メガネ）", "c": "18歳・女の子（ピンクのボブ）", "e": "20歳・中性的（2色のウルフ）"}
COMBO = {"c1": "赤／土星", "c2": "青／海王星", "c3": "白／地球", "c4": "黄色／木星"}
ORDER = ["v2-b-c1", "v1-b-c1", "v2-b-c2", "v2-b-c2-fix", "v2-c-c3-soft", "v2-c-c3", "v2-c-c3-close", "v1-c-c3", "v2-c-c4", "v2-e-c1", "v2-e-c4", "v1-e-c4"]
CW, LABEL = 220, 46
NAMES = {1: "アイドル", 2: "秘密結社", 3: "魔法使い", 4: "けもみみ", 5: "テック魔導士", 6: "星図の学者", 7: "星雲の騎士", 8: "レトロ飛行士（遊び）"}
rows = [k for k in ORDER if k in groups]
cell_h = int(CW * 1664 / 1248)
sheet = Image.new("RGB", (CW * 8, len(rows) * (cell_h + LABEL) + 60), (18, 18, 28))
d = ImageDraw.Draw(sheet)
d.text((10, 12), "自分の姿ガチャ　v1（いま）と v2（新しい案）　架空の人物（合成）", fill=(255, 220, 150), font=font(28))
y = 60
for k in rows:
    gen, person, combo = k.split("-")[0], k.split("-")[1], k.split("-")[2]
    tag = {"soft": "　似せ度：ふんわり", "close": "　似せ度：そっくり", "fix": "　色の設計を直した版"}.get(k.split("-")[3] if len(k.split("-")) > 3 else "", "　似せ度：ちょうど" if gen == "v2" else "")
    label = f"{'v2 新しい案' if gen == 'v2' else 'v1 いま'}　{PEOPLE[person]}　{COMBO[combo]}{tag}"
    d.text((10, y + 8), label, fill=(255, 255, 255) if gen == "v2" else (190, 190, 200), font=font(26))
    y += LABEL
    for f in sorted(groups[k])[:8]:
        try:
            n = int(f.rsplit("-", 1)[1].split(".")[0])
            i = n - 1
            sheet.paste(keyed(os.path.join(SRC, f), CW), (i * CW, y))
            d.text((i * CW + 6, y + 4), NAMES.get(n, "") if gen == "v2" else "", fill=(90, 90, 110), font=font(18))
        except Exception as e:
            print("skip", f, e)
    y += cell_h
sheet.save(OUT, optimize=True)
print(OUT, sheet.size)
