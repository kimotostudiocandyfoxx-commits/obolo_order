import sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont
root, out = sys.argv[1], sys.argv[2]
W, H = 390, 844
S = 2  # draw at 2x
FONT = None
for f in ["/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf", "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc", "/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc"]:
    try:
        ImageFont.truetype(f, 20); FONT = f; break
    except Exception:
        pass
def font(sz):
    return ImageFont.truetype(FONT, sz * S) if FONT else ImageFont.load_default()

def cover(img):
    w, h = W * S, H * S
    r = max(w / img.width, h / img.height)
    im = img.resize((int(img.width * r), int(img.height * r)), Image.LANCZOS)
    x = (im.width - w) // 2; y = (im.height - h) // 2
    return im.crop((x, y, x + w, y + h)), r, x, y

jackets = [Image.open(f"{root}/apps/web/public/planets/sample/art-{i}.webp").convert("RGB") for i in range(1, 6)]
titles = [("さくら夜航路", "23,451"), ("Moon Fox", "18,732"), ("狐火ダンス", "31,088"), ("月の港", "15,909"), ("FOXX ANTHEM", "42,993")]

def record(jk, d, glow):
    big = Image.new("RGBA", (d * 2, d * 2), (0, 0, 0, 0))
    g = Image.new("RGBA", (d * 2, d * 2), (0, 0, 0, 0))
    ImageDraw.Draw(g).ellipse([d * 0.35, d * 0.35, d * 1.65, d * 1.65], fill=glow + (170,))
    g = g.filter(ImageFilter.GaussianBlur(d * 0.18))
    big.alpha_composite(g)
    j = jk.resize((d, d), Image.LANCZOS).convert("RGBA")
    m = Image.new("L", (d, d), 0); ImageDraw.Draw(m).ellipse([0, 0, d - 1, d - 1], fill=255)
    j.putalpha(m)
    big.alpha_composite(j, (d // 2, d // 2))
    return big

def page(bg_path, label, glow, boat=None, boat_at=(0.62, 0.53), boat_w=0.30):
    bg = Image.open(bg_path).convert("RGB")
    im, r, ox, oy = cover(bg)
    im = im.convert("RGBA")
    if boat:
        b = Image.open(boat).convert("RGBA")
        bw = int(W * S * boat_w); b = b.resize((bw, int(b.height * bw / b.width)), Image.LANCZOS)
        im.alpha_composite(b, (int(W * S * boat_at[0] - bw / 2), int(H * S * boat_at[1] - b.height / 2)))
    d = ImageDraw.Draw(im)
    # top: name chip
    d.rounded_rectangle([16 * S, 14 * S, 250 * S, 54 * S], radius=20 * S, fill=(8, 12, 30, 170), outline=(255, 255, 255, 60), width=S)
    d.text((32 * S, 20 * S), "FOXX ISLAND", font=font(20), fill=(255, 255, 255))
    d.text((18 * S, 60 * S), "@foxx", font=font(12), fill=(230, 230, 255))
    # records on the pier: an arc, the middle one biggest
    cy = 0.74 * H * S
    n = len(jackets)
    for k in range(n):
        t = (k - (n - 1) / 2) / ((n - 1) / 2)
        x = W * S / 2 + t * W * S * 0.42
        y = cy + (t * t) * 26 * S
        dd = int((86 - 18 * abs(t)) * S)
        rec = record(jackets[k], dd, glow)
        im.alpha_composite(rec, (int(x - dd), int(y - dd)))
        tt, plays = titles[k]
        tw = d.textlength(tt, font=font(11))
        d.text((x - tw / 2, y + dd / 2 + 4 * S), tt, font=font(11), fill=(255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0))
        pw = d.textlength("▶ " + plays, font=font(10))
        d.text((x - pw / 2, y + dd / 2 + 19 * S), "▶ " + plays, font=font(10), fill=(220, 230, 255), stroke_width=2, stroke_fill=(0, 0, 0))
    d.text((W * S / 2 - d.textlength("← 左右にスワイプして曲をチェック →", font=font(11)) / 2, 0.905 * H * S), "← 左右にスワイプして曲をチェック →", font=font(11), fill=(230, 230, 255), stroke_width=2, stroke_fill=(0, 0, 0))
    lab = Image.new("RGBA", (W * S, 36 * S), (0, 0, 0, 0))
    out_im = Image.new("RGB", (W * S, H * S + 36 * S), (14, 14, 22))
    out_im.paste(im.convert("RGB"), (0, 36 * S))
    ImageDraw.Draw(out_im).text((8 * S, 6 * S), label, font=font(15), fill=(255, 255, 255))
    return out_im

D = f"{root}/design/cast/island-test"
pages = [
    page(f"{D}/klein-11-fox.jpg", "(a) 島の土台＋klein でキャラ 約0.3円", (255, 150, 200)),
    page(f"{D}/klein-09-rabbit.jpg", "(a) 島の土台＋klein 約0.3円", (170, 110, 255)),
    page(f"{D}/isl-11.jpg", "(b) 島の土台＋ミニボートを横づけ 0円", (255, 150, 200), boat=f"{root}/design/cast/miniboat/testf-fox11.png", boat_at=(0.70, 0.56), boat_w=0.30),
    page(f"{D}/isl-09.jpg", "(b) 島の土台＋ミニボート 0円", (170, 110, 255), boat=f"{root}/design/cast/miniboat/testf-rabbit09.png", boat_at=(0.30, 0.60), boat_w=0.30),
    page(f"{D}/flash-11-fox.jpg", "(c) Flash で一人ずつ 約2.9円（予算オーバー）", (255, 150, 200)),
    page(f"{D}/flash-09-rabbit.jpg", "(c) Flash 約2.9円", (170, 110, 255)),
]
pw, ph = pages[0].size
sheet = Image.new("RGB", (pw * 3 + 20, ph * 2 + 10), (6, 6, 12))
for i, p in enumerate(pages):
    sheet.paste(p, ((i % 3) * (pw + 10), (i // 3) * (ph + 10)))
sheet = sheet.resize((sheet.width // 2, sheet.height // 2), Image.LANCZOS)
sheet.save(out)
# the raw comparison of the character on the stage: crops
crops = []
for f in ["klein-11-fox", "flash-11-fox", "klein-11-rabbit", "flash-11-rabbit", "klein-09-fox", "flash-09-fox", "klein-09-rabbit", "flash-09-rabbit"]:
    a = Image.open(f"{D}/{f}.jpg").convert("RGB")
    c = a.crop((int(a.width * 0.2), int(a.height * 0.3), int(a.width * 0.8), int(a.height * 0.62))).resize((360, int(360 * 0.32 * a.height / (0.6 * a.width))))
    ImageDraw.Draw(c).text((6, 4), f, font=font(7) if FONT else None, fill=(255, 255, 0))
    crops.append(c)
cw, ch = crops[0].size
cs = Image.new("RGB", (cw * 4 + 30, ch * 2 + 10), (6, 6, 12))
for i, c in enumerate(crops):
    cs.paste(c, ((i % 4) * (cw + 10), (i // 4) * (ch + 10)))
cs.save(out.replace(".png", "-stage.png"))
