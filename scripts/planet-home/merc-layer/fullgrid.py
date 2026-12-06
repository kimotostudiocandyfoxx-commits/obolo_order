"""fullgrid.py rig.json out.png report.json : every character x every design, with the rule checks"""
import json, sys
sys.argv[0] = __file__
from compose import compose, checks, CH
from PIL import Image, ImageDraw, ImageFont
rigs = json.load(open(sys.argv[1]))
out, rep = sys.argv[2], sys.argv[3]
keys = sorted(CH)
ds = sorted(rigs)
T = 150
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 14)
except Exception:
    font = None
LW = 90
sheet = Image.new('RGB', (LW + T * len(ds), 24 + T * len(keys)), (16, 16, 24))
d = ImageDraw.Draw(sheet)
report = {}
for j, dsg in enumerate(ds):
    d.text((LW + j * T + 60, 4), dsg, fill='yellow', font=font)
for i, k in enumerate(keys):
    d.text((4, 24 + i * T + 65), k, fill='white', font=font)
    for j, dsg in enumerate(ds):
        img, char, pl = compose(rigs[dsg], k)
        r = checks(rigs[dsg], k, char, pl=pl)
        report[f'{dsg}/{k}'] = r
        bg = Image.new('RGBA', img.size, (38, 44, 70, 255))
        bg.alpha_composite(img)
        t = bg.crop((62, 0, 962, 900)).resize((T - 4, T - 4), Image.LANCZOS)
        sheet.paste(t.convert('RGB'), (LW + j * T + 2, 24 + i * T + 2))
        if not r['ok']:
            d.rectangle([LW + j * T + 1, 24 + i * T + 1, LW + j * T + T - 2, 24 + i * T + T - 2], outline=(255, 60, 60), width=3)
sheet.save(out)
json.dump(report, open(rep, 'w'), indent=1)
bad = {k: v for k, v in report.items() if not v['ok']}
print(len(report), 'pairs,', len(report) - len(bad), 'pass')
for k, v in bad.items():
    print(k, {a: (round(b, 2) if isinstance(b, float) else b) for a, b in v.items()})
