"""Per-person part pictures for the body C rigs (likeness lab, client 2026-12-14): from each person's painted body
(art/likeness/c-up-<p>-<s> hood up, c-down-<p>-<s> hood down — the same body as the rig, edited only at the head), the
rig's part boxes are cut again (the hood-up face window; the hood-down head with its hair, and its face window), the eyes
and mouth found once (YuNet), and written as public/rig/<char>/swaps/<p>-<s>.json (/lab/rig?char=...&swap=<p>-<s>).
    YUNET=... python3 swaps.py
"""
import json, os
import cv2
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
P = lambda *a: os.path.join(ROOT, *a)
det = cv2.FaceDetectorYN.create(os.environ['YUNET'], '', (320, 320), 0.3, 0.3, 50)
EYE = {'s2': 1.12, 's3': 1.28}


def landmarks(img, X, Y, W, H, style):
    pad = 60
    x0, y0 = max(0, X - pad), max(0, Y - pad)
    crop = img[y0:Y + H + pad, x0:X + W + pad, :3]
    s = 3.0
    big = cv2.resize(crop, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
    det.setInputSize((big.shape[1], big.shape[0]))
    _, f = det.detect(big)
    if f is None:
        return None
    f = max(f, key=lambda r: r[2] * r[3]) / s
    re_, le, _, rm, lm = [(float(f[i] + x0), float(f[i + 1] + y0)) for i in (4, 6, 8, 10, 12)]
    d = float(np.hypot(le[0] - re_[0], le[1] - re_[1]))
    sk = img[int(re_[1] + d * 0.35):int(re_[1] + d * 0.5), int(re_[0]):int(le[0]), :3].reshape(-1, 3).mean(0)
    return {'eyes': [[round(re_[0], 1), round(re_[1], 1)], [round(le[0], 1), round(le[1], 1)]], 'eyeW': round(d * 0.5 * EYE[style], 1),
            'mouth': [round((rm[0] + lm[0]) / 2, 1), round((rm[1] + lm[1]) / 2, 1)], 'mouthW': round(float(np.hypot(lm[0] - rm[0], lm[1] - rm[1])) * (0.8 if style == 's3' else 1), 1),
            'skin': [int(sk[2]), int(sk[1]), int(sk[0])]}


def cutpart(img, part, poly, feather=1.5, ellipse=False):
    X, Y, W, H = part['x'], part['y'], part['w'], part['h']
    m = np.zeros(img.shape[:2], np.uint8)
    if ellipse:
        cv2.ellipse(m, (X + W // 2, Y + H // 2), (int(W * 0.46), int(H * 0.47)), 0, 0, 360, 255, -1)
        m = cv2.GaussianBlur(m, (0, 0), 5)
    else:
        cv2.fillPoly(m, [np.array(poly, np.int32)], 255)
        m = cv2.GaussianBlur(m, (0, 0), feather)
    a = cv2.min(m, img[..., 3])
    return np.dstack([img[Y:Y + H, X:X + W, :3], a[Y:Y + H, X:X + W]])


for char, kind in (('member-c', 'up'), ('member-cd', 'down')):
    rig = json.load(open(P('apps/web/public/rig', char, 'rig.json')))
    spec = json.load(open(P('design/style-ac/rig/spec', f'{char}.json')))
    v = rig['views']['front']
    parts = {p['id']: p for p in v['parts']}
    polys = {p['id']: p['poly'] for p in spec['views']['front']['parts']}
    out = P('apps/web/public/rig', char, 'swaps')
    os.makedirs(out, exist_ok=True)
    for p in ('p1', 'p2', 'p8'):
        for s in ('s2', 's3'):
            img = cv2.imread(P(f'design/style-ac/rig/art/likeness/c-{kind}-{p}-{s}.alpha.png'), cv2.IMREAD_UNCHANGED)
            names = []
            if kind == 'down':
                cv2.imwrite(f'{out}/{p}-{s}-head.webp', cutpart(img, parts['hood'], polys['hood']), [cv2.IMWRITE_WEBP_QUALITY, 92])
                names.append({'view': 'front', 'part': 'hood', 'src': f'swaps/{p}-{s}-head.webp'})
                # the face window shows the same pixels as the head picture: keep it so blink/mouth sit right on top
            fc = cutpart(img, parts['face'], None, ellipse=True)
            cv2.imwrite(f'{out}/{p}-{s}-face.webp', fc, [cv2.IMWRITE_WEBP_QUALITY, 92])
            names.append({'view': 'front', 'part': 'face', 'src': f'swaps/{p}-{s}-face.webp'})
            at = landmarks(img, parts['face']['x'], parts['face']['y'], parts['face']['w'], parts['face']['h'], s)
            json.dump({'parts': names, 'at': {'front': at} if at else {}}, open(f'{out}/{p}-{s}.json', 'w'))
            print(char, p, s, at)
