"""Sheets for the secret-society set with people in it: one per person (their photo → their 3 personas, eyewear add-on where
tried) and one overview (all 16 bodies with someone in them). Eyewear: the concepts2 front views, scaled to the eye distance
and turned to the head tilt (eyes measured by hand on the composite). Writes sheets/*.jpg and final/*-eyewear-*.png."""
import glob, json, math, os
from PIL import Image, ImageDraw, ImageFont
C = 'design/style-ac/persona-system/concepts4'
EW = 'design/style-ac/persona-system/concepts2/eyewear'
PEOPLE = 'design/style-ac/personas/people'
FONT = [f for f in glob.glob('/usr/share/fonts/**/*.[ot]t[fc]', recursive=True) if 'ipag' in f.lower() or 'CJK' in f][0]
fb, fs = ImageFont.truetype(FONT, 34), ImageFont.truetype(FONT, 24)
WHO = {'p1': ('p1-teen-girl', 'Aさん（10代・女性）'), 'p3': ('p3-woman-20s', 'Cさん（20代・女性）'), 'p5': ('p5-woman-40s', 'Eさん（40代・女性）'),
       'p7': ('p7-woman-70s', 'Gさん（70代・女性・メガネ）'), 'p2': ('p2-teen-boy', 'Bさん（10代・男性）'), 'p4': ('p4-man-20s', 'Dさん（20代・男性）'),
       'p6': ('p6-man-50s', 'Fさん（50代・男性）'), 'p8': ('p8-nb-20s', 'Hさん（20代）')}
NAMES = {'c01': '星屑テックシェル', 'c03': '夜桜の羽織', 'c05': '白金の結社長', 'c07': '祈りのヴェール', 'c09': '流星スカーフ', 'c11': '浮遊する紋章',
         'c13': '仮面舞踏会', 'c16': 'ゴシック・ケープ', 'c04': '呪紋ストリート', 'c08': 'ルーンの外套', 'c15': '電脳の修行僧', 'c17': '黒曜の祭服パーカー',
         'c18': '夜行テックポンチョ', 'c19': '影の巡礼者', 'c20': '深淵のスタジャン', 'c21': '月蝕の修道服'}
EYES = {  # composite: (kind, left eye, right eye) measured by hand
 'c04-m-p2': ('roundsun', (536, 99), (575, 118)), 'c18-m-p4': ('shades', (522, 115), (565, 130)),
 'c13-f-p3': ('round', (489, 143), (535, 143)), 'c20-m-p8': ('roundsun', (540, 112), (577, 125)),
}
EW_JA = {'round': '丸縁メガネ', 'roundsun': '丸サングラス', 'shades': 'スリムシェード'}


def eyewear(fig, kind, le, re_):
    front = Image.open(f'{EW}/{kind}-front.png').convert('RGBA')
    dx, dy = re_[0] - le[0], re_[1] - le[1]; dist = math.hypot(dx, dy)
    w = dist * (2.0 if kind == 'round' else 2.3)
    g = front.resize((max(1, round(w)), max(1, round(front.height * w / front.width))), Image.LANCZOS)
    g = g.rotate(-math.degrees(math.atan2(dy, dx)), resample=Image.BICUBIC, expand=True)
    cx, cy = (le[0] + re_[0]) / 2, (le[1] + re_[1]) / 2
    out = fig.convert('RGBA'); out.alpha_composite(g, (round(cx - g.width / 2), round(cy - g.height / 2))); return out


def thumb(im, w, h, bg=(22, 18, 32)):
    t = Image.new('RGB', (w, h), bg); im = im.convert('RGB'); im.thumbnail((w, h)); t.paste(im, ((w - im.width) // 2, (h - im.height) // 2)); return t


def main():
    os.makedirs(f'{C}/sheets', exist_ok=True)
    finals = {os.path.basename(f)[:-4]: f for f in glob.glob(f'{C}/final/c??-?-p?.png')}
    for k, (kind, le, re_) in EYES.items():
        eyewear(Image.open(finals[k]), kind, le, re_).save(f'{C}/final/{k}-eyewear-{kind}.png')
    TW, TH = 360, 540
    for p, (file, ja) in WHO.items():
        mine = sorted(k for k in finals if k.endswith(p))
        extra = [f'{k}-eyewear-{EYES[k][0]}' for k in mine if k in EYES]
        cols = 1 + len(mine) + len(extra)
        s = Image.new('RGB', (cols * TW + 40, TH + 140), (16, 14, 26)); d = ImageDraw.Draw(s)
        d.text((20, 16), f'{ja}　本人の見た目 → 秘密結社のペルソナ', fill=(240, 220, 170), font=fb)
        s.paste(thumb(Image.open(f'{PEOPLE}/{file}.jpg'), TW - 20, TH), (20, 70)); d.text((30, TH + 82), '本人（元の写真）', fill=(230, 220, 200), font=fs)
        for i, k in enumerate(mine + extra):
            x = 20 + (i + 1) * TW
            s.paste(thumb(Image.open(f'{C}/final/{k}.png'), TW - 20, TH), (x, 70))
            label = NAMES[k[:3]] + ('＋' + EW_JA[EYES[k[:8]][0]] if 'eyewear' in k else '')
            d.text((x + 10, TH + 82), label, fill=(230, 220, 200), font=fs)
        s.save(f'{C}/sheets/person-{p}.jpg', quality=88)
    # overview: every body with someone in it (the first composite of each body)
    order = ['c01', 'c03', 'c05', 'c07', 'c09', 'c11', 'c13', 'c16', 'c04', 'c08', 'c15', 'c17', 'c18', 'c19', 'c20', 'c21']
    TW, TH = 300, 450
    s = Image.new('RGB', (8 * TW, 70 + 2 * (TH + 50)), (16, 14, 26)); d = ImageDraw.Draw(s)
    d.text((14, 14), '秘密結社のペルソナ16体に、架空の人を入れたところ（上：女性用、下：男性用）', fill=(240, 220, 170), font=fb)
    for i, b in enumerate(order):
        k = sorted(x for x in finals if x.startswith(b))[0]
        x, y = (i % 8) * TW, 70 + (i // 8) * (TH + 50)
        s.paste(thumb(Image.open(finals[k]), TW - 8, TH), (x + 4, y))
        d.text((x + 8, y + TH + 8), f'{NAMES[b]}／{WHO[k[-2:]][1].split("（")[0]}', fill=(230, 220, 200), font=fs)
    s.save(f'{C}/sheets/overview.jpg', quality=88)
    print('sheets done')


main()
