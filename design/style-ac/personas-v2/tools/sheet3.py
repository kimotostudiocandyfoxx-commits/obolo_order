# v3 sheet: rows = 3 people, cols = 8 archetypes on their backdrops (teal accent), + a row of accent swatches (code recolour) for person 1
import json, sys, importlib.util
from PIL import Image, ImageDraw, ImageFont, ImageFilter
base = 'design/style-ac/personas-v2'; out = sys.argv[1]
spec = importlib.util.spec_from_file_location('rc', f'{base}/tools/recolor.py'); rc = importlib.util.module_from_spec(spec); spec.loader.exec_module(rc)
d = json.load(open(f'{base}/saturn.json'))
people = [('p1-teen-girl', '10代の女の子'), ('p4-man-20s', '20代の男性'), ('p7-woman-70s', '70代の女性')]
F = '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'; fb, fs = ImageFont.truetype(F, 30), ImageFont.truetype(F, 20)
W, H, LH, TOP = 300, 450, 140, 70
arch = d['archetypes']; cols = len(arch)
def comp(bg, fig):
    bg = bg.resize((W, H)).convert('RGBA'); f = fig.copy(); f.thumbnail((int(W * .86), int(H * .88)))
    x, y = (W - f.width) // 2, H - f.height - int(H * .04)
    sh = Image.new('RGBA', (f.width, 26), (0, 0, 0, 0)); ImageDraw.Draw(sh).ellipse((f.width * .18, 2, f.width * .82, 24), fill=(0, 0, 0, 120))
    bg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6)), (x, y + f.height - 18))
    rim = Image.new('RGBA', f.size, (255, 214, 150, 0)); rim.putalpha(f.split()[3].filter(ImageFilter.MaxFilter(5)).point(lambda v: 60 if v > 10 else 0))
    bg.alpha_composite(rim.filter(ImageFilter.GaussianBlur(3)), (x, y)); bg.alpha_composite(f, (x, y)); return bg.convert('RGB')
SWR = 330
sheet = Image.new('RGB', (180 + W * cols, TOP + LH + H * len(people) + 40 + SWR * 2 + 60), (16, 16, 24)); dr = ImageDraw.Draw(sheet)
dr.text((20, 18), '土星の新しい8択 v3（主人公になる・落ち着いた服＋差し色・選ぶ画面の背景つき）', font=fb, fill=(240, 220, 170))
for c, a in enumerate(arch):
    k = a['id'].split('-v3-')[1]; X = 180 + c * W
    dr.text((X + 8, TOP), a['name'], font=fb if len(a['name']) < 9 else fs, fill=(250, 235, 200))
    dr.text((X + 8, TOP + 44), a['direction'], font=fs, fill=(200, 200, 220))
    dr.text((X + 8, TOP + 74), a['concept'][:15], font=fs, fill=(170, 170, 190)); dr.text((X + 8, TOP + 100), a['concept'][15:30], font=fs, fill=(170, 170, 190))
    bg = Image.open(a['backdrop'])
    for r, (pid, label) in enumerate(people):
        fig = Image.open(f'{base}/out/saturn3/{pid}__{k}.alpha.png').convert('RGBA')
        sheet.paste(comp(bg, fig), (X, TOP + LH + r * H))
        if c == 0: dr.text((12, TOP + LH + r * H + 10), label, font=fs, fill=(230, 230, 240))
# accent swatch rows: two archetypes, 8 swatches each (code recolour)
Y = TOP + LH + H * len(people) + 30
dr.text((20, Y), '差し色を選ぶ（生成のあとに本人が選ぶ・コードで塗り替え・0円）', font=fs, fill=(240, 220, 170)); Y += 32
sw = d['accentSwatches']; cw = (W * cols) // len(sw)
for j, (pid, k) in enumerate([('p1-teen-girl', 'hacker'), ('p4-man-20s', 'street')]):
    fig = Image.open(f'{base}/out/saturn3/{pid}__{k}.alpha.png').convert('RGBA')
    for i, (name, hx) in enumerate(sw):
        o, _ = rc.recolor(fig, hx); bb = o.getbbox(); o = o.crop((bb[0], bb[1], bb[2], bb[1] + int((bb[3] - bb[1]) * .62))); o.thumbnail((cw - 10, SWR - 30)); tile = Image.new('RGB', (cw - 6, SWR - 6), (34, 34, 46)); tile.paste(o, ((tile.width - o.width) // 2, 24), o)
        ImageDraw.Draw(tile).rectangle((6, 6, 22, 20), fill=hx); ImageDraw.Draw(tile).text((28, 4), name, font=fs, fill=(230, 230, 240))
        sheet.paste(tile, (180 + i * cw, Y + j * SWR))
    dr.text((12, Y + j * SWR + 10), [a for a in arch if a['id'].endswith(k)][0]['name'][:6], font=fs, fill=(230, 230, 240))
sheet.save(out, quality=88)
