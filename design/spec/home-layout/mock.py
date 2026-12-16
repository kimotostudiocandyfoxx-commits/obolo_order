"""A still of the lab's idea (apps/web/app/lab/home-layout): Venus, phone, today's spots next to the unified ones.
python3 design/spec/home-layout/mock.py <out.jpg>"""
import sys
from PIL import Image, ImageDraw
W, H, IW, IH = 393, 852, 1024, 1536
def stage():
    s = max(W / IW, H / IH); ox, oy = (W - IW * s) * .6, (H - IH * s) * .4
    im = Image.open('apps/web/public/ac/stage/venus.webp').convert('RGBA').resize((round(IW * s), round(IH * s)))
    return im.crop((round(-ox), round(-oy), round(-ox) + W, round(-oy) + H))
def put(bg, path, cx, cy, h, feet=False):
    im = Image.open(path).convert('RGBA'); hh = round(h * H); ww = round(hh * im.width / im.height)
    im = im.resize((ww, hh)); x = round(cx * W - ww / 2); y = round(cy * H - (hh if feet else hh / 2))
    bg.alpha_composite(im, (max(0, min(W - ww, x)), y))
OTHERS = [('p2', .8, .8, .13), ('p3', .62, .7, .1), ('p4', .86, .62, .085), ('p5', .7, .4, .1), ('p6', .46, .6, .08)]
def scene(seat, ride, own):
    bg = stage(); d = ImageDraw.Draw(bg)
    put(bg, 'apps/web/public/ac/objects/venus-ride.webp', *ride)
    put(bg, 'apps/web/public/ac/objects/venus-seat.webp', *seat)
    for p, cx, ft, h in sorted(OTHERS, key=lambda o: o[2]): put(bg, f'apps/web/public/ac/sample/venus/{p}.webp', cx, ft, h, True)
    if own:
        d.ellipse([.5 * W - 42, .93 * H - 12, .5 * W + 42, .93 * H + 8], outline=(255, 217, 160, 255), width=3)
        put(bg, 'apps/web/public/ac/sample/venus/p1.webp', .5, .93, .17, True)
        d.ellipse([.24 * W - 46, .15 * H - 46, .24 * W + 46, .15 * H + 46], outline=(255, 248, 234, 255), width=2)
    d.ellipse([W - 96, H - 98, W - 12, H - 14], fill=(30, 18, 40, 200))
    return bg.convert('RGB')
a = scene((.63, .67, .17), (.27, .44, .13), False); b = scene((.21, .8, .17), (.24, .45, .13), True)
out = Image.new('RGB', (W * 2 + 18, H + 12), (18, 18, 24)); out.paste(a, (6, 6)); out.paste(b, (W + 12, 6)); out.save(sys.argv[1], quality=84)
