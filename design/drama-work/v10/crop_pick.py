# Crop chosen GPT raws (1536x1024) to 16:9 1920x1080 in mikiemv/ac (M-R520 note: never cut a head off).
# Default keeps the top and cuts the bottom (offset 0.15: 0=keep top, 1=keep bottom); a cut whose bottom matters gets its own offset.
#   python3 crop_pick.py name[=offset] ...          crop
#   python3 crop_pick.py --sheet out.jpg name ...   preview: each raw with the default crop window drawn (red) to check heads and feet
import os, sys
from PIL import Image, ImageDraw
A = '/home/user/obolo_order/design/mv-art/out/mikiemv/ac/'
DEFAULT = 0.15
def window(im, o): h = round(im.width * 9 / 16); y = round((im.height - h) * o); return y, h
def crop(n, o):
    im = Image.open(A + 'raw/' + n + '.jpg').convert('RGB'); y, h = window(im, o)
    im.crop((0, y, im.width, y + h)).resize((1920, 1080), Image.LANCZOS).save(A + n + '.jpg', quality=92)
def sheet(out, names, cols=4, W=480):
    tiles = []
    for n in names:
        a = n.split('='); im = Image.open(A + 'raw/' + a[0] + '.jpg').convert('RGB'); o = float(a[1]) if len(a) > 1 else DEFAULT
        y, h = window(im, o); d = ImageDraw.Draw(im); d.rectangle([2, y, im.width - 3, y + h], outline='red', width=6)
        d.rectangle([0, 0, 760, 40], fill='black'); d.text((8, 8), a[0][-40:], fill='white')
        tiles.append(im.resize((W, round(W * im.height / im.width))))
    th = tiles[0].height; rows = (len(tiles) + cols - 1) // cols; S = Image.new('RGB', (W * cols, th * rows))
    for i, t in enumerate(tiles): S.paste(t, ((i % cols) * W, (i // cols) * th))
    S.save(out, quality=82)
if __name__ == '__main__':
    if sys.argv[1] == '--sheet': sheet(sys.argv[2], sys.argv[3:])
    else:
        for a in sys.argv[1:]:
            n, _, o = a.partition('='); crop(n, float(o) if o else DEFAULT)
        print('ok', len(sys.argv) - 1)
