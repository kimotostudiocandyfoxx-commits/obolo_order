"""The likeness lab's other sheets (client 2026-12-14): face close-ups (4 levels x 3 people, SFace score), the hood markers
(ears / badge on levels 2 and 3) and the bodies (the current start-look hood, the rig body A at 3 head sizes, body C).
    python3 likeness_more.py <lab dir> <prod hood stand alpha png>
"""
import json, os, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
LAB, KH = sys.argv[1], sys.argv[2]
FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
f1, f2 = ImageFont.truetype(FONT, 22), ImageFont.truetype(FONT, 16)
BG = (24, 20, 44)
OUT = os.path.join(ROOT, 'design/style-ac/rig/sheets')
pil = lambda im: Image.fromarray(cv2.cvtColor(im, cv2.COLOR_BGR2RGB))
STY = ['① そっくり', '② 似顔絵デフォルメ', '③ しっかりデフォルメ', '④ キャラ化']
PPL = {'p1': '見本1 そばかす', 'p2': '見本2', 'p8': '見本3 メガネ'}
sf = json.load(open(f'{LAB}/sface.json'))

# 1) faces
C = 230
sh = Image.new('RGB', (20 + 4 * (C + 10) + 150, 70 + 3 * (C + 34)), BG)
d = ImageDraw.Draw(sh)
d.text((14, 12), '顔の似せ方（描いた顔のアップ）。数字は顔認識の「同じ人らしさ」（0.48以上で同じ人と判定）', font=f1, fill=(243, 234, 216))
for j, s in enumerate(STY):
    d.text((160 + j * (C + 10), 44), s, font=f2, fill=(243, 234, 216))
for r, p in enumerate(PPL):
    y = 70 + r * (C + 34)
    d.text((14, y + C // 2 - 10), PPL[p], font=f2, fill=(230, 200, 150))
    for j in range(4):
        im = cv2.imread(os.path.join(ROOT, f'design/style-ac/rig/art/likeness/{p}-s{j + 1}.jpg'))[230:760, 250:780]
        sh.paste(pil(cv2.resize(im, (C, C), interpolation=cv2.INTER_AREA)), (160 + j * (C + 10), y))
        v = sf.get(f'{p}-s{j + 1}')
        d.text((160 + j * (C + 10) + 6, y + C + 4), f'{v:.2f}' if v is not None else '—', font=f2, fill=(200, 190, 220))
sh.save(f'{OUT}/likeness-faces.jpg', quality=88)

# 2) markers
MK = [('none', 'なし'), ('fox', 'きつね耳'), ('cat', 'ねこ耳'), ('rabbit', 'うさぎ耳'), ('bear', 'くま耳'), ('moon', '月の紋章')]
W2, H2 = 200, 300
sh = Image.new('RGB', (20 + len(MK) * (W2 + 8) + 190, 60 + 2 * (H2 + 30)), BG)
d = ImageDraw.Draw(sh)
d.text((14, 12), '「デフォルメしたキャラだよ」の目印（耳はフードの一部。耳はときどきピクッと動く）', font=f1, fill=(243, 234, 216))
for r, (f, lab) in enumerate([('p1-s2', '② 似顔絵デフォルメ'), ('p2-s3', '③ しっかりデフォルメ')]):
    y = 50 + r * (H2 + 30)
    d.text((14, y + H2 // 2), lab, font=f2, fill=(230, 200, 150))
    for j, (m, name) in enumerate(MK):
        im = cv2.imread(f'{LAB}/mk/{f}-{m}.png')[0:420, 80:280]
        sh.paste(pil(cv2.resize(im, (W2, int(420 * W2 / 200)))[:H2]), (190 + j * (W2 + 8), y))
        if r == 1:
            d.text((190 + j * (W2 + 8) + 4, y + H2 + 4), name, font=f2, fill=(200, 190, 220))
sh.save(f'{OUT}/likeness-marks.jpg', quality=88)

# 3) bodies: each scaled to the same figure height
def cut(im):
    ys, xs = np.where(im[..., 3] > 20)
    return im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
HH = 520
def onbg(im, h):
    im = cut(im)
    im = cv2.resize(im, (int(im.shape[1] * h / im.shape[0]), h), interpolation=cv2.INTER_AREA)
    c = np.zeros((HH + 20, max(im.shape[1], 240), 3), np.uint8)
    c[:] = (44, 30, 36)
    x0 = (c.shape[1] - im.shape[1]) // 2
    a = im[..., 3:4] / 255.
    c[HH - h + 10:HH + 10, x0:x0 + im.shape[1]] = (im[..., :3] * a + c[HH - h + 10:HH + 10, x0:x0 + im.shape[1]] * (1 - a)).astype(np.uint8)
    return c
def shot(name):
    return cv2.imread(f'{LAB}/{name}.png')[40:590, 40:320]
cols = [
    (onbg(cv2.imread(KH, cv2.IMREAD_UNCHANGED), HH), '今の本番のフード姿'),
    (cv2.resize(shot('body-a1'), (280 * (HH + 20) // 550, HH + 20)), '体A そのまま 約5.4頭身'),
    (cv2.resize(shot('body-a48'), (280 * (HH + 20) // 550, HH + 20)), 'A 頭×1.12 約4.8頭身'),
    (cv2.resize(shot('body-a43'), (280 * (HH + 20) // 550, HH + 20)), 'A 頭×1.25 約4.3頭身'),
    (cv2.resize(shot('body-c'), (280 * (HH + 20) // 550, HH + 20)), 'C コードで 約6.7頭身'),
    (onbg(cv2.imread(os.path.join(ROOT, 'design/style-ac/rig/art/likeness/body-c-front.alpha.png'), cv2.IMREAD_UNCHANGED), HH), 'C 描き直し 約6.7頭身'),
]
Wt = 20 + sum(c.shape[1] + 12 for c, _ in cols)
sh = Image.new('RGB', (max(Wt, 1300), HH + 120), BG)
d = ImageDraw.Draw(sh)
d.text((14, 12), '体型の比較（同じ高さにそろえて表示）', font=f1, fill=(243, 234, 216))
x = 14
for c, name in cols:
    sh.paste(pil(c), (x, 50))
    d.text((x, HH + 76), name, font=f2, fill=(200, 190, 220))
    x += c.shape[1] + 12
sh.save(f'{OUT}/likeness-bodies.jpg', quality=88)
print('ok')
