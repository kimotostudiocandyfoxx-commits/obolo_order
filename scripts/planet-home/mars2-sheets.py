#!/usr/bin/env python3
"""
Mars rebuild, phase 1 (client 2026-12-04): sheets of the candidates for the client (design/cast/mars2/, mars2-queue.py).

  python3 scripts/planet-home/mars2-sheets.py <out_dir>
  → mars-home-cands.png, mars-sky-cands.png, mars-theater-cands.png, ufo-catalog.png, mars-ufo-tests.png
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ART = os.path.join(ROOT, 'design/cast/mars2')
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
FONT = '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
f34 = ImageFont.truetype(FONT, 34)
f26 = ImageFont.truetype(FONT, 26)
q = json.load(open(os.path.join(ROOT, 'design/mars2-art-queue.json'), encoding='utf-8'))
JA = {x['id']: x.get('ja', '') for x in q['items']}
BG = (12, 10, 24)


def load(i, ext='jpg'):
    p = os.path.join(ART, f'{i}.{ext}')
    return Image.open(p) if os.path.exists(p) else None


def cutout(i):
    """the background-removal cut (png) trimmed to its content"""
    im = load(i, 'png')
    if im is None:
        return None
    im = im.convert('RGBA')
    box = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    return im.crop(box) if box else im


def row(ids, label, name, tw=480):
    tiles = []
    for i in ids:
        im = load(i)
        th = int(tw * 16 / 9)
        t = Image.new('RGB', (tw, th + 60), BG)
        if im:
            t.paste(im.convert('RGB').resize((tw, th)), (0, 0))
        d = ImageDraw.Draw(t)
        d.text((14, th + 12), f'{i.split("-")[1]}  {label}', font=f34, fill=(255, 226, 200))
        tiles.append(t)
    W = sum(t.width for t in tiles) + 16 * (len(tiles) + 1)
    sheet = Image.new('RGB', (W, tiles[0].height + 32), BG)
    x = 16
    for t in tiles:
        sheet.paste(t, (x, 16))
        x += t.width + 16
    sheet.save(os.path.join(OUT, name))


def catalog():
    ids = [x['id'] for x in q['items'] if x['id'].startswith('ufo-')]
    tw, th, cols = 360, 400, 4
    rows = (len(ids) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * tw + (cols + 1) * 12, rows * th + (rows + 1) * 12), BG)
    sky = load('home-1')
    for n, i in enumerate(ids):
        t = (sky.convert('RGB').resize((tw, int(tw * 16 / 9))).crop((0, 140, tw, 140 + th)) if sky else Image.new('RGB', (tw, th), (40, 20, 50))).filter(ImageFilter.GaussianBlur(2))
        c = cutout(i)
        if c:
            c.thumbnail((tw - 30, th - 80))
            t.paste(c, ((tw - c.width) // 2, 14 + (th - 80 - c.height) // 2), c)
        d = ImageDraw.Draw(t)
        d.rectangle((0, th - 54, tw, th), fill=(14, 10, 28))
        d.text((12, th - 46), f'{n + 1}  {JA.get(i, "")}', font=f26, fill=(255, 226, 200))
        sheet.paste(t, (12 + (n % cols) * (tw + 12), 12 + (n // cols) * (th + 12)))
    sheet.save(os.path.join(OUT, 'ufo-catalog.png'))


def tests(picks):
    cols = ['UFO（空のまま）', 'Flash キツネ', 'klein キツネ', 'Flash ウサギ', 'klein ウサギ']
    tw, th = 300, 300
    head = 50
    W = len(cols) * tw + (len(cols) + 1) * 10
    grid = Image.new('RGB', (W, head + len(picks) * (th + 10) + 10), BG)
    d = ImageDraw.Draw(grid)
    for c, name in enumerate(cols):
        d.text((10 + c * (tw + 10) + 8, 12), name, font=f26, fill=(255, 226, 200))
    for r, u in enumerate(picks):
        for c, i in enumerate([u, f'testf-{u}-fox', f'testk-{u}-fox', f'testf-{u}-rabbit', f'testk-{u}-rabbit']):
            t = Image.new('RGB', (tw, th), (40, 30, 60))
            im = cutout(i)
            if im:
                im.thumbnail((tw - 16, th - 16))
                t.paste(im, ((tw - im.width) // 2, (th - im.height) // 2), im)
            grid.paste(t, (10 + c * (tw + 10), head + 10 + r * (th + 10)))
    # the 8 tested UFOs floating on each home candidate, at home size (390×844), Flash row and klein row
    spots = [(0.22, 0.30, 0.17), (0.70, 0.27, 0.17), (0.46, 0.40, 0.21), (0.15, 0.50, 0.23), (0.80, 0.47, 0.23),
             (0.38, 0.60, 0.27), (0.70, 0.66, 0.28), (0.20, 0.74, 0.30)]
    mocks = []
    for tag in ('testf', 'testk'):
        for h in ('home-1', 'home-2', 'home-3'):
            bg = load(h)
            m = (bg.convert('RGB') if bg else Image.new('RGB', (720, 1280), (60, 20, 50))).resize((390, 844))
            ims = [cutout(f'{tag}-{u}-{s}') for u in picks for s in ('fox', 'rabbit')]
            for (x, y, w), im in zip(spots, [i for i in ims if i]):
                im = im.copy()
                im.thumbnail((int(390 * w * 1.6), int(390 * w * 1.6)))
                m.paste(im, (int(390 * x - im.width / 2), int(844 * y - im.height / 2)), im)
            dd = ImageDraw.Draw(m)
            dd.rectangle((0, 0, 390, 40), fill=(14, 10, 28))
            dd.text((10, 8), f'{h} × {"Flash" if tag == "testf" else "klein"}', font=f26, fill=(255, 226, 200))
            mocks.append(m)
    mw = 3 * 390 + 4 * 10
    mock_sheet = Image.new('RGB', (mw, 2 * 844 + 3 * 10), BG)
    for n, m in enumerate(mocks):
        mock_sheet.paste(m, (10 + (n % 3) * 400, 10 + (n // 3) * 854))
    W2 = max(grid.width, mock_sheet.width)
    sheet = Image.new('RGB', (W2, grid.height + mock_sheet.height + 10), BG)
    sheet.paste(grid, (0, 0))
    sheet.paste(mock_sheet, (0, grid.height + 10))
    sheet.save(os.path.join(OUT, 'mars-ufo-tests.png'))


if __name__ == '__main__':
    row(['home-1', 'home-2', 'home-3'], 'ホーム候補', 'mars-home-cands.png')
    row(['sky-1', 'sky-2'], '上空候補', 'mars-sky-cands.png')
    row(['theater-1', 'theater-2'], 'シアター候補', 'mars-theater-cands.png')
    catalog()
    picks = sorted({x['id'].split('-', 1)[1].rsplit('-', 1)[0] for x in q['items'] if x['id'].startswith('testf-')})
    if picks:
        tests(picks)
    print('ok', picks)
