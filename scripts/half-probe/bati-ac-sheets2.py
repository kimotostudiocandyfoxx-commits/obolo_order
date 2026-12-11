"""client 2026-12-11 (bati2 at <= ¥12 a birth, design/style-ac/bati2-lab2): the client's sheets.

blind.jpg : one row per birth (animal x season), the 4 methods' whole births (4 forms each) in a shuffled order per
            row, labelled only A..D
key.jpg   : the same with the method names, plus the species base (painted once per species) at the left
table.json: per method — cost per picture / per birth, one-time base cost, species right, anatomy, cut, AC score,
            variety inside one birth
usage: python3 bati-ac-sheets2.py <lab2 dir> <out dir> [font]
"""
import json, os, random, sys
from statistics import mean
from PIL import Image, ImageDraw, ImageFont

lab, out = sys.argv[1], sys.argv[2]
font_path = sys.argv[3] if len(sys.argv) > 3 else None
os.makedirs(out, exist_ok=True)
res = json.load(open(os.path.join(lab, 'results.json')))
clip = json.load(open(os.path.join(lab, 'clip.json'))) if os.path.exists(os.path.join(lab, 'clip.json')) else {'scores': {}, 'variety': {}}
rows = [r for r in res['results'] if not r.get('summary')]
METHODS = ['N1', 'N2', 'N3', 'N4']
JA = {
    'N1': 'N1 安い機械＋動物名を英語で固定',
    'N2': 'N2 1枚目をもとに残り3枚を描きかえ',
    'N3': 'N3 動物ごとの土台＋安い描きかえ(Seedream)',
    'N4': 'N4 動物ごとの土台＋とても安い描きかえ(klein)',
}
SEASON = {'winter': '冬', 'summer': '夏'}
YEN = 155
T = 150


def font(sz):
    try:
        return ImageFont.truetype(font_path, sz) if font_path else ImageFont.load_default()
    except Exception:
        return ImageFont.load_default()


def tile(path, size):
    bg = Image.new('RGB', (size, size), (44, 44, 52))
    if not os.path.exists(path):
        return bg
    im = Image.open(path)
    if im.mode != 'RGBA':
        im = im.convert('RGBA')
    im.thumbnail((size - 6, size - 6))
    bg.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    return bg


def pic(method, set_id):
    base = os.path.join(lab, f'{method}-{set_id}')
    return base + '.png' if os.path.exists(base + '.png') else base + '.jpg'


births = sorted({r['birth'] for r in rows if r.get('birth')})
info = {r['birth']: r for r in rows if r.get('birth') and r.get('kind') == 'b2'}
random.seed(20261211)
orders = {b: random.sample(METHODS, len(METHODS)) for b in births}


def sheet(keyed):
    head, lab_w, gap = 70, 170, 24
    base_w = T + gap if keyed else 0
    W = lab_w + base_w + len(METHODS) * (4 * T + gap) + 20
    H = head + len(births) * (T + 34) + 20
    im = Image.new('RGB', (W, H), (18, 18, 24))
    d = ImageDraw.Draw(im)
    d.text((16, 16), '2体目のバティ：1回の誕生（4つの姿）ごとのくらべ' + ('（答え）' if keyed else '（作り方はかくしてあります）'), fill=(240, 220, 170), font=font(30))
    for i, b in enumerate(births):
        y = head + i * (T + 34)
        r = info.get(b, {})
        d.text((16, y + 40), f"{r.get('seed', '')}", fill=(240, 240, 240), font=font(24))
        d.text((16, y + 76), f"{SEASON.get(r.get('season'), '')}のたまご", fill=(170, 170, 180), font=font(18))
        x = lab_w
        if keyed:
            im.paste(tile(pic('BASE', b), T), (x, y))
            d.text((x, y + T + 4), '土台（1回だけ）', fill=(170, 170, 180), font=font(14))
            x += base_w
        for k, m in enumerate(orders[b]):
            for f in range(4):
                sid = f'{b}-{f + 1}'
                p = pic('N1', sid) if (m == 'N2' and f == 0) else pic(m, sid)
                im.paste(tile(p, T), (x + f * T, y))
            label = JA[m] if keyed else 'ABCD'[k]
            d.text((x, y + T + 4), label, fill=(240, 220, 170) if not keyed else (200, 200, 210), font=font(16 if keyed else 22))
            x += 4 * T + gap
    return im


sheet(False).save(os.path.join(out, 'blind.jpg'), quality=88)
sheet(True).save(os.path.join(out, 'key.jpg'), quality=88)

table = {}
for m in METHODS + ['BASE']:
    rs = [r for r in rows if r.get('method') == m and not r.get('error')]
    errs = [r for r in rows if r.get('method') == m and r.get('error')]
    if not rs:
        continue
    usd = [r.get('usd', 0) for r in rs]
    qa = [r.get('qa') or {} for r in rs]
    t = {
        'pictures': len(rs),
        'errors': len(errs),
        'yen_per_picture': round(mean(usd) * YEN, 2),
        'species_wrong': sum(1 for r in rs if r.get('speciesOk') is False),
        'anatomy_bad': sum(1 for q in qa if q.get('anatomy_ok') is False),
        'not_painterly': sum(1 for q in qa if q.get('touch') and q.get('touch') != 'painterly'),
        'cut_failed': sum(1 for r in rs if r.get('cutOk') is False),
        'sec_per_picture': round(mean([r.get('ms', 0) for r in rs]) / 1000, 1),
    }
    if m != 'BASE':
        # a birth's cost: N2's first form is N1's own
        per = mean(usd) * 4 if m != 'N2' else (mean(usd) * 3 + mean([r.get('usd', 0) for r in rows if r.get('method') == 'N1' and r['set'].endswith('-1') and not r.get('error')] or [0]))
        t['yen_per_birth'] = round(per * YEN, 1)
        sc = [clip['scores'].get(f"{m}-{r['set']}", {}).get('ac_score') for r in rs]
        sc = [s for s in sc if s is not None]
        t['ac_score'] = round(mean(sc), 4) if sc else None
        vs = [v for k, v in clip.get('variety', {}).items() if k.startswith(f'birth:{m}:')]
        t['variety_in_birth'] = round(mean(vs), 4) if vs else None
        voices = {}
        for r in rs:
            v = r.get('voice2')
            if v:
                voices[v] = voices.get(v, 0) + 1
        t['voices'] = voices
    else:
        t['yen_once_per_species'] = round(mean(usd) * YEN, 1)
    table[m] = t
json.dump({'yen_per_usd': YEN, 'spent_usd': res.get('spentUsd'), 'orders': orders, 'methods': table}, open(os.path.join(out, 'table.json'), 'w'), ensure_ascii=False, indent=2)
print(json.dumps(table, ensure_ascii=False, indent=2))
