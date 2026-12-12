# contact sheet: rows = people, cols = archetypes, each persona composited on its backdrop (+ brushwork row)
import json, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
planet, out = sys.argv[1], sys.argv[2]
base = 'design/style-ac/personas-v2'
d = json.load(open(f'{base}/{planet}.json'))
people = [('p1-teen-girl', '10代の女の子'), ('p4-man-20s', '20代の男性'), ('p7-woman-70s', '70代の女性')]
F = '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
fb, fs = ImageFont.truetype(F, 30), ImageFont.truetype(F, 20)
W, H, LH, TOP = 300, 450, 140, 70
arch = d['archetypes']
cols = len(arch)
sheet = Image.new('RGB', (180 + W * cols, TOP + LH + H * len(people) + 30 + 260), (16, 16, 24))
dr = ImageDraw.Draw(sheet)
dr.text((20, 18), f'{planet} の新しい8択（AC・選ぶ画面の背景つき）', font=fb, fill=(240, 220, 170))
def comp(bg, fig):
    bg = bg.resize((W, H)).convert('RGBA')
    f = fig.copy(); f.thumbnail((int(W * .86), int(H * .88)))
    x, y = (W - f.width) // 2, H - f.height - int(H * .04)
    a = f.split()[3]
    sh = Image.new('RGBA', (f.width, 26), (0, 0, 0, 0)); ImageDraw.Draw(sh).ellipse((f.width * .18, 2, f.width * .82, 24), fill=(0, 0, 0, 120))
    bg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6)), (x, y + f.height - 18))
    rim = Image.new('RGBA', f.size, (255, 214, 150, 0)); rim.putalpha(a.filter(ImageFilter.MaxFilter(5)).point(lambda v: 60 if v > 10 else 0))
    bg.alpha_composite(rim.filter(ImageFilter.GaussianBlur(3)), (x, y))
    bg.alpha_composite(f, (x, y))
    return bg.convert('RGB')
for c, a in enumerate(arch):
    k = a['id'].split('-v2-')[1]
    X = 180 + c * W
    dr.text((X + 8, TOP), a['name'], font=fb if len(a['name']) < 9 else fs, fill=(250, 235, 200))
    dr.text((X + 8, TOP + 44), a['direction'] + ('（無難）' if a.get('safe') else ''), font=fs, fill=(200, 200, 220))
    dr.text((X + 8, TOP + 74), a['concept'][:16], font=fs, fill=(170, 170, 190))
    dr.text((X + 8, TOP + 100), a['concept'][16:32], font=fs, fill=(170, 170, 190))
    bg = Image.open(f'{base}/out/{planet}/bg-{k}.jpg')
    for r, (pid, label) in enumerate(people):
        fig = Image.open(f'{base}/out/{planet}/{pid}__{k}.alpha.png').convert('RGBA')
        sheet.paste(comp(bg, fig), (X, TOP + LH + r * H))
        if c == 0: dr.text((12, TOP + LH + r * H + 10), label, font=fs, fill=(230, 230, 240))
    # brushwork close-up of person 1's outfit (chest area at full resolution)
    fig = Image.open(f'{base}/out/{planet}/{people[0][0]}__{k}.alpha.png').convert('RGBA')
    crop = fig.crop((fig.width // 2 - 130, int(fig.height * .38), fig.width // 2 + 130, int(fig.height * .38) + 260))
    tile = Image.new('RGBA', crop.size, (40, 40, 50, 255)); tile.alpha_composite(crop)
    sheet.paste(tile.convert('RGB').resize((W - 20, 240)), (X + 10, TOP + LH + 3 * H + 30))
dr.text((12, TOP + LH + 3 * H + 40), '筆あと\n(拡大)', font=fs, fill=(230, 230, 240))
sheet.save(out, quality=88)
