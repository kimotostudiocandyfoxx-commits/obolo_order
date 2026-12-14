"""The likeness lab's comparison sheet (client 2026-12-14): 3 synthetic people x 4 likeness levels x 3 bodies, KIMORIN alongside.
    python3 likeness_sheet.py <shots dir> <out.jpg>
"""
import os, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
S, OUT = sys.argv[1], sys.argv[2]
FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
f1, f2 = ImageFont.truetype(FONT, 22), ImageFont.truetype(FONT, 16)
BG = (24, 20, 44)
SC = 0.55
CW, CH = int(260 * SC), int(530 * SC)
STY = {1: '① そっくり', 2: '② 似顔絵デフォルメ', 3: '③ しっかりデフォルメ', 4: '④ キャラ化'}
BOD = {'A48': '約4.8頭身', 'A43': '約4.3頭身', 'C': 'C 約6.7頭身'}
PPL = {'p1': '見本1（そばかす・ほくろ）', 'p2': '見本2', 'p8': '見本3（メガネ）'}


def cell(name):
    im = cv2.imread(f'{S}/{name}.png')[50:580, 50:310]
    return cv2.resize(im, (CW, CH), interpolation=cv2.INTER_AREA)


k = cv2.imread(os.path.join(ROOT, 'design/style-ac/charref/kimorin/front.alpha.png'), cv2.IMREAD_UNCHANGED)
ys, xs = np.where(k[..., 3] > 20)
k = k[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
kh = int(450 * 0.93 * SC)  # a bit shorter than the members (450 px tall in the shots)
k = cv2.resize(k, (int(k.shape[1] * kh / k.shape[0]), kh), interpolation=cv2.INTER_AREA)
kc = np.full((CH, max(CW, k.shape[1]), 3), 0, np.uint8)
kc[:] = cv2.imread(f'{S}/p1-s1-A48.png')[50:51, 50:51].reshape(3)[None, None, :]
y0 = int((563 - 50) * SC) - kh
x0 = (kc.shape[1] - k.shape[1]) // 2
a = k[..., 3:4] / 255.
kc[y0:y0 + kh, x0:x0 + k.shape[1]] = (k[..., :3] * a + kc[y0:y0 + kh, x0:x0 + k.shape[1]] * (1 - a)).astype(np.uint8)

GAP, PAD, TOP = 6, 14, 70
W = PAD * 2 + kc.shape[1] + 18 + 4 * (3 * CW + 2 * GAP) + 3 * 18
H = TOP + 3 * (CH + 46) + 60
sheet = Image.new('RGB', (W, H), BG)
d = ImageDraw.Draw(sheet)
d.text((PAD, 14), '似せ方 × 頭身（見本の人は実在しない人。体と動きは全員共通、顔だけ1人ごと）', font=f1, fill=(243, 234, 216))
for r, p in enumerate(PPL):
    y = TOP + r * (CH + 46)
    d.text((PAD, y), PPL[p], font=f2, fill=(230, 200, 150))
    sheet.paste(Image.fromarray(cv2.cvtColor(kc, cv2.COLOR_BGR2RGB)), (PAD, y + 22))
    if r == 0:
        d.text((PAD + 4, y + 22 + CH - 20), 'KIMORIN', font=f2, fill=(243, 234, 216))
    x = PAD + kc.shape[1] + 18
    for s in STY:
        if r == 0:
            d.text((x, TOP - 26), STY[s], font=f2, fill=(243, 234, 216))
        for j, b in enumerate(BOD):
            sheet.paste(Image.fromarray(cv2.cvtColor(cell(f'{p}-s{s}-{b}'), cv2.COLOR_BGR2RGB)), (x + j * (CW + GAP), y + 22))
            if r == 2:
                d.text((x + j * (CW + GAP) + 4, y + 22 + CH + 4), BOD[b], font=f2, fill=(200, 190, 220))
        x += 3 * CW + 2 * GAP + 18
d.text((PAD, H - 30), '頭身はコードで変更（0円）。C は参考画像の比率を測って、頭を小さめ・体を細く長く（頭×0.8、体 横0.94・縦1.04）。', font=f2, fill=(200, 190, 220))
sheet.save(OUT, quality=86)
print(OUT, sheet.size)
