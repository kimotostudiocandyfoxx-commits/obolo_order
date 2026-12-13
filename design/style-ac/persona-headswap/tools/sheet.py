# the comparison sheet: per person and persona — the prepared body, A (full body each time), B (head repainted), B+ (body kept exactly)
from PIL import Image, ImageDraw, ImageFont
import os
F = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
f1, f2 = ImageFont.truetype(F, 26), ImageFont.truetype(F, 20)
ROWS = [('p7', 'f', 'mercury', 'navigator', '70代の女性・白髪・メガネ', '月夜の航海士'),
        ('p7', 'f', 'jupiter', 'ranger', '70代の女性・白髪・メガネ', '森のレンジャー'),
        ('p7', 'f', 'mars', 'agent', '70代の女性・白髪・メガネ', 'エージェント'),
        ('p7', 'f', 'venus', 'royal', '70代の女性・白髪・メガネ', '王女'),
        ('p8', 'f', 'mercury', 'navigator', '20代・ティールの短髪', '月夜の航海士'),
        ('p8', 'f', 'venus', 'royal', '20代・ティールの短髪', '王女'),
        ('p2', 'm', 'jupiter', 'ranger', '10代の男性・巻き毛・褐色の肌', '森のレンジャー')]
CW, CH, LW, TOP = 260, 390, 250, 60
COLS = ['本人（写真）', '用意した体', 'A 毎回全身', 'B 首から上だけ', 'B+ 体そのまま']
W = Image.new('RGB', (LW + CW * 5, TOP + CH * len(ROWS)), (24, 22, 30)); d = ImageDraw.Draw(W)
for i, c in enumerate(COLS): d.text((LW + i * CW + 12, 16), c, font=f1, fill=(240, 230, 210))
def cell(path, x, y, bg=(70, 66, 80)):
    if not path or not os.path.exists(path):
        d.rectangle([x + 4, y + 4, x + CW - 4, y + CH - 4], outline=(70, 66, 80)); d.text((x + CW // 2 - 50, y + CH // 2), '（今回なし）', font=f2, fill=(150, 150, 160)); return
    im = Image.open(path).convert('RGBA'); im.thumbnail((CW - 8, CH - 8))
    b = Image.new('RGBA', (CW - 8, CH - 8), bg + (255,)); b.alpha_composite(im, ((CW - 8 - im.width) // 2, (CH - 8 - im.height) // 2))
    W.paste(b.convert('RGB'), (x + 4, y + 4))
PEOPLE = {'p7': 'p7-woman-70s', 'p8': 'p8-nb-20s', 'p2': 'p2-teen-boy'}
for r, (p, g, pl, t, who, name) in enumerate(ROWS):
    y = TOP + r * CH
    d.text((12, y + 20), who, font=f2, fill=(240, 230, 210)); d.text((12, y + 60), name, font=f1, fill=(255, 214, 150))
    cell(f'/tmp/claude-0/hs-scratch/{PEOPLE[p]}.jpg', LW, y)
    cell(f'bodies/{pl}_{g}-{t}.alpha.png', LW + CW, y)
    cell(f'out/A/{p}/{pl}-{t}.alpha.png', LW + 2 * CW, y)
    cell(f'out/B/{p}/{pl}-{t}.alpha.png', LW + 3 * CW, y)
    cell(f'final/{p}-{pl}-{t}.png', LW + 4 * CW, y)
os.makedirs('sheets', exist_ok=True); W.save('sheets/compare.jpg', quality=86)
# head close-ups: A / B / B+ side by side
H = Image.new('RGB', (3 * 300 + LW, 300 * len(ROWS) + TOP), (24, 22, 30)); dh = ImageDraw.Draw(H)
for i, c in enumerate(['A 毎回全身', 'B 首から上だけ', 'B+ 体そのまま']): dh.text((LW + i * 300 + 12, 16), c, font=f1, fill=(240, 230, 210))
for r, (p, g, pl, t, who, name) in enumerate(ROWS):
    y = TOP + r * 300; dh.text((12, y + 20), who, font=f2, fill=(240, 230, 210)); dh.text((12, y + 60), name, font=f1, fill=(255, 214, 150))
    for i, path in enumerate([f'out/A/{p}/{pl}-{t}.alpha.png', f'out/B/{p}/{pl}-{t}.alpha.png', f'final/{p}-{pl}-{t}.png']):
        if not os.path.exists(path): dh.text((LW + i * 300 + 90, y + 140), '（今回なし）', font=f2, fill=(150, 150, 160)); continue
        im = Image.open(path).convert('RGBA').resize((1024, 1536)); bg = Image.new('RGBA', im.size, (70, 66, 80, 255)); bg.alpha_composite(im)
        H.paste(bg.crop((262, 0, 762, 500)).resize((292, 292)).convert('RGB'), (LW + i * 300 + 4, y + 4))
H.save('sheets/heads.jpg', quality=86)
print('ok')
