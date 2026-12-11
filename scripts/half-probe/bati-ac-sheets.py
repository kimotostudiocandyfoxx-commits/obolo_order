"""client 2026-12-11 (Bati AC lab): the client's sheets from design/style-ac/bati2-lab (results.json, clip.json).

blind-<kind>.jpg : one row per trait set, the 7 methods in a shuffled order per row, labelled only A..G
key-<kind>.jpg   : the same sheet with the method names shown (the answer key)
table.json       : per kind × method — cost per picture / per birth (4 forms), time, failures, AC score, variety
usage: python3 bati-ac-sheets.py <lab dir> <out dir> [font]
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
METHODS = ['OLD', 'M0', 'M1a', 'M1b', 'M2a', 'M2b', 'M3']
JA = {
    'OLD': '今の作り方',
    'M0': 'M0 高い絵の機械＋AC見本',
    'M1a': 'M1a 安い機械(Seedream)＋AC見本',
    'M1b': 'M1b とても安い機械(klein)＋AC見本',
    'M2a': 'M2a 土台を描きかえ(Seedream)',
    'M2b': 'M2b 土台を描きかえ(klein)',
    'M3': 'M3 下絵→AC風に塗りなおし',
}
YEN = 155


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
    if im.mode == 'RGBA':
        im.thumbnail((size, size))
        bg.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    else:
        im = im.convert('RGB')
        im.thumbnail((size, size))
        bg.paste(im, ((size - im.width) // 2, (size - im.height) // 2))
    return bg


def sheet(kind, blind):
    sets = sorted({r['set'] for r in rows if r['kind'] == kind})
    cell, pad, head, left = 220, 8, 70, 150
    W = left + len(METHODS) * (cell + pad) + pad
    H = head + len(sets) * (cell + 30 + pad) + pad
    im = Image.new('RGB', (W, H), (18, 18, 24))
    d = ImageDraw.Draw(im)
    title = ('1体目のバティ' if kind == 'b1' else '2体目のバティ') + (' 見比べ（どれがどの作り方かは伏せています）' if blind else ' 答え（作り方つき）')
    d.text((pad, 14), title, fill=(240, 225, 190), font=font(28))
    rng = random.Random(f'{kind}-order')
    for i, s in enumerate(sets):
        y = head + i * (cell + 30 + pad)
        r0 = next(r for r in rows if r['kind'] == kind and r['set'] == s)
        d.text((pad, y + 10), f"{r0['seed']}", fill=(255, 255, 255), font=font(20))
        d.text((pad, y + 40), ('冬' if r0['season'] == 'winter' else '夏') if kind == 'b2' else ('月のたまご' if r0['season'] == 'winter' else '太陽のたまご'), fill=(190, 190, 200), font=font(16))
        order = METHODS[:]
        rng.shuffle(order)
        for j, m in enumerate(order):
            x = left + j * (cell + pad)
            base = os.path.join(lab, f'{m}-{s}')
            p = base + '.png' if os.path.exists(base + '.png') else base + '.jpg'
            im.paste(tile(p, cell), (x, y))
            label = chr(65 + j) if blind else JA[m]
            d.text((x + 4, y + cell + 4), label, fill=(240, 225, 190) if blind else (170, 210, 255), font=font(15 if not blind else 20))
    name = f"{'blind' if blind else 'key'}-{kind}.jpg"
    im.save(os.path.join(out, name), quality=88)
    return name


table = {}
for kind in ['b1', 'b2']:
    for m in METHODS:
        rs = [r for r in rows if r['kind'] == kind and r['method'] == m]
        if not rs:
            continue
        ok = [r for r in rs if not r.get('error')]
        qa = [r.get('qa') or {} for r in ok]
        bad_anat = sum(1 for q in qa if q.get('anatomy_ok') is False)
        not_one = sum(1 for q in qa if q.get('one_creature') is False)
        bad_bg = sum(1 for r in ok if not r.get('cutOk') or (r.get('borderKey') or 0) < 0.85)
        painterly = sum(1 for q in qa if q.get('touch') == 'painterly')
        usd = mean([r['usd'] for r in ok]) if ok else 0
        sc = [clip['scores'].get(f"{m}-{r['set']}", {}).get('ac_score') for r in ok]
        sc = [x for x in sc if x is not None]
        table[f'{kind}:{m}'] = {
            'n': len(rs),
            'errors': len(rs) - len(ok),
            'usd_per_picture': round(usd, 4),
            'yen_per_picture': round(usd * YEN, 1),
            'yen_per_birth_4': round(usd * YEN * 4, 1),
            'sec_per_picture': round(mean([r['ms'] for r in ok]) / 1000, 1) if ok else None,
            'broken_anatomy': bad_anat,
            'not_one_creature': not_one,
            'background_not_clean': bad_bg,
            'painterly_by_eye_model': painterly,
            'ac_score': round(mean(sc), 4) if sc else None,
            'variety': round(clip['variety'].get(f'{kind}:{m}', 0), 4),
        }
json.dump({'yen_per_usd': YEN, 'table': table, 'spentUsd': res.get('spentUsd')}, open(os.path.join(out, 'table.json'), 'w'), ensure_ascii=False, indent=2)
for kind in ['b1', 'b2']:
    if any(r['kind'] == kind for r in rows):
        print(sheet(kind, True), sheet(kind, False))
print(json.dumps(table, ensure_ascii=False, indent=1))
