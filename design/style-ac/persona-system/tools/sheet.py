# the starter sheet: 8 types, women's body on top, men's below (palm pose), names under each, on a dark backdrop
import json, sys
from PIL import Image, ImageDraw, ImageFont
T = json.load(open('design/style-ac/persona-system/starter-types.json'))
pose = sys.argv[1] if len(sys.argv) > 1 else 'palm'; out = sys.argv[2] if len(sys.argv) > 2 else 'design/style-ac/persona-system/sheets/starter.jpg'
CW, CH, LAB = 300, 450, 54
W, H = CW * 8 + 20, 90 + (CH + LAB) * 2 + 20
sh = Image.new('RGB', (W, H), (14, 12, 20)); d = ImageDraw.Draw(sh)
font = None
for p in ['/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc']:
    try: font = ImageFont.truetype(p, 26); small = ImageFont.truetype(p, 20); break
    except Exception: pass
d.text((20, 24), '最初のペルソナ「秘密結社」8種類（上：きれい系の体／下：かっこいい系の体）' + ('　手のひら' if pose == 'palm' else '　立ち'), fill=(240, 226, 196), font=font)
for i, t in enumerate(T):
    for j, g in enumerate('fm'):
        src = f'design/style-ac/persona-system/out/{pose}/{t["id"]}-{g}.' + ('alpha.png' if pose == 'palm' else 'png')
        im = Image.open(src).convert('RGBA'); im.thumbnail((CW - 10, CH - 10), Image.LANCZOS)
        x = 10 + i * CW; y = 90 + j * (CH + LAB)
        bg = Image.new('RGBA', (CW - 6, CH), (34, 30, 48, 255)); sh.paste(bg.convert('RGB'), (x + 3, y))
        sh.paste(im, (x + (CW - im.width) // 2, y + CH - im.height - 4), im)
        d.text((x + 12, y + CH + 8), t['ja'], fill=(236, 230, 214), font=small)
sh.save(out, quality=86)
print(out, sh.size)
