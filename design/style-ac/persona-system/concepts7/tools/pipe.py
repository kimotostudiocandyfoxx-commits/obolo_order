"""Persona v7 pipeline (client 2026-12-13: anyone in the world fits). Run from the repo root.
  prep            — measure each body once (auto geometry, crop box, zones, skin mask) → crops/<body>.*
  compose [glob]  — every swap in out/swap: adaptive paste (head + wherever the member's own hair really falls), skin
                    recolour (hands, wrists, any bare skin) to the member's face, paint-match on the head, QA gate
                    → final/<id>.jpg, qa.json
Per body (ours, once): geometry, zones, skin mask. Per member: the canonical heads. Per persona picture: one swap."""
import json, os, subprocess, sys
from pathlib import Path
import cv2
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from geom import best_face, head_from_face, yaw  # noqa: E402
from people import P  # noqa: E402

C7 = Path('design/style-ac/persona-system/concepts7')
C6 = Path('design/style-ac/persona-system/concepts6')
PM = str(C6 / 'tools/paintmatch.py')
MODELS = os.environ.get('FACE_MODELS', '/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/p7/models')
BODIES = {
    'c09-f-hairless': dict(src=C6 / 'out/body/c09-f-hairless.jpg', g='f', ang='r', kind='hood', hands=[(40, 360, 260, 540), (600, 660, 740, 820)]),
    'c03-f-hairless': dict(src=C6 / 'out/body/c03-f-hairless.jpg', g='f', ang='f', kind='hood', hands=[(90, 390, 270, 540), (600, 600, 760, 840)]),
    'c04-m-hairless': dict(src=C6 / 'out/body/c04-m-hairless.jpg', g='m', ang='r', kind='hood', hands=[(60, 400, 300, 580), (270, 620, 420, 780)]),
    'c04-m-front': dict(src=C6 / 'out/body/c04-m-front.jpg', g='m', ang='f', kind='hood', hands=[(150, 430, 320, 570), (620, 660, 760, 820)]),
    'h1-f': dict(src=C7 / 'out/body/h1-f.jpg', g='f', ang='r', kind='bare', hands=[(40, 400, 220, 520), (620, 650, 720, 800)]),
    'h1-m': dict(src=C7 / 'out/body/h1-m.jpg', g='m', ang='r', kind='bare', hands=[(60, 410, 230, 540), (670, 650, 780, 790)]),
}
OUT_SIZE = {'hood': (1024, 1536), 'bare': (1024, 1536)}
LIKE_PASS, LEAK_MAX, CUT_MAX, CHROMA_MAX, YAW_MAX = 0.48, 0.35, 0.08, 9.0, 0.22
SKIN_DRIFT_MAX = 10.0
# each body's light darkens or lightens every face by about the same amount (measured once per body on the 16 test
# people: median of painted-face L minus photo L) — the tone check is relative to it
SKIN_SHIFT = {'c09-f-hairless': -7.4, 'c03-f-hairless': -6.7, 'c04-m-hairless': -3.9, 'c04-m-front': 0.0, 'h1-f': -11.0, 'h1-m': -11.8}


def lab(bgr):
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2Lab).astype(np.float32) * np.array([100 / 255, 1, 1], np.float32) - np.array([0, 128, 128], np.float32)


def unlab(L):
    x = (L + np.array([0, 128, 128], np.float32)) / np.array([100 / 255, 1, 1], np.float32)
    return cv2.cvtColor(np.clip(x, 0, 255).astype(np.uint8), cv2.COLOR_Lab2BGR)


def cheek_mask(shape, f):
    """the two cheeks and the chin (between the eye and mouth landmarks), avoiding eyes, brows, lips and hair"""
    m = np.zeros(shape[:2], np.uint8)
    rex, rey, lex, ley, nx, ny, rmx, rmy, lmx, lmy = f[4:14]
    ed = np.hypot(lex - rex, ley - rey)
    r = max(3, int(ed * 0.16))
    for (ex, ey), (mx, my) in (((rex, rey), (rmx, rmy)), ((lex, ley), (lmx, lmy))):
        # upper cheek only (beards and moustaches never reach it; under-eye shadow is excluded by the percentile cut)
        cv2.circle(m, (int((ex * 0.5 + mx * 0.5)), int((ey * 0.55 + my * 0.45))), r, 255, -1)
    return m > 0


def skin_of(L, sel):
    """robust skin colour: the middle 20–80 % in lightness (no highlights, no shadows)"""
    px = L[sel]
    if len(px) < 20:
        return None
    lo, hi = np.percentile(px[:, 0], [20, 80])
    px = px[(px[:, 0] >= lo) & (px[:, 0] <= hi)]
    return np.median(px, 0)


def ellipse_mask(shape, cx, cy, rx, ry):
    m = np.zeros(shape[:2], np.uint8)
    cv2.ellipse(m, (int(cx), int(cy)), (int(rx), int(ry)), 0, 0, 360, 255, -1)
    return m


def prep():
    (C7 / 'crops').mkdir(exist_ok=True)
    for b, cfg in BODIES.items():
        if not Path(cfg['src']).exists():
            print('skip (not painted yet)', b)
            continue
        im = cv2.imread(str(cfg['src']))
        H, W = im.shape[:2]
        f = best_face(im, top=0.45)
        cx, cy, rx, ry, nw, nb = head_from_face(f)
        if cfg['kind'] == 'hood':
            cw = int(rx * 4.8); ch = int(cw * 1.5); x0 = cx - cw // 2; y0 = cy - int(rx * 2.0)
        else:
            cw = int(rx * 6.8); ch = int(cw * 1.5); x0 = cx - cw // 2; y0 = cy - int(rx * 3.0)
        x0 = max(0, min(W - cw, x0)); y0 = max(0, min(H - ch, y0))
        ow, oh = OUT_SIZE[cfg['kind']]
        cv2.imwrite(str(C7 / f'crops/{b}.png'), cv2.resize(im[y0:y0 + ch, x0:x0 + cw], (ow, oh), interpolation=cv2.INTER_LANCZOS4))
        base = ellipse_mask(im.shape, cx, cy, rx * 1.12, ry * 1.1)
        cv2.rectangle(base, (cx - nw, int(cy + 0.6 * ry)), (cx + nw, nb), 255, -1)
        zone = base.copy()
        if cfg['kind'] == 'hood':  # inside the hood opening and down the chest, where long hair can fall forward
            cv2.rectangle(zone, (int(cx - 2.0 * rx), int(cy + 0.3 * ry)), (int(cx + 2.0 * rx), int(cy + 8.0 * ry)), 255, -1)
        else:  # all around the head (volume: afros, buns) and over the shoulders and upper back
            zone |= ellipse_mask(im.shape, cx, cy - 0.4 * ry, rx * 2.6, ry * 2.4)
            cv2.rectangle(zone, (int(cx - 3.0 * rx), int(cy + 0.5 * ry)), (int(cx + 3.0 * rx), int(cy + 8.0 * ry)), 255, -1)
        crop_rect = np.zeros_like(zone); crop_rect[y0:y0 + ch, x0:x0 + cw] = 255
        zone &= crop_rect
        cv2.imwrite(str(C7 / f'crops/{b}.base.png'), base)
        cv2.imwrite(str(C7 / f'crops/{b}.zone.png'), zone)
        # the body's bare skin (hands, wrists, collarbones…): inside the figure's silhouette (rembg, once per body), close
        # in chroma and lightness to the template face's skin, outside the head; small/huge blobs dropped
        L = lab(im)
        face_skin = skin_of(L, cheek_mask(im.shape, f))
        sil = silhouette(cfg['src']) > 128
        sil = cv2.erode(sil.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        dab = np.hypot(L[..., 1] - face_skin[1], L[..., 2] - face_skin[2])
        dl = L[..., 0] - face_skin[0]
        dl = np.where(dl > 0, dl * 0.6, -dl)  # lit palms run brighter than the template face
        keep = hand_mask(im, L, face_skin, sil, base, cfg.get('hands', []))
        for (x0b, y0b, x1b, y1b) in cfg.get('bare_skin', []):  # collarbones / open neckline: colour only, inside the figure
            sub = L[y0b:y1b, x0b:x1b]
            ok = (np.hypot(sub[..., 1] - face_skin[1], sub[..., 2] - face_skin[2]) < 16) & (np.abs(sub[..., 0] - face_skin[0]) < 55)
            ok &= sil[y0b:y1b, x0b:x1b] & (cv2.dilate(base, np.ones((9, 9), np.uint8))[y0b:y1b, x0b:x1b] == 0)
            keep[y0b:y1b, x0b:x1b] |= cv2.morphologyEx(ok.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) * 255
        cv2.imwrite(str(C7 / f'crops/{b}.skin.png'), keep)
        json.dump({'box': [int(x0), int(y0), int(x0 + cw), int(y0 + ch)], 'head': [cx, cy, rx, ry, nw, nb],
                   'yaw': yaw(f), 'face_skin': [float(v) for v in face_skin], 'kind': cfg['kind'], 'ang': cfg['ang'],
                   'g': cfg['g'], 'src': str(cfg['src']), 'skin_px': int((keep > 0).sum())},
                  open(C7 / f'crops/{b}.json', 'w'), indent=1)
        print('prep', b, (cx, cy, rx, ry), 'yaw', round(yaw(f), 3), 'skin px', int((keep > 0).sum()))


_sess = None


def hand_mask(im, L, fs, sil, base, boxes):
    """bare skin inside our authored boxes (hands, collarbones; drawn once per body): the salient object of a tight crop
    (rembg isnet on the box, scaled up — separates a lit palm from a warm sky), kept where the colour is skin-like
    (drops a sleeve cuff), the biggest blob per box"""
    global _sess
    from rembg import remove, new_session
    from PIL import Image
    _sess = _sess or new_session('isnet-general-use')
    out = np.zeros(im.shape[:2], np.uint8)
    away = cv2.dilate(base, np.ones((25, 25), np.uint8)) == 0
    for (x0, y0, x1, y1) in boxes:
        cr = Image.fromarray(cv2.cvtColor(im[y0:y1, x0:x1], cv2.COLOR_BGR2RGB)).resize(((x1 - x0) * 2, (y1 - y0) * 2))
        m = np.array(remove(cr, session=_sess, only_mask=True).convert('L').resize((x1 - x0, y1 - y0))) > 128
        sub = L[y0:y1, x0:x1]
        skinlike = (np.hypot(sub[..., 1] - fs[1], sub[..., 2] - fs[2]) < 20) & (np.abs(sub[..., 0] - fs[0]) < 50)
        m = (m & skinlike & away[y0:y1, x0:x1]).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        n, lab_, st, _ = cv2.connectedComponentsWithStats(m)
        if n > 1:
            m = (lab_ == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
            out[y0:y1, x0:x1] |= m * 255
    return out


def silhouette(src):
    """the figure's alpha (rembg isnet), cached next to the crops"""
    global _sess
    p = C7 / f'crops/{Path(src).stem}.sil.png'
    if not p.exists():
        from rembg import remove, new_session
        from PIL import Image
        _sess = _sess or new_session('isnet-general-use')
        remove(Image.open(src), session=_sess, only_mask=True).save(p)
    return cv2.imread(str(p), 0)


def sface():
    return cv2.FaceRecognizerSF.create(f'{MODELS}/face_recognition_sface_2021dec.onnx', '')


def like(rec, photo, img, box):
    from geom import best_face as bf
    def emb(im):
        f = bf(im)
        return None if f is None else rec.feature(rec.alignCrop(im, f[:15].astype(np.float32)))
    x0, y0, x1, y1 = box
    w = x1 - x0
    cr = img[max(0, y0): min(img.shape[0], y0 + int(w * 1.0)), max(0, x0): x1]
    a, b = emb(cv2.imread(photo)), emb(cr)
    return None if a is None or b is None else float(rec.match(a, b, cv2.FaceRecognizerSF_FR_COSINE))


_lines = {}


def like_line(rec, who, ang):
    """pass line for this member: 0.48, or 85 % of how well their own painted canonical head scores against their photo
    if that is lower (SFace scores paintings of darker-skinned faces lower — the line must not be unfair to them)"""
    key = (who, ang)
    if key not in _lines:
        sys.path.insert(0, str(C7 / 'tools'))
        from build import canon_path
        a = cv2.imread(P[who]['photo']); c = cv2.imread(canon_path(who, ang))
        def emb(im):
            f = best_face(im)
            return None if f is None else rec.feature(rec.alignCrop(im, f[:15].astype(np.float32)))
        ea, ec = emb(a), emb(c)
        cs = float(rec.match(ea, ec, cv2.FaceRecognizerSF_FR_COSINE)) if ea is not None and ec is not None else 0.6
        _lines[key] = min(LIKE_PASS, 0.85 * cs)
    return _lines[key]


def compose(pat='*'):
    (C7 / 'final').mkdir(exist_ok=True)
    rec = sface()
    qa = json.load(open(C7 / 'qa.json')) if (C7 / 'qa.json').exists() else {}
    for sw in sorted((C7 / 'out/swap').glob(f'{pat}.jpg')):
        stem = sw.stem
        b = next(k for k in BODIES if stem.startswith(k + '-'))
        who = stem[len(b) + 1:].split('-')[0]
        g = json.load(open(C7 / f'crops/{b}.json'))
        body = cv2.imread(g['src'])
        x0, y0, x1, y1 = g['box']
        cx, cy, rx, ry, nw, nb = g['head']
        sw_img = cv2.resize(cv2.imread(str(sw)), (x1 - x0, y1 - y0), interpolation=cv2.INTER_LANCZOS4)
        full = body.copy(); full[y0:y1, x0:x1] = sw_img
        base = cv2.imread(str(C7 / f'crops/{b}.base.png'), 0) > 127
        zone = cv2.imread(str(C7 / f'crops/{b}.zone.png'), 0) > 127
        crop = np.zeros(base.shape, bool); crop[y0:y1, x0:x1] = True
        # 1. tone-align the swap to the body on the untouched ring (crop minus zone), per Lab channel
        Lb, Ls = lab(body), lab(full)
        Ls_raw = Ls.copy()  # pasted as painted: the alignment below is only for finding what changed (it lightened dark faces)
        ring = crop & ~cv2.dilate(zone.astype(np.uint8), np.ones((15, 15), np.uint8)).astype(bool)
        if ring.sum() > 500:
            for c in range(3):
                ms, ss = Ls[..., c][ring].mean(), Ls[..., c][ring].std() + 1e-3
                mb, sb = Lb[..., c][ring].mean(), Lb[..., c][ring].std() + 1e-3
                Ls[..., c] = np.where(crop, (Ls[..., c] - ms) * (sb / ss) + mb, Ls[..., c])
        # 2. adaptive paste mask: the head always, plus every zone pixel where the swap really painted something new
        d = np.linalg.norm(Ls - Lb, axis=2)
        ch = (zone & (d > 18)).astype(np.uint8) * 255
        ch = cv2.morphologyEx(ch, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        ch = cv2.morphologyEx(ch, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
        n, lab_, st, _ = cv2.connectedComponentsWithStats(ch)
        seed = cv2.dilate(base.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
        keep = base.copy()
        for i in range(1, n):
            comp = lab_ == i
            if (comp & seed).any() and st[i, cv2.CC_STAT_AREA] > 60:
                keep |= comp
        keep &= zone | base
        soft_extra = None
        if g['kind'] == 'bare':
            # hoodless: everything of the swapped figure inside the zone (hair over the sky keeps its soft edges, the
            # shoulders and neckline come with the member's own skin) — rembg alpha of the swap crop
            from rembg import remove, new_session
            from PIL import Image
            global _sess
            _sess = _sess or new_session('isnet-general-use')
            a = np.array(remove(Image.fromarray(cv2.cvtColor(sw_img, cv2.COLOR_BGR2RGB)), session=_sess, only_mask=True).convert('L')).astype(np.float32) / 255
            fig = np.zeros(base.shape, np.float32); fig[y0:y1, x0:x1] = a
            zsoft = cv2.GaussianBlur(zone.astype(np.float32), (0, 0), 12)  # fade out toward the zone edge (garment seam)
            soft_extra = np.maximum(fig * zsoft, cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 3))
        # hair that reaches the zone edge (or the crop edge) would be cut off there → the 'cut' check
        zc = zone & crop  # the crop's own bottom edge counts as an edge too (hair running out of the picture we painted)
        edge = (cv2.dilate(zc.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) & ~(cv2.erode(zc.astype(np.uint8), np.ones((5, 5), np.uint8), borderValue=0) > 0)
        cut = float((keep & edge & ~base).sum() / max(1, (edge & ~base).sum()))
        # hood leak: changes just outside the zone (the swap tried to paint beyond it: across the hood rim, the shoulders)
        out_band = (cv2.dilate(zone.astype(np.uint8), np.ones((29, 29), np.uint8)) > 0) & ~zone & crop
        leak = float((d[out_band] > 28).mean()) if out_band.any() else 0.0
        soft = (soft_extra if soft_extra is not None else cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 3))[..., None]
        if soft_extra is not None:
            keep = keep | (soft_extra > 0.5)
        out = unlab(Lb * (1 - soft) + Ls_raw * soft)
        # 3. skin: the body's bare skin recoloured to the member's face (lightness scaled, chroma shifted) — shading kept
        f = best_face(out[y0:y1, x0:x1])
        skin_q = None
        if f is not None:
            f = f.copy(); f[0:14:2] += x0; f[1:14:2] += y0
            Lo = lab(out)
            face = skin_of(Lo, cheek_mask(out.shape, f))
            tmpl = np.array(g['face_skin'], np.float32)
            skm = cv2.imread(str(C7 / f'crops/{b}.skin.png'), 0)
            skm = cv2.morphologyEx(skm, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))  # small lit specks (finger gaps stay open)
            ff_ = skm.copy(); h_, w_ = ff_.shape
            cv2.floodFill(ff_, np.zeros((h_ + 2, w_ + 2), np.uint8), (0, 0), 255)
            skm = cv2.dilate(skm | cv2.bitwise_not(ff_), np.ones((3, 3), np.uint8)) > 127  # holes filled, 1 px past the edge
            if face is not None and skm.any():
                w = cv2.GaussianBlur(skm.astype(np.float32), (0, 0), 1.5)[..., None]
                rec_L = Lo.copy()
                # the hand's own shading kept around the member's skin lightness (very dark skin keeps its form: the
                # painted light/shadow range is scaled no lower than half)
                rec_L[..., 0] = face[0] + (Lo[..., 0] - tmpl[0]) * max(0.5, face[0] / max(5, tmpl[0]))
                rec_L[..., 1:] = face[1:] + 0.15 * (Lo[..., 1:] - tmpl[1:])  # the face's own hue and chroma, a little of the painted variation kept
                out = unlab(Lo * (1 - w) + rec_L * w)
                hand = skin_of(lab(out), skm)
                skin_q = {'face': [round(float(v), 1) for v in face], 'hands': None if hand is None else [round(float(v), 1) for v in hand],
                          'chroma': None if hand is None else round(float(np.hypot(*(hand[1:] - face[1:]))), 1)}
        raw = C7 / f'final/{stem}.raw.jpg'
        cv2.imwrite(str(raw), out, [cv2.IMWRITE_JPEG_QUALITY, 92])
        # 4. paint-match on the head only
        tmp = C7 / f'final/{stem}.pm.png'
        hm = C7 / f'final/{stem}.hm.png'
        cv2.imwrite(str(hm), (base * 255).astype(np.uint8))
        photo = P[who]['photo']
        like_raw = like(rec, photo, out, (x0, y0, x1, y1))
        pm = 'v4'
        subprocess.run([sys.executable, PM, str(raw), str(hm), str(tmp), 'v4'], check=True, capture_output=True)
        fin = cv2.imread(str(tmp))
        lk = like(rec, photo, fin, (x0, y0, x1, y1))
        if lk is not None and like_raw is not None and lk < LIKE_PASS <= like_raw:
            subprocess.run([sys.executable, PM, str(raw), str(hm), str(tmp), 'v4l'], check=True, capture_output=True)
            fin = cv2.imread(str(tmp)); lk = like(rec, photo, fin, (x0, y0, x1, y1)); pm = 'v4l'
        cv2.imwrite(str(C7 / f'final/{stem}.jpg'), fin, [cv2.IMWRITE_JPEG_QUALITY, 90])
        tmp.unlink(); hm.unlink()
        # 5. QA gate
        ff = best_face(fin[y0:y1, x0:x1])
        faces_ok = ff is not None and ff[14] > 0.7 and ff[5] < ff[9] < ff[11]  # eyes above the nose above the mouth
        yw = None if ff is None else yaw(ff)
        cover = P[who]['cover']
        q = {'like_raw': like_raw and round(like_raw, 3), 'like': lk and round(lk, 3), 'pm': pm, 'leak': round(leak, 3),
             'cut': round(cut, 3), 'yaw': yw and round(yw, 3), 'body_yaw': round(g['yaw'], 3), 'face_ok': bool(faces_ok),
             'skin': skin_q, 'cover': cover}
        fails = []
        line = like_line(rec, who, g['ang'])
        q['like_line'] = round(line, 3)
        if lk is None or lk < line: fails.append('like')
        if leak > LEAK_MAX: fails.append('leak')
        if cut > CUT_MAX: fails.append('cut')
        if not faces_ok: fails.append('face')
        if yw is None or abs(yw - g['yaw']) > YAW_MAX: fails.append('pose')
        if skin_q and skin_q['chroma'] is not None and skin_q['chroma'] > CHROMA_MAX: fails.append('skin')
        # skin tone drift: the painted face must stay as dark / as fair as the photo (the painting's light shifts every
        # face by about the same amount: SKIN_SHIFT, measured on the 16 test people)
        ph = cv2.imread(photo); pf = best_face(ph)
        if skin_q and pf is not None:
            pl = float(skin_of(lab(ph), cheek_mask(ph.shape, pf))[0])
            q['skin_raw'] = round(skin_q['face'][0] - pl, 1)
            q['skin_drift'] = round(q['skin_raw'] - SKIN_SHIFT.get(b, -5.0), 1)
            if abs(q['skin_drift']) > SKIN_DRIFT_MAX: fails.append('tone')
        q['fails'] = fails; q['pass'] = not fails
        qa[stem] = q
        print(stem, 'PASS' if not fails else 'FAIL ' + ','.join(fails), {k: q[k] for k in ('like', 'leak', 'cut', 'yaw', 'body_yaw')}, skin_q and skin_q['chroma'])
    json.dump(qa, open(C7 / 'qa.json', 'w'), indent=1)


def requalify():
    """re-run the QA rules on stored measurements (no repaint, no recompose)"""
    qa = json.load(open(C7 / 'qa.json'))
    for stem, q in qa.items():
        b = next(k for k in BODIES if stem.startswith(k + '-'))
        if 'skin_drift' in q and 'skin_raw' not in q:
            q['skin_raw'] = round(q['skin_drift'] - 2.0, 1)  # stored with the old flat -2 shift
        if 'skin_raw' in q:
            q['skin_drift'] = round(q['skin_raw'] - SKIN_SHIFT[b], 1)
        f = [x for x in q['fails'] if x != 'tone']
        if 'skin_drift' in q and abs(q['skin_drift']) > SKIN_DRIFT_MAX:
            f.append('tone')
        q['fails'], q['pass'] = f, not f
    json.dump(qa, open(C7 / 'qa.json', 'w'), indent=1)


if __name__ == '__main__':
    if sys.argv[1] == 'requalify':
        requalify(); sys.exit()
    {'prep': lambda: prep(), 'compose': lambda: compose(sys.argv[2] if len(sys.argv) > 2 else '*')}[sys.argv[1]]()
