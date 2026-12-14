"""Hood up vs hood down on body C (likeness lab, client 2026-12-14): 3 people x (level 2, level 3) x (hood up, hood down).
    python3 hood_sheet.py <shots dir> <out.jpg>"""
import sys
import cv2
from PIL import Image, ImageDraw, ImageFont
S, OUT = sys.argv[1:3]
F = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
f1, f2 = ImageFont.truetype(F, 22), ImageFont.truetype(F, 16)
CW, CH = 180, 360
cols = [('s2', 'up', '② フードあり'), ('s2', 'down', '② フードなし'), ('s3', 'up', '③ フードあり'), ('s3', 'down', '③ フードなし')]
ppl = [('p1', '見本1 長い髪'), ('p2', '見本2 くせ毛'), ('p8', '見本3 短い髪・メガネ')]
sh = Image.new('RGB', (190 + len(cols) * (CW + 8), 70 + len(ppl) * (CH + 10)), (24, 20, 44))
d = ImageDraw.Draw(sh)
d.text((14, 12), '体型C（約6.7頭身）：フードあり／フードを下ろして本人の髪', font=f1, fill=(243, 234, 216))
for j, (_, _, t) in enumerate(cols):
    d.text((190 + j * (CW + 8), 44), t, font=f2, fill=(243, 234, 216))
for i, (p, t) in enumerate(ppl):
    y = 70 + i * (CH + 10)
    d.text((14, y + CH // 2), t, font=f2, fill=(230, 200, 150))
    for j, (s, k, _) in enumerate(cols):
        im = cv2.imread(f'{S}/{p}-{s}-{k}.png')[40:600, 40:320]
        sh.paste(Image.fromarray(cv2.cvtColor(cv2.resize(im, (CW, CH), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)), (190 + j * (CW + 8), y))
sh.save(OUT, quality=88)
print(OUT, sh.size)
