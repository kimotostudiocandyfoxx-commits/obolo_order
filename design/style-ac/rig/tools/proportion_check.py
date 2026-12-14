"""Body C against the measured reference ratios (likeness lab, client 2026-12-14): lines and numbers only on our own
figure (never the reference picture). Our landmarks come from the painted body (art px) moved by the rig's code scaling
(head x1.3 about the neck and set down by the neck setting, arms x1.12, hands x1.3); the target lines are the reference's measured ratios on the same height.
    python3 proportion_check.py <2x screenshot of /lab/rig?char=member-cd&swap=p1-s2&head=1.3&arm=1.12&hand=1.3&bg=0> <out.jpg>
"""
import sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

src, out = sys.argv[1:3]
im = cv2.imread(src)
D = 2  # device scale
s = 450 / 1494  # css px per art px (figure height 450 css for the rig height 1494)
Y = lambda y: int((563.2 - (1512 - y) * s) * D)
HEAD, PIV, NECK = 1.3, 262, float(sys.argv[3]) if len(sys.argv) > 3 else 0
hy = lambda y: PIV - (PIV - y) * HEAD + NECK
ours = {'頭のてっぺん': hy(30), 'あご': hy(205), '肩': 300, '指先': 330 + (850 - 330) * 1.12, '足の付け根（推定）': None, 'ひざ（推定）': 1150, '足の裏': 1512}
top, sole = ours['頭のてっぺん'], ours['足の裏']
H = (sole - top) / 6.8
ours['足の付け根（推定）'] = top + (sole - top) / 2
target = {'あご': 1.0, '肩': 1.3, '足の付け根': 3.4, '指先': 4.2, 'ひざ': 5.0, '足の裏': 6.8}
W = im.shape[1]
canvas = np.full((im.shape[0], W + 700, 3), 250, np.uint8)
canvas[:, 260:260 + W] = im
pil = Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB))
d = ImageDraw.Draw(pil)
f = ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', 22)
for name, y in ours.items():
    yy = Y(y)
    d.line([(150, yy), (260 + W - 120, yy)], fill=(200, 40, 40), width=2)
    d.text((6, yy - 26), f'{name}', font=f, fill=(200, 40, 40))
    d.text((6, yy + 2), f'{(y - top) / H:.2f}頭', font=f, fill=(200, 40, 40))
for name, k in target.items():
    yy = Y(top + k * H)
    for x in range(260 + 120, 260 + W + 160, 24):
        d.line([(x, yy), (x + 12, yy)], fill=(20, 140, 170), width=3)
    d.text((260 + W + 170, yy - 12), f'{name} {k:.1f}頭（参考）', font=f, fill=(20, 140, 170))
d.text((6, 8), '赤＝体C（コードの調整後）  青の点線＝参考の比率（頭の高さを1として）', font=f, fill=(40, 40, 40))
pil.save(out, quality=88)
print({k: round((v - top) / H, 2) for k, v in ours.items()}, 'heads', round((sole - top) / ((hy(205) - hy(30))), 2))
