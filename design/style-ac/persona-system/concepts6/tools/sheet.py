"""Before (concepts5, or concepts4 where the person had no concepts5 swap) vs after (round 6: 3/4 and front) sheets,
women and men. Run from the repo root; writes sheets/women.jpg, sheets/men.jpg and sheets/methods.jpg."""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

C = Path('design/style-ac/persona-system/concepts6')
C5 = Path('design/style-ac/persona-system/concepts5')
C4 = Path('design/style-ac/persona-system/concepts4')
PEOPLE = Path('design/style-ac/personas/people')
FONT = next((str(p) for p in Path('/usr/share/fonts').rglob('*.tt[fc]') if 'ipa' in p.name.lower() or 'CJK' in p.name), None)
font = ImageFont.truetype(FONT, 26) if FONT else ImageFont.load_default()
small = ImageFont.truetype(FONT, 20) if FONT else ImageFont.load_default()
CW, CH = 300, 400
NAME = {'p1': '10代女性', 'p3': '20代女性', 'p5': '40代女性', 'p7': '70代女性',
        'p2': '10代男性', 'p4': '20代男性', 'p6': '50代男性', 'p8': '20代'}
BEFORE = {'p1': C5 / 'final/c05-f-p1-canonpro3.jpg', 'p3': C5 / 'final/c03-f-p3-canonpro.jpg',
          'p5': C5 / 'final/c09-f-p5-canonpro.jpg', 'p7': C5 / 'final/c07-f-p7-canonpro.jpg',
          'p2': C5 / 'final/c04-m-p2-canonpro.jpg', 'p4': C5 / 'final/c18-m-p4-canonpro.jpg',
          'p6': C4 / 'final/c04-m-p6.jpg', 'p8': C4 / 'final/c20-m-p8.jpg'}
checks = json.load(open(C / 'checks.json'))


def head(path, bid=None, box=None):
    im = Image.open(path).convert('RGB')
    if bid:
        x0, y0, x1, y1 = json.load(open(C / f'crops/{bid}.json'))['box']
    else:
        x0, y0, x1, y1 = box
    w = x1 - x0
    return im.crop((x0 - w // 4, y0 - w // 10, x1 + w // 4, y1 + int(w * 0.55))).resize((CW, CH), Image.LANCZOS)


def before_box(path):
    # the concepts5/4 bodies: their head ellipse from concepts4 heads.py
    import sys
    sys.path.insert(0, str(C4 / 'tools'))
    from heads import H
    bid = '-'.join(path.stem.split('-')[:2])
    cx, cy, rx, ry, _, _ = H[bid]
    side = int(rx * 2 * 2.1)
    return (cx - side // 2, cy - int(side * 0.42), cx + side // 2, cy - int(side * 0.42) + side)


def best(bid, p):
    cands = [k for k in checks if k == f'{bid}-{p}' or k.startswith(f'{bid}-{p}-')]
    cands = [k for k in cands if checks[k].get('like') is not None and 'hoodlayer' not in k]
    return max(cands, key=lambda k: checks[k]['like'])


def sheet(people, bodies, title, out):
    rows = []
    for p in people:
        photo = Image.open(next(PEOPLE.glob(f'{p}-*.jpg'))).convert('RGB')
        s = min(photo.size)
        photo = photo.crop(((photo.width - s) // 2, 0, (photo.width + s) // 2, s)).resize((CW, CW)).crop((0, 0, CW, CW))
        ph = Image.new('RGB', (CW, CH), (18, 16, 28)); ph.paste(photo, (0, (CH - CW) // 2))
        cells = [(ph, f'{NAME[p]}（写真）'), (head(BEFORE[p], box=before_box(BEFORE[p])), '前（これまで）')]
        for bid, lab in bodies:
            k = best(bid, p)
            cells.append((head(C / f'final/{k}.jpg', bid), f'{lab}  似ている度 {checks[k]["like"]:.2f}'))
        rows.append(cells)
    W = CW * 4 + 50
    H = 70 + len(rows) * (CH + 44)
    sh = Image.new('RGB', (W, H), (16, 14, 24))
    d = ImageDraw.Draw(sh)
    d.text((16, 18), title, fill=(240, 222, 170), font=font)
    for r, cells in enumerate(rows):
        for i, (im, lab) in enumerate(cells):
            x, y = 10 + i * (CW + 10), 70 + r * (CH + 44)
            sh.paste(im, (x, y))
            d.text((x + 4, y + CH + 8), lab, fill=(225, 215, 200), font=small)
    sh.save(out, quality=88)


if __name__ == '__main__':
    (C / 'sheets').mkdir(exist_ok=True)
    sheet(['p1', 'p3', 'p5', 'p7'], [('c09-f-hairless', '新：ななめ'), ('c03-f-hairless', '新：正面')],
          '女性：これまで → 新しいやり方（髪なしの体＋角度を合わせた顔＋筆の仕上げ）', C / 'sheets/women.jpg')
    sheet(['p2', 'p4', 'p6', 'p8'], [('c04-m-hairless', '新：ななめ'), ('c04-m-front', '新：正面')],
          '男性：これまで → 新しいやり方（髪なしの体＋角度を合わせた顔＋筆の仕上げ）', C / 'sheets/men.jpg')
