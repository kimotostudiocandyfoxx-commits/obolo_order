"""Likeness on the head crop only (the full-body search sometimes locks on the wrong 'face' — a scarf fold, an emblem).
usage: score_head.py MODELS_DIR [glob] → prints stem, raw score, final score; writes them into checks.json"""
import json, sys
from pathlib import Path
import cv2
sys.path.insert(0, 'design/style-ac/persona-system/concepts5/tools')
sys.argv, args = sys.argv[:2], sys.argv[2:]
import score  # noqa: E402  (loads the models from sys.argv[1])
C = Path('design/style-ac/persona-system/concepts6')
PEOPLE = Path('design/style-ac/personas/people')
WHO = {p.stem.split('-')[0]: p for p in PEOPLE.glob('p*-*.jpg')}


def head_emb(path, box):
    im = cv2.imread(str(path))
    x0, y0, x1, y1 = box
    w = x1 - x0
    cr = im[max(0, y0): y1 + w // 4, max(0, x0 - w // 6): x1 + w // 6]
    cr = cv2.resize(cr, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    tmp = '/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/p6/_h.png'
    cv2.imwrite(tmp, cr)
    return score.emb(tmp)


checks = json.load(open(C / 'checks.json')) if (C / 'checks.json').exists() else {}
for f in sorted((C / 'final').glob((args[0] if args else '*') + '.jpg')):
    if f.stem.endswith('.raw') or '.' in f.stem:
        continue
    stem = f.stem
    bid = '-'.join(stem.split('-')[:3])
    p = stem.split('-')[3]
    box = json.load(open(C / f'crops/{bid}.json'))['box']
    ref = score.emb(str(WHO[p]))
    out = []
    for g in (C / f'final/{stem}.raw.jpg', f):
        e = head_emb(g, box)
        out.append(None if e is None else round(float(score.rec.match(ref, e, cv2.FaceRecognizerSF_FR_COSINE)), 3))
    checks.setdefault(stem, {}).update({'like_raw': out[0], 'like': out[1]})
    print(stem, out)
json.dump(checks, open(C / 'checks.json', 'w'), indent=1)
