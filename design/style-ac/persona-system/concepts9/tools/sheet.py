"""contact sheets for concepts9: head crops, code paste vs the current Seedream swap (where one exists)"""
import json, os, sys
from pathlib import Path
import cv2
import numpy as np
PS = Path('design/style-ac/persona-system'); APP = Path('apps/api/assets/persona7')
run = Path(sys.argv[1]); out = PS / 'concepts9/sheets'
q = json.load(open(run / 'qa.json'))
W, H = 230, 250


def crop(im, head):
    cx, cy, rx, ry = head[:4]
    if im.shape[0] != 1536: im = cv2.resize(im, (1024, 1536))
    c = im[max(0, cy - int(ry * 1.5)): cy + int(ry * 2.2), max(0, cx - int(rx * 2)): cx + int(rx * 2)]
    return cv2.resize(c, (W, H))


def tile(im, head, label, qq=None):
    t = crop(im, head) if im is not None else np.full((H, W, 3), 40, np.uint8)
    cv2.rectangle(t, (0, 0), (W, 24), (0, 0, 0), -1)
    txt = label + ('' if qq is None else f"  {qq['like']:.2f} {'OK' if qq['pass'] else 'NG:' + ','.join(qq['fails'])}")
    cv2.putText(t, txt, (5, 17), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (255, 255, 255), 1, cv2.LINE_AA)
    return t


def app_sheet(sex, people, name):
    rows = []
    for b in sorted(os.listdir(APP)):
        if not b.endswith(sex): continue
        j = json.load(open(APP / f'{b}/stand.json'))
        r = [tile(cv2.imread(str(APP / f'{b}/stand.jpg')), j['head'], f'{b} body')]
        lw = {'p3': 'p3-woman-20s', 'p4': 'p4-man-20s'}[people[0]]
        r.append(tile(cv2.imread(str(run / f'app/{b}-stand-{people[0]}.jpg')), j['head'], f'PASTE {people[0]}', q.get(f'app/{b}-stand-{people[0]}')))
        sw = PS / f'p7app/lab/{lw}/{b}.webp'
        r.append(tile(cv2.imread(str(sw)) if sw.exists() else None, j['head'], f'SWAP {people[0]}'))
        for w in people[1:]:
            r.append(tile(cv2.imread(str(run / f'app/{b}-stand-{w}.jpg')), j['head'], f'PASTE {w}', q.get(f'app/{b}-stand-{w}')))
        rows.append(np.hstack(r))
    cv2.imwrite(str(out / name), np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 80])


def c7_sheet():
    sets = {'c03-f-hairless': ['q2', 'q7', 'q1', 'p3'], 'c04-m-front': ['q3', 'q9', 'q8', 'p2'], 'c09-f-hairless': ['q2', 'q7', 'p3'], 'c04-m-hairless': ['q3', 'q9', 'q8']}
    rows = []
    for b, ppl in sets.items():
        j = json.load(open(PS / f'concepts7/crops/{b}.json'))
        r = []
        for w in ppl:
            r.append(tile(cv2.imread(str(run / f'c7/{b}-{w}.jpg')), j['head'], f'PASTE {w}', q.get(f'c7/{b}-{w}')))
            r.append(tile(cv2.imread(str(PS / f'concepts7/final/{b}-{w}.jpg')), j['head'], f'SWAP {w}'))
        while len(r) < 8: r.append(np.full((H, W, 3), 30, np.uint8))
        rows.append(np.hstack(r))
    cv2.imwrite(str(out / 'c7-paste-vs-swap.jpg'), np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 80])


app_sheet('-f', ['p3', 'q2', 'q7'], 'app-women.jpg')
app_sheet('-m', ['p4', 'q3', 'q9'], 'app-men.jpg')
c7_sheet()
