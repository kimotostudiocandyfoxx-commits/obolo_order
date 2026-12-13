"""Code-only composite of a persona5 body + a member head (same placement as apps/web/lib/persona5/compose.ts:
headPlacement, hood shade, face window), for the eyewear test. Usage: compose_head.py <body-id> <member> <expr> <out.png>"""
import json, sys
from PIL import Image, ImageDraw
PUB = 'apps/web/public'
M = json.load(open(f'{PUB}/lab/persona5/manifest.json'))
K = 1.06


def compose(body_id, member, expr):
    b = M['bodies'][body_id]
    h = next(m for m in M['members'] if m['id'] == member)['heads'][expr]
    body = Image.open(PUB + b['src']).convert('RGBA').resize((b['w'], b['h']))
    win = Image.open(PUB + b['win']).convert('RGBA').resize((b['w'], b['h'])).split()[3]
    head = Image.open(PUB + h['src']).convert('RGBA')
    s = b['face']['w'] / h['face']['w'] * K
    x, y = b['face']['cx'] - h['face']['cx'] * s, b['face']['cy'] - h['face']['cy'] * s
    hs = head.resize((max(1, round(h['w'] * s)), max(1, round(h['h'] * s))), Image.LANCZOS)
    layer = Image.new('RGBA', body.size)
    layer.paste(hs, (round(x), round(y)), hs)
    if b['hood']:
        top = b['face']['top'] - b['face']['w'] * 0.35
        bot = b['face']['cy'] + b['face']['w'] * 0.2
        shade = Image.new('RGBA', body.size)
        d = ImageDraw.Draw(shade)
        for yy in range(int(max(0, top)), int(bot)):
            t = (yy - top) / (bot - top)
            a = 0.62 + (0.22 - 0.62) * (t / 0.45) if t < 0.45 else 0.22 * (1 - (t - 0.45) / 0.55)
            d.line([(0, yy), (b['w'], yy)], fill=(24, 16, 34, int(255 * max(0, a))))
        la = layer.split()[3]
        shade.putalpha(Image.fromarray(__import__('numpy').minimum(__import__('numpy').array(shade.split()[3]), __import__('numpy').array(la))))
        layer = Image.alpha_composite(layer, shade)
    import numpy as np
    a = np.minimum(np.array(layer.split()[3]), np.array(win))
    layer.putalpha(Image.fromarray(a))
    return Image.alpha_composite(body, layer)


if __name__ == '__main__':
    compose(sys.argv[1], sys.argv[2], sys.argv[3]).save(sys.argv[4])
