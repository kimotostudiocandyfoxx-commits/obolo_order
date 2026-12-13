# round 3 sheet (2026-12-13): A full body / B GPT whole-body edit / F Seedream flash on the head crop / G GPT on the head crop, + expressions
from PIL import Image, ImageDraw, ImageFont
FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
f1, f2 = ImageFont.truetype(FONT, 26), ImageFont.truetype(FONT, 19)
TW, TH = 300, 450
def thumb(p):
    if p is None: return None
    im = Image.open(p).convert('RGBA'); bg = Image.new('RGBA', im.size, (52, 54, 64, 255)); bg.alpha_composite(im)
    return bg.convert('RGB').resize((TW, TH), Image.LANCZOS)
COLS = [('用意した体', ''), ('A 毎回全身', '約6〜10円'), ('B 首から上(GPT 全身)', '約11〜30円'), ('F 頭だけ・安い機械', '約3円'), ('G 頭だけ・GPT', '約6円')]
ROWS = [('p7 70代女性・白髪メガネ／水星 航海士', ['bodies/mercury_f-navigator.alpha.png', 'out/A/p7/mercury-navigator.alpha.png', 'final/p7-mercury-navigator.png', 'final3/F-p7-mercury-navigator.png', 'final3/G-p7-mercury-navigator.png']),
        ('p2 10代男性・巻き毛／木星 レンジャー', ['bodies/jupiter_m-ranger.alpha.png', 'out/A/p2/jupiter-ranger.alpha.png', 'final/p2-jupiter-ranger.png', 'final3/F-p2-jupiter-ranger.png', 'final3/G-p2-jupiter-ranger.png']),
        ('p8 20代・ティール短髪／金星 王族', ['bodies/venus_f-royal.alpha.png', None, 'final/p8-venus-royal.png', 'final3/F-p8-venus-royal.png', None])]
EXP = ('表情ちがい（p8・体はそのまま、顔だけ・1枚 約3円）', [('ふつう', 'final/p8-venus-royal.png'), ('笑顔', 'final3/E-p8-smile.png'), ('びっくり', 'final3/E-p8-surprised.png')])
PAD, HEAD, LAB = 16, 70, 40
W = PAD + len(COLS) * (TW + PAD); H = HEAD + (len(ROWS) + 1) * (LAB + TH + PAD) + PAD
S = Image.new('RGB', (W, H), (20, 21, 28)); d = ImageDraw.Draw(S)
for i, (t, c) in enumerate(COLS):
    x = PAD + i * (TW + PAD); d.text((x, 10), t, font=f2, fill=(240, 236, 225)); d.text((x, 38), c, font=f2, fill=(250, 200, 110))
y = HEAD
for title, ps in ROWS:
    d.text((PAD, y + 6), title, font=f1, fill=(240, 236, 225)); y += LAB
    for i, p in enumerate(ps):
        x = PAD + i * (TW + PAD); t = thumb(p)
        if t: S.paste(t, (x, y))
        else: d.rectangle((x, y, x + TW, y + TH), outline=(70, 70, 80)); d.text((x + 100, y + TH // 2), '今回なし', font=f2, fill=(140, 140, 150))
    y += TH + PAD
d.text((PAD, y + 6), EXP[0], font=f1, fill=(240, 236, 225)); y += LAB
for i, (lab, p) in enumerate(EXP[1]):
    x = PAD + i * (TW + PAD); S.paste(thumb(p), (x, y)); d.text((x + 8, y + 8), lab, font=f2, fill=(255, 255, 255))
S.save('sheets/compare3.jpg', quality=86)
