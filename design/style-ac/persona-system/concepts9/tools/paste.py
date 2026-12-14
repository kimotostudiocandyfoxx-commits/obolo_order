"""concepts9 (client 2026-12-14): can the per-candidate Seedream swap be replaced by pasting ONE painted head in code?
The member's canonical painted head (front / 3/4, from concepts7/6) is warped onto each body's template face by its 5
landmarks, cut to the head inside the hood opening (the hood rim stays on top), lit by the body's own light, feathered,
hands recoloured to the face, paint-matched (concepts6 v4) and run through the concepts7 QA gate. ¥0 per picture.
Run from the repo root:  python3 design/style-ac/persona-system/concepts9/tools/paste.py <out_dir> [set]
"""
import json, os, subprocess, sys
from pathlib import Path
import cv2
import numpy as np

PS = Path('design/style-ac/persona-system')
sys.path.insert(0, str(PS / 'concepts7/tools'))
from geom import best_face, yaw  # noqa: E402
from people import P  # noqa: E402
from pipe import lab, unlab, cheek_mask, skin_of, sface, LIKE_PASS, CHROMA_MAX, YAW_MAX, SKIN_DRIFT_MAX  # noqa: E402

PM = str(PS / 'concepts6/tools/paintmatch.py')
APP = Path('apps/api/assets/persona7')
C7 = PS / 'concepts7'


LAB = {'p3': PS / 'p7app/lab/p3-woman-20s', 'p4': PS / 'p7app/lab/p4-man-20s'}
P.setdefault('p4', dict(g='m', photo='design/style-ac/personas/people/p4-man-20s.jpg', cover=None))


def canon(who, ang):
    for p in ((LAB[who] / f'head-{ang}.jpg') if who in LAB else Path('-'), C7 / f'out/canon/{who}-{ang}.jpg', PS / f'concepts6/out/canon/{who}-{ang}.jpg'):
        if p.exists():
            return str(p)
    if ang == 'f' and (PS / f'concepts5/out/canon/{who}-gpt.jpg').exists():
        return str(PS / f'concepts5/out/canon/{who}-gpt.jpg')
    return None


def body_app(b, pose='stand'):
    j = json.load(open(APP / f'{b}/{pose}.json'))
    im = cv2.imread(str(APP / f'{b}/{pose}.jpg'))
    rd = lambda n: cv2.imread(str(APP / f'{b}/{pose}.{n}.png'), 0)
    return dict(id=f'{b}-{pose}', im=im, box=j['box'], head=j['head'], yaw=j['yaw'], ang=j['angle'],
                skin_t=np.array(j['skin'], np.float32), base=rd('base') > 127, zone=rd('zone') > 127, skin=rd('skin'))


def body_c7(b):
    j = json.load(open(C7 / f'crops/{b}.json'))
    im = cv2.imread(j['src'])
    rd = lambda n: cv2.imread(str(C7 / f'crops/{b}.{n}.png'), 0)
    return dict(id=b, im=im, box=j['box'], head=j['head'], yaw=j['yaw'], ang=j['ang'],
                skin_t=np.array(j['face_skin'], np.float32), base=rd('base') > 127, zone=rd('zone') > 127, skin=rd('skin'))


def pts(f):
    return np.array(f[4:14], np.float32).reshape(5, 2)


def hood_rim(B, f_b):
    """the hood fabric inside the head ellipse: colour close to the hood just outside the ellipse (sampled on the upper
    ring above the brows), away from the template face. That fabric is drawn back OVER the pasted head."""
    im, base = B['im'], B['base']
    L = lab(im)
    ring = (cv2.dilate(base.astype(np.uint8), np.ones((31, 31), np.uint8)) > 0) & ~base
    eye_y = (f_b[5] + f_b[7]) / 2
    yy = np.arange(im.shape[0])[:, None]
    ring &= yy < eye_y + 0.2 * (f_b[3])
    px = L[ring]
    if len(px) < 50:
        return np.zeros(base.shape, bool)
    # two hood colours (outside, lining) by k-means on the ring
    k = 2 if len(px) > 200 else 1
    _, lab_, cen = cv2.kmeans(px.astype(np.float32), k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 0.5), 3, cv2.KMEANS_PP_CENTERS)
    d = np.min(np.stack([np.linalg.norm(L - c, axis=2) for c in cen]), 0)
    face_core = np.zeros(base.shape, np.uint8)
    x, y, w, h = [int(v) for v in f_b[:4]]
    cv2.ellipse(face_core, (x + w // 2, y + h // 2), (int(w * 0.48), int(h * 0.55)), 0, 0, 360, 255, -1)
    rim = base & (d < 14) & (face_core == 0)
    rim = cv2.morphologyEx(rim.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    # keep only fabric connected to the outside ring (the rim comes in from the hood, it is not a dark spot in the hair)
    n, cc, st, _ = cv2.connectedComponentsWithStats(rim)
    out = np.zeros(base.shape, bool)
    touch = cv2.dilate(ring.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    for i in range(1, n):
        c = cc == i
        if (c & touch).any():
            out |= c
    return out


_pa = {}


def person_alpha(cp, flip):
    """the canonical head's figure (face, hair, shoulders) vs its painted backdrop, GrabCut seeded by the face"""
    key = (cp, flip)
    if key not in _pa:
        C = cv2.imread(cp)
        if flip:
            C = cv2.flip(C, 1)
        f = best_face(C)
        h, w = C.shape[:2]
        m = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
        x, y, fw, fh = [int(v) for v in f[:4]]
        cv2.rectangle(m, (max(0, x - fw), max(0, y - int(fh * 0.9))), (min(w, x + 2 * fw), h), cv2.GC_PR_FGD, -1)
        cv2.ellipse(m, (x + fw // 2, y + fh // 2), (int(fw * 0.4), int(fh * 0.45)), 0, 0, 360, cv2.GC_FGD, -1)
        m[:8] = cv2.GC_BGD; m[:, :8] = cv2.GC_BGD; m[:, -8:] = cv2.GC_BGD
        bg, fg = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
        cv2.grabCut(C, m, None, bg, fg, 5, cv2.GC_INIT_WITH_MASK)
        a = np.where((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
        a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
        n, cc, st, _ = cv2.connectedComponentsWithStats(a)
        a = np.where(cc == cc[y + fh // 2, x + fw // 2], 255, 0).astype(np.uint8)
        a[int(y + fh * 1.25):] = 0  # face, hair and neck only: the canon's own shirt never comes along
        _pa[key] = cv2.GaussianBlur(a, (0, 0), 2)
    return _pa[key]


def paste(B, who, ang_pref=None, mirror=None):
    """returns (out_bgr, head_mask, info)"""
    im = B['im']
    H, W = im.shape[:2]
    ang = ang_pref or ('f' if B['ang'] == 'f' else 'r')
    cp = canon(who, ang) or canon(who, 'f' if ang != 'f' else 'r')
    C = cv2.imread(cp)
    f_c = best_face(C)
    f_b = best_face(im, top=0.45)
    # side: flip the head when its turn points the other way from the body's (or when asked)
    flip = mirror if mirror is not None else (abs(B['yaw']) > 0.08 and np.sign(yaw(f_c)) != np.sign(B['yaw']) and abs(yaw(f_c)) > 0.06)
    if flip:
        C = cv2.flip(C, 1)
        f_c = best_face(C)
    # eyes + mouth corners + nose, least squares similarity; anime template eyes sit higher and wider, so weight the
    # eye-to-mouth span (scale) by the mouth/nose more than the template's big eyes
    src, dst = pts(f_c), pts(f_b)
    M, _ = cv2.estimateAffinePartial2D(src, dst, method=cv2.LMEDS)
    sc = np.sqrt(M[0, 0] ** 2 + M[0, 1] ** 2)
    # sanity: the face box sizes must agree within 25 %, else fall back to face-box fit
    s_box = f_b[3] / f_c[3]
    if not (0.75 < sc / s_box < 1.25):
        c_c = np.array([f_c[0] + f_c[2] / 2, f_c[1] + f_c[3] / 2]); c_b = np.array([f_b[0] + f_b[2] / 2, f_b[1] + f_b[3] / 2])
        M = np.array([[s_box, 0, c_b[0] - s_box * c_c[0]], [0, s_box, c_b[1] - s_box * c_c[1]]], np.float32)
    warped = cv2.warpAffine(C, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    # head shape from the canon face box (face + the hair just around it), warped
    hm = np.zeros(C.shape[:2], np.uint8)
    x, y, w, h = f_c[:4]
    cv2.ellipse(hm, (int(x + w / 2), int(y + h * 0.42)), (int(w * 0.78), int(h * 0.88)), 0, 0, 360, 255, -1)
    cv2.rectangle(hm, (int(x + w * 0.22), int(y + h * 0.8)), (int(x + w * 0.78), int(y + h * 1.35)), 255, -1)  # neck
    hm = cv2.warpAffine(hm, M, (W, H), flags=cv2.INTER_LINEAR) > 127
    rim = np.zeros(hm.shape, bool)
    # the member's own head only (face + hair), not the painted backdrop behind it: GrabCut on the canon, once per head
    pa = cv2.warpAffine(person_alpha(cp, flip), M, (W, H), flags=cv2.INTER_LINEAR).astype(np.float32) / 255
    # inside the hood: the head ellipse (base), widened a little at the sides for hair; never beyond the zone
    opening = B['base']
    mask = opening & (pa > 0.5)
    # light: the body's own shading on its template face (low-pass of L around its mean) laid on the member's head,
    # and a little of the body's light colour; the member's own skin tone is kept
    Lb, Lw = lab(im), lab(warped)
    tface = np.zeros((H, W), np.uint8)
    xb, yb, wb, hb = [int(v) for v in f_b[:4]]
    cv2.ellipse(tface, (xb + wb // 2, yb + hb // 2), (int(wb * 0.45), int(hb * 0.5)), 0, 0, 360, 255, -1)
    tf = tface > 0
    shade = cv2.GaussianBlur(Lb[..., 0], (0, 0), wb * 0.18)
    shade = shade - np.median(Lb[..., 0][tf])
    shade = cv2.GaussianBlur(np.where(tf, shade, 0).astype(np.float32), (0, 0), wb * 0.15) / np.maximum(1e-3, cv2.GaussianBlur(tf.astype(np.float32), (0, 0), wb * 0.15))
    Lw2 = Lw.copy()
    Lw2[..., 0] += 0.55 * np.clip(shade, -25, 25)
    # the template skin vs a neutral painted skin tells the body's light colour; a third of it goes onto the head
    neutral_ab = np.array([16.0, 20.0], np.float32)
    cast = (B['skin_t'][1:] - neutral_ab) * 0.33
    Lw2[..., 1:] += cast
    soft = cv2.GaussianBlur(opening.astype(np.float32), (0, 0), 6) * pa
    soft = np.minimum(soft, cv2.GaussianBlur(opening.astype(np.float32), (0, 0), 6))
    # the hood throws a shadow over the top of the head and down the sides (darker toward the rim)
    cx, cy, rx, ry = B['head'][:4]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    top = np.clip((cy - yy) / ry, 0, 1)
    dark = np.clip((r - 0.55) / 0.5, 0, 1) * (0.55 + 0.45 * top)
    Lw2[..., 0] -= 22 * dark * (yy < cy + 0.5 * ry)
    # behind the head inside the opening (where the member has no hair): the hood's dark lining, not the template
    Lfill = Lb.copy(); Lfill[..., 0] *= 0.35; Lfill[..., 1:] *= 0.5
    back = cv2.GaussianBlur(B['base'].astype(np.float32), (0, 0), 6) * (1 - soft)
    back *= (yy < cy + 0.6 * ry)
    base_mix = Lb * (1 - back[..., None]) + Lfill * back[..., None]
    out = unlab(base_mix * (1 - soft[..., None]) + Lw2 * soft[..., None])
    return out, mask, dict(canon=cp, flip=bool(flip), scale=round(float(sc), 3), rim_px=int(rim.sum()))


def skin_hands(out, B):
    """concepts7 step 3: the body's bare skin recoloured to the member's painted face"""
    x0, y0, x1, y1 = B['box']
    f = best_face(out[y0:y1, x0:x1])
    if f is None or B['skin'] is None:
        return out, None
    f = f.copy(); f[0:14:2] += x0; f[1:14:2] += y0
    Lo = lab(out)
    face = skin_of(Lo, cheek_mask(out.shape, f))
    tmpl = B['skin_t']
    skm = cv2.morphologyEx(B['skin'], cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    ff_ = skm.copy(); h_, w_ = ff_.shape
    cv2.floodFill(ff_, np.zeros((h_ + 2, w_ + 2), np.uint8), (0, 0), 255)
    skm = cv2.dilate(skm | cv2.bitwise_not(ff_), np.ones((3, 3), np.uint8)) > 127
    if face is None or not skm.any():
        return out, None
    w = cv2.GaussianBlur(skm.astype(np.float32), (0, 0), 1.5)[..., None]
    rec_L = Lo.copy()
    rec_L[..., 0] = face[0] + (Lo[..., 0] - tmpl[0]) * max(0.5, face[0] / max(5, tmpl[0]))
    rec_L[..., 1:] = face[1:] + 0.15 * (Lo[..., 1:] - tmpl[1:])
    out = unlab(Lo * (1 - w) + rec_L * w)
    hand = skin_of(lab(out), skm)
    return out, {'face': [round(float(v), 1) for v in face], 'hands': None if hand is None else [round(float(v), 1) for v in hand],
                 'chroma': None if hand is None else round(float(np.hypot(*(hand[1:] - face[1:]))), 1)}


_rec = None
_emb = {}


def emb_of(im):
    global _rec
    _rec = _rec or sface()
    f = best_face(im)
    return None if f is None else _rec.feature(_rec.alignCrop(im, f[:15].astype(np.float32)))


def like(photo, img, box):
    if photo not in _emb:
        _emb[photo] = emb_of(cv2.imread(photo))
    x0, y0, x1, y1 = box
    w = x1 - x0
    b = emb_of(img[max(0, y0): min(img.shape[0], y0 + int(w * 1.0)), max(0, x0): x1])
    a = _emb[photo]
    return None if a is None or b is None else float(_rec.match(a, b, cv2.FaceRecognizerSF_FR_COSINE))


def line_for(who, cp):
    a = emb_of(cv2.imread(P[who]['photo'])); c = emb_of(cv2.imread(cp))
    cs = float(_rec.match(a, c, cv2.FaceRecognizerSF_FR_COSINE)) if a is not None and c is not None else 0.6
    return min(LIKE_PASS, 0.85 * cs)


def seam(out, body, mask):
    """how visible the paste edge is: mean colour step across the mask border, outside the hood rim (lower = smoother)"""
    m = mask.astype(np.uint8)
    edge = (cv2.dilate(m, np.ones((7, 7), np.uint8)) > 0) & ~(cv2.erode(m, np.ones((7, 7), np.uint8)) > 0)
    g = cv2.Laplacian(cv2.cvtColor(out, cv2.COLOR_BGR2GRAY).astype(np.float32), cv2.CV_32F, ksize=3)
    gb = cv2.Laplacian(cv2.cvtColor(body, cv2.COLOR_BGR2GRAY).astype(np.float32), cv2.CV_32F, ksize=3)
    return round(float(np.abs(g[edge]).mean() - np.abs(gb[edge]).mean()), 2)


def qa(fin, B, who, cp, skin_q):
    x0, y0, x1, y1 = B['box']
    lk = like(P[who]['photo'], fin, B['box'])
    ff = best_face(fin[y0:y1, x0:x1])
    face_ok = ff is not None and ff[14] > 0.7 and ff[5] < ff[9] < ff[11]
    yw = None if ff is None else yaw(ff)
    line = line_for(who, cp)
    q = {'like': lk and round(lk, 3), 'line': round(line, 3), 'yaw': yw and round(yw, 3), 'body_yaw': round(B['yaw'], 3),
         'face_ok': bool(face_ok), 'skin': skin_q}
    fails = []
    if lk is None or lk < line: fails.append('like')
    if not face_ok: fails.append('face')
    if yw is None or abs(yw - B['yaw']) > YAW_MAX: fails.append('pose')
    if skin_q and skin_q['chroma'] is not None and skin_q['chroma'] > CHROMA_MAX: fails.append('skin')
    ph = cv2.imread(P[who]['photo']); pf = best_face(ph)
    if skin_q and pf is not None:
        pl = float(skin_of(lab(ph), cheek_mask(ph.shape, pf))[0])
        q['tone'] = round(skin_q['face'][0] - pl, 1)
        if abs(q['tone']) > SKIN_DRIFT_MAX + 5: fails.append('tone')
    q['fails'] = fails; q['pass'] = not fails
    return q


def run_one(B, who, out_dir, tag='', **kw):
    out, mask, info = paste(B, who, **kw)
    out, skin_q = skin_hands(out, B)
    stem = f"{B['id']}-{who}{tag}"
    out_dir.mkdir(parents=True, exist_ok=True)
    raw = out_dir / f'{stem}.raw.png'; hm = out_dir / f'{stem}.hm.png'; fin_p = out_dir / f'{stem}.jpg'
    cv2.imwrite(str(raw), out); cv2.imwrite(str(hm), mask.astype(np.uint8) * 255)
    r = subprocess.run([sys.executable, PM, str(raw), str(hm), str(out_dir / f'{stem}.pm.png'), 'v4'], capture_output=True)
    fin = cv2.imread(str(out_dir / f'{stem}.pm.png')) if r.returncode == 0 else out  # paint-match needs a face it can find
    if r.returncode != 0:
        cv2.imwrite(str(out_dir / f'{stem}.pm.png'), out)
    cv2.imwrite(str(fin_p), fin, [cv2.IMWRITE_JPEG_QUALITY, 90])
    for p in (raw, hm, out_dir / f'{stem}.pm.png'):
        p.unlink(missing_ok=True)
    q = qa(fin, B, who, info['canon'], skin_q)
    q.update(info); q['seam'] = seam(fin, B['im'], mask)
    print(stem, 'PASS' if q['pass'] else 'FAIL ' + ','.join(q['fails']), q['like'], q.get('tone'), info['flip'], flush=True)
    return stem, q


if __name__ == '__main__':
    out_dir = Path(sys.argv[1]); out_dir.mkdir(parents=True, exist_ok=True)
    which = sys.argv[2] if len(sys.argv) > 2 else 'all'
    res = json.load(open(out_dir / 'qa.json')) if (out_dir / 'qa.json').exists() else {}
    if which in ('all', 'c7'):
        # apples to apples with the concepts7 swaps (same bodies, same people)
        for b, people in {'c03-f-hairless': ['q1', 'q2', 'q7', 'q10', 'p3', 'p5'], 'c04-m-front': ['q3', 'q5', 'q6', 'q8', 'q9', 'p2'],
                          'c09-f-hairless': ['q1', 'q2', 'q7', 'p3'], 'c04-m-hairless': ['q3', 'q6', 'q8', 'q9']}.items():
            B = body_c7(b)
            for who in people:
                k, q = run_one(B, who, out_dir / 'c7'); res['c7/' + k] = q
    if which in ('all', 'app'):
        women, men = ['p3', 'q2', 'q7'], ['p4', 'q3', 'q9']
        for b in sorted(os.listdir(APP)):
            B = body_app(b)
            for who in (women if b.endswith('-f') else men):
                k, q = run_one(B, who, out_dir / 'app'); res['app/' + k] = q
    json.dump(res, open(out_dir / 'qa.json', 'w'), indent=1)
