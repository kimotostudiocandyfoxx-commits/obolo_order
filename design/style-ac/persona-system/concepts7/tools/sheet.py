"""Sheets per case group (Japanese labels). Picks, per person and body, the best passing composite (re-rolls included)."""
import glob, json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, str(Path(__file__).parent))
from people import P  # noqa: E402

C7 = Path('design/style-ac/persona-system/concepts7')
FONT = '/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
BODY = {'f': ['c09-f-hairless', 'c03-f-hairless', 'h1-f'], 'm': ['c04-m-hairless', 'c04-m-front', 'h1-m']}
BL = {'c09-f-hairless': 'フード・ななめ', 'c03-f-hairless': 'フード・正面', 'h1-f': 'フードなし',
      'c04-m-hairless': 'フード・ななめ', 'c04-m-front': 'フード・正面', 'h1-m': 'フードなし'}
QA = json.load(open(C7 / 'qa.json'))


def best(b, k):
    cands = [s for s in QA if s == f'{b}-{k}' or s.startswith(f'{b}-{k}-')]
    cands.sort(key=lambda s: (QA[s]['pass'], QA[s]['like'] or 0), reverse=True)
    return cands[0] if cands else None


def crop(stem, b, w, h):
    g = json.load(open(C7 / f'crops/{b}.json'))
    x0, y0, x1, y1 = g['box']
    im = Image.open(C7 / f'final/{stem}.jpg').convert('RGB').crop((x0, y0, x1, y1))
    return im.resize((w, int(w * im.height / im.width))).crop((0, 0, w, h))


def group(title, keys, out, full=False):
    W, H, PW = 300, 420, 260
    f1, f2 = ImageFont.truetype(FONT, 30), ImageFont.truetype(FONT, 20)
    sh = Image.new('RGB', (PW + 3 * W + 50, 70 + len(keys) * (H + 40)), (16, 16, 24))
    d = ImageDraw.Draw(sh)
    d.text((16, 16), title, fill=(240, 220, 170), font=f1)
    for i, k in enumerate(keys):
        y = 70 + i * (H + 40)
        ph = Image.open(P[k]['photo']).convert('RGB').resize((PW, PW))
        sh.paste(ph, (10, y))
        d.text((10, y + PW + 6), f"{k}  {P[k]['case']}", fill=(200, 200, 210), font=f2)
        for j, b in enumerate(BODY[P[k]['g']]):
            s = best(b, k)
            if not s:
                continue
            tile = (Image.open(C7 / f'final/{s}.jpg').convert('RGB').resize((280, H)) if full else crop(s, b, W, H))
            sh.paste(tile, (PW + 20 + j * (W + 10), y))
            q = QA[s]
            lab = f"{BL[b]}  {'合格' if q['pass'] else '不合格'}  似 {q['like']}"
            d.text((PW + 24 + j * (W + 10), y + H + 6), lab, fill=(150, 230, 150) if q['pass'] else (240, 120, 120), font=f2)
    sh.save(out, quality=86)
    print(out)


if __name__ == '__main__':
    S = C7 / 'sheets'
    S.mkdir(exist_ok=True)
    group('長い髪：前に自然に落ちる（フード）／肩と背中へ（フードなし）', ['p1', 'p5', 'q2', 'q10', 'q3'], S / 'g1-long-hair.jpg')
    group('ボリュームのある髪・結んだ髪・前髪', ['q1', 'q7', 'q8', 'p8'], S / 'g2-volume.jpg')
    group('ひげ・はげ・年配・メガネ', ['q6', 'q5', 'q9', 'p7'], S / 'g3-beard-age.jpg')
    group('肌の色：顔と手・首・肩をそろえる', ['q1', 'p2', 'p3', 'q2'], S / 'g4-skin.jpg', full=True)
    group('かぶりもの：ヒジャブ・ターバン・帽子', ['q4', 'q5', 'q9'], S / 'g5-cover.jpg')
