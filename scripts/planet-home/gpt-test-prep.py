#!/usr/bin/env python3
"""GPT-Image-2.5 vs Seedream Flash lab (client 2026-12-05): the inpaint bases and masks.

Mars: the empty catalog UFO set smaller at the bottom of a grey 1024 canvas (room above it for a near-realistic
figure), the mask over the stage and the air above it. Mercury: the empty sail-less sea scene as it is, the mask
over the DJ booth just under where the record floats (SHIP_SCENES disc y). Also the looks flattened on grey, and
preview overlays of the masks in the scratchpad given as the first argument.
"""
import sys
from PIL import Image, ImageDraw

D = 'design/cast/gpt-test/src'
G = (200, 200, 200)
OUT = sys.argv[1] if len(sys.argv) > 1 else D


def flat(p):
    im = Image.open(p).convert('RGBA')
    bg = Image.new('RGBA', im.size, G + (255,))
    bg.alpha_composite(im)
    return bg.convert('RGB')


for k, n in [('fox', '1'), ('rabbit', '2')]:
    flat(f'art/review/saturn/gen-tests/look-photo{n}-standee.png').save(f'{D}/look-{k}-standee.jpg', quality=95)
    flat(f'art/review/saturn/gen-tests/look-photo{n}-chibi.png').save(f'{D}/look-{k}-chibi.jpg', quality=95)

W = 1024
prev = []
for n in ['02', '03', '04']:
    u = Image.open(f'design/cast/mars2/ufo-{n}.png').convert('RGBA')
    u = u.crop(u.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox())
    u = u.resize((600, int(u.height * 600 / u.width)), Image.LANCZOS)
    base = Image.new('RGBA', (W, W), G + (255,))
    x, y = (W - u.width) // 2, int(W * 0.97) - u.height
    base.alpha_composite(u, (x, y))
    base = base.convert('RGB')
    base.save(f'{D}/mars-base-{n}.jpg', quality=95)
    m = Image.new('L', (W, W), 0)
    ImageDraw.Draw(m).rectangle([int(W * 0.22), int(W * 0.03), int(W * 0.78), y + int(u.height * 0.28)], fill=255)
    m.convert('RGB').save(f'{D}/mars-mask-{n}.png')
    prev.append(Image.composite(Image.blend(base, Image.new('RGB', base.size, (255, 0, 0)), 0.35), base, m).resize((400, 400)))
o = Image.new('RGB', (1200, 400))
for i, im in enumerate(prev):
    o.paste(im, (i * 400, 0))
o.save(f'{OUT}/mars-mask-check.png')

DISC = {'09': 0.38, '11': 0.33, '19': 0.28}
prev = []
for n, yc in DISC.items():
    e = Image.open(f'design/cast/ship-sea/sea-{n}.jpg').convert('RGB')
    w, h = e.size
    top = yc + 0.107 - 0.01
    box = (int(w * 0.34), int(h * top), int(w * 0.66), int(h * (top + 0.17)))
    m = Image.new('L', e.size, 0)
    ImageDraw.Draw(m).rectangle(box, fill=255)
    m.convert('RGB').save(f'{D}/merc-mask-{n}.png')
    e.save(f'{D}/merc-base-{n}.jpg', quality=95)
    t = Image.open(f'design/cast/ship-sea/test-{n}-fox.jpg').convert('RGB')
    ImageDraw.Draw(t).rectangle(box, outline=(255, 0, 0), width=5)
    prev.append(t.resize((432, 768)))
o = Image.new('RGB', (432 * 3, 768))
for i, im in enumerate(prev):
    o.paste(im, (i * 432, 0))
o.save(f'{OUT}/merc-mask-check.png')
print('ok')
