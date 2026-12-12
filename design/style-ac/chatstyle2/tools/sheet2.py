import sys
from PIL import Image, ImageDraw, ImageFont
root, out = sys.argv[1], sys.argv[2]
pub = f'{root}/apps/web/public/lab/chatstyle2'
names = {'p1':'みお 光の神官','p2':'そうた 旅人','p3':'あや 星の航海士','p4':'けんと 戦いの魔法使い','p5':'まゆみ 錬金術師','p6':'ひろし 大魔導士','p7':'ふみえ 月の修道士','p8':'るい 吟遊詩人'}
fp = '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
F = ImageFont.truetype(fp, 26); T = ImageFont.truetype(fp, 34)
cw, ch = 210, 300
W = 40 + 6 * cw + 60; H = 110 + 8 * (ch + 50)
s = Image.new('RGB', (W, H), (16, 16, 26)); d = ImageDraw.Draw(s)
d.text((40, 20), '決めポーズ v2　左＝神々しい／右＝バトル漫画（L1・L2・L3）', font=T, fill=(245, 214, 140))
for r, p in enumerate(names):
    y = 90 + r * (ch + 50)
    d.text((40, y), names[p], font=F, fill=(230, 230, 240))
    for c, (look, lv) in enumerate([(l, v) for l in ('divine', 'manga') for v in (1, 2, 3)]):
        x = 40 + c * cw + (60 if look == 'manga' else 0)
        bg = (40, 34, 70) if look == 'divine' else (238, 232, 218)
        d.rectangle([x, y + 36, x + cw - 10, y + 36 + ch - 10], fill=bg)
        im = Image.open(f'{pub}/{look}/{p}-l{lv}.webp').convert('RGBA'); im.thumbnail((cw - 14, ch - 14))
        s.paste(im, (x + (cw - 10 - im.width) // 2, y + 36 + (ch - 10 - im.height) // 2), im)
s.save(out, quality=82)
