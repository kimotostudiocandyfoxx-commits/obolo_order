"""Member look 4.3 — a member's face, per view (client 2026-12-14: ② 似顔絵デフォルメ).

  python3 faces43.py sheet               → src/heads.png + src/heads-mask.png + src/heads.json (front / 3/4 / side heads of
                                           the shared body side by side, the face windows white in the mask). ONE painting
                                           per member edits all three faces at once, so they match each other.
  python3 faces43.py paste <id> [...]    → from art/face-<id>.alpha.png: each view's face window part
                                           (public/rig/member-43/faces/<id>/<view>.webp, same box as the body's `face`
                                           part), then the fit: landmarks + every eyelid / viseme / expression state drawn
                                           from them (faces/<id>/<view>-states.webp + faces/<id>.json), QA, retries noted.
The fit's limits and checks are facefit.py's; a view that fails twice is marked `fallback` (the app then shows a closed
smile and a simple blink there).
"""
import json, math, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import facefit  # noqa: E402

ROOT = HERE.parents[4]
RIG = ROOT / 'apps/web/public/rig/member-43'
SRC = HERE.parent / 'src'
ART = HERE.parent / 'art'
VIEWS = ['front', 'q3', 'side']
CELL = 512


def rgba(p):
    return cv2.cvtColor(cv2.imread(str(p), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA)


def view_image(rig, vid):
    """the view's painted head (hood + face) at view size"""
    v = rig['views'][vid]
    can = np.zeros((v['h'], v['w'], 4), np.uint8)
    for p in sorted(v['parts'], key=lambda p: p['z']):
        if p['id'] not in ('hood', 'face'):
            continue
        im = rgba(RIG / p['src'])
        x, y = p['x'], p['y']
        h, w = im.shape[:2]
        a = im[..., 3:].astype(np.float32) / 255
        dst = can[y:y + h, x:x + w].astype(np.float32)
        dst[..., :3] = dst[..., :3] * (1 - a) + im[..., :3] * a
        dst[..., 3:] = np.maximum(dst[..., 3:], im[..., 3:])
        can[y:y + h, x:x + w] = dst.astype(np.uint8)
    return can


def sheet():
    rig = json.load(open(RIG / 'rig.json'))
    S = np.zeros((1024, 1536, 4), np.uint8)
    S[..., :3] = (214, 206, 196)
    S[..., 3] = 255
    M = np.zeros((1024, 1536, 3), np.uint8)
    place = {}
    for i, vid in enumerate(VIEWS):
        fit = json.load(open(SRC / f'fit-{vid}.json'))
        img = view_image(rig, vid)
        ov = np.array(fit['oval'])
        cx, cy = ov[:, 0].mean(), ov[:, 1].mean()
        side = fit['fw'] * 2.3
        x0, y0 = int(cx - side / 2), int(cy - side * 0.48)
        crop = np.zeros((int(side), int(side), 4), np.uint8)
        sx0, sy0 = max(0, x0), max(0, y0)
        sx1, sy1 = min(img.shape[1], x0 + int(side)), min(img.shape[0], y0 + int(side))
        crop[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = img[sy0:sy1, sx0:sx1]
        k = (CELL - 24) / side
        c = cv2.resize(crop, (CELL - 24, CELL - 24), interpolation=cv2.INTER_CUBIC)
        ox, oy = i * CELL + 12, 1024 // 2 - (CELL - 24) // 2
        a = c[..., 3:].astype(np.float32) / 255
        S[oy:oy + c.shape[0], ox:ox + c.shape[1], :3] = (S[oy:oy + c.shape[0], ox:ox + c.shape[1], :3] * (1 - a) + c[..., :3] * a).astype(np.uint8)
        fm = np.zeros((1024, 1536), np.uint8)
        pts = ((ov - [x0, y0]) * k + [ox, oy]).astype(np.int32)
        cv2.fillPoly(fm, [pts], 255)
        # round 2 (2026-12-14): the editable area is the rig's whole face WINDOW (its face part's alpha), not just the
        # landmark oval — on the 3/4 view the oval cuts off the far eye and cheek, which then stayed the shared body's
        fp = next((p for p in rig['views'][vid]['parts'] if p['id'] == 'face'), None)
        if fp is not None:
            fa = rgba(RIG / fp['src'])[..., 3]
            win = np.zeros(img.shape[:2], np.uint8)
            win[fp['y']:fp['y'] + fa.shape[0], fp['x']:fp['x'] + fa.shape[1]] = (fa > 60).astype(np.uint8) * 255
            wc = np.zeros((int(side), int(side)), np.uint8)
            wc[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = win[sy0:sy1, sx0:sx1]
            wc = cv2.resize(wc, (CELL - 24, CELL - 24), interpolation=cv2.INTER_NEAREST)
            fm[oy:oy + wc.shape[0], ox:ox + wc.shape[1]] |= wc
        fm = cv2.dilate(fm, np.ones((int(fit['fw'] * k * 0.05) | 1,) * 2, np.uint8))
        M[fm > 0] = 255
        place[vid] = dict(x0=x0, y0=y0, k=k, ox=ox, oy=oy)
    cv2.imwrite(str(SRC / 'heads.png'), cv2.cvtColor(S, cv2.COLOR_RGBA2BGRA))
    cv2.imwrite(str(SRC / 'heads-mask.png'), M)
    json.dump(place, open(SRC / 'heads.json', 'w'))
    print('sheet', SRC / 'heads.png')


def states_atlas(rgb, g, vbox):
    """every state's mouth and eye crops (view px boxes `mouth`, `eyes`) in one atlas; returns (atlas RGBA, meta, qa)"""
    st = facefit.states(g)
    H, W = rgb.shape[:2]
    # the two fixed boxes: the union of every state's changed region (+ a small margin)
    mb, eb = None, None
    imgs = {}
    for n, s in st.items():
        img, boxes = facefit.draw_state(rgb, g, s['vis'], s.get('eyes', 'open'), s.get('blink', 0))
        imgs[n] = img
        for b in boxes:
            is_eye = b[1] < g['noseBase'][1] - 2
            cur = eb if is_eye else mb
            nb = b if cur is None else (min(cur[0], b[0]), min(cur[1], b[1]), max(cur[2], b[2]), max(cur[3], b[3]))
            if is_eye:
                eb = nb
            else:
                mb = nb
    # round 2 (2026-12-14): every mouth cell covers the SAME area — the union of all states' tight mouth masks — fully,
    # so the app can lay one shape over another (and fade the next one in) without the painted lips ghosting through,
    # and nothing outside the mouth ever changes
    union = np.zeros((H, W), np.float32)
    for n, s_ in st.items():
        vis = s_['vis']
        if vis != facefit.VISEMES['rest']:
            union = np.maximum(union, facefit.mouth_mask(g, facefit._mouth_target(g, vis), W, H)[..., 0])
    clamp = lambda b: (max(0, int(b[0]) - 3), max(0, int(b[1]) - 3), min(W, int(b[2]) + 3), min(H, int(b[3]) + 3))
    mb, eb = clamp(mb), clamp(eb)
    mw, mh = mb[2] - mb[0], mb[3] - mb[1]
    ew, eh = eb[2] - eb[0], eb[3] - eb[1]
    names = list(st)
    cols = 4
    cw = max(mw, ew)
    rows = math.ceil(len(names) / cols)
    atlas = np.zeros((rows * (mh + eh + 2), cols * (cw + 2), 4), np.uint8)
    cells = {}
    for i, n in enumerate(names):
        img = imgs[n]
        cx, cy = (i % cols) * (cw + 2), (i // cols) * (mh + eh + 2)
        cell = {}
        diff = np.abs(img.astype(int) - rgb.astype(int)).sum(2)
        for key, b, oy in (('m', mb, 0), ('e', eb, mh)):
            d = diff[b[1]:b[3], b[0]:b[2]]
            if d.max() < 10:
                continue
            # alpha: where the state differs from the painted face, feathered (so a crop never shows a hard box)
            # full cover where the state changed anything (a partial alpha greys the dark mouth over the pink lips)
            if key == 'm':
                a = union[b[1]:b[3], b[0]:b[2]]
            else:
                a = (d > 6).astype(np.float32)
                a = cv2.GaussianBlur(cv2.dilate(a, np.ones((5, 5), np.uint8)), (0, 0), 1.2)
            crop = np.dstack([img[b[1]:b[3], b[0]:b[2]], (np.clip(a, 0, 1) * 255).astype(np.uint8)])
            atlas[cy + oy:cy + oy + crop.shape[0], cx:cx + crop.shape[1]] = crop
            cell[key] = [cx, cy + oy]
        cells[n] = cell
    off = vbox[:2]
    meta = dict(mouth=[mb[0] + off[0], mb[1] + off[1], mw, mh], eyes=[eb[0] + off[0], eb[1] + off[1], ew, eh], cells=cells)
    return atlas, meta


def paste(pid):
    rig = json.load(open(RIG / 'rig.json'))
    place = json.load(open(SRC / 'heads.json'))
    art = rgba(ART / f'face-{pid}.alpha.png') if (ART / f'face-{pid}.alpha.png').exists() else rgba(ART / f'face-{pid}.jpg')
    if art.shape[:2] != (1024, 1536):
        art = cv2.resize(art, (1536, 1024), interpolation=cv2.INTER_CUBIC)
    out = {}
    report = {}
    (RIG / 'faces').mkdir(parents=True, exist_ok=True)
    for vid in VIEWS:
        v = rig['views'][vid]
        fp = next(p for p in v['parts'] if p['id'] == 'face')
        base = rgba(RIG / fp['src'])
        pl = place[vid]
        # the sheet cell back to view px, over the face part's box
        k = pl['k']
        X0, Y0 = fp['x'], fp['y']
        h, w = base.shape[:2]
        xs = (np.arange(w) + X0 - pl['x0']) * k + pl['ox']
        ys = (np.arange(h) + Y0 - pl['y0']) * k + pl['oy']
        mx, my = np.meshgrid(xs.astype(np.float32), ys.astype(np.float32))
        newrgb = cv2.remap(art[..., :3], mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        part = base.copy()
        part[..., :3] = newrgb
        cv2.imwrite(str(RIG / 'faces' / f'{pid}-{vid}.webp'), cv2.cvtColor(part, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 94])
        # the fit on the head as the app shows it (hood + the new face), in view px around the face part
        head = view_image(rig, vid)
        a = part[..., 3:].astype(np.float32) / 255
        reg = head[Y0:Y0 + h, X0:X0 + w].astype(np.float32)
        reg[..., :3] = reg[..., :3] * (1 - a) + part[..., :3] * a
        head[Y0:Y0 + h, X0:X0 + w] = reg.astype(np.uint8)
        pad = int(max(w, h) * 0.6)
        bx0, by0 = max(0, X0 - pad), max(0, Y0 - pad)
        bx1, by1 = min(head.shape[1], X0 + w + pad), min(head.shape[0], Y0 + h + pad)
        rgb = head[by0:by1, bx0:bx1, :3].copy()
        win = np.zeros(rgb.shape[:2], np.uint8)
        win[Y0 - by0:Y0 - by0 + h, X0 - bx0:X0 - bx0 + w] = (part[..., 3] > 128).astype(np.uint8)
        rgb[head[by0:by1, bx0:bx1, 3] < 30] = 40
        if vid == 'side':
            # a profile: no landmarks to fit — the face picture only, no mouth / eyelid states (by design, spec §4)
            report[vid] = dict(ok=True, profile=True)
            continue
        safe_only = False
        try:
            try:
                g = facefit.measure(rgb, eye_tol=0.14 if vid == 'q3' else 0.10)
            except ValueError as e:
                if 'disagree' not in str(e):
                    raise
                # the witnesses disagree: the safe set only (closed smile + blinks), still fitted and checked
                g = facefit.measure(rgb, trust=True)
                g['cross']['disagree'] = str(e)
                safe_only = True
            g['view'] = vid
            g['mask'] = win
            q = facefit.qa(rgb, g)
            ok = all(r['ok'] for r in q.values())
            atlas, meta = states_atlas(rgb, g, (bx0, by0))
            cv2.imwrite(str(RIG / 'faces' / f'{pid}-{vid}-states.webp'), cv2.cvtColor(atlas, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
            meta['src'] = f'faces/{pid}-{vid}-states.webp'
            eyes = [[float(np.mean([p[0] for p in e['up'] + e['lo']])) + bx0, float(np.mean([p[1] for p in e['up'] + e['lo']])) + by0] for e in g['eyes']]
            out[vid] = dict(states=meta, eyes=eyes, mouth=[(g['corners'][0][0] + g['corners'][1][0]) / 2 + bx0, (g['corners'][0][1] + g['corners'][1][1]) / 2 + by0],
                            mouthW=float(np.linalg.norm(np.array(g['corners'][1]) - np.array(g['corners'][0]))), skin=[int(c) for c in g['colours']['skin']])
            report[vid] = dict(ok=ok, cross=g['cross'], fails={n: r for n, r in q.items() if not r['ok']}, worst=dict(
                dx=max(r.get('mouth_dx', 0) for r in q.values()), dy=max(r.get('mouth_dy', 0) for r in q.values())))
            if safe_only:
                ok = all(q[n]['ok'] for n in ('x_smile', 'blink_34', 'blink_67', 'blink_100'))
                report[vid]['ok'] = ok
                report[vid]['safe'] = True
            if not ok or safe_only:
                # fallback: only the safe states (closed smile, the blinks) are kept
                keep = {'x_smile', 'blink_34', 'blink_67', 'blink_100'}
                bad = [n for n in meta['cells'] if n not in keep and (safe_only or not q[n]['ok'])]
                for n in bad:
                    meta['cells'].pop(n, None)
                out[vid]['fallback'] = bad
        except ValueError as e:
            report[vid] = dict(ok=False, why=str(e))
            out[vid] = dict(fallback='all')
    json.dump(out, open(RIG / 'faces' / f'{pid}.json', 'w'), separators=(',', ':'))
    return report


def sheet_down():
    """hood down: the four heads (front / 3/4 / side / back) of member-43d, each cell the head part's (grown) box; the
    mask = the head and room for hair (the box above the shoulders line, minus nothing) — one painting per member gives
    their face AND their own hair from every side"""
    rig = json.load(open(ROOT / 'apps/web/public/rig/member-43d/rig.json'))
    S = np.zeros((1024, 1536, 4), np.uint8)
    S[..., :3] = (214, 206, 196)
    S[..., 3] = 255
    M = np.zeros((1024, 1536, 3), np.uint8)
    place = {}
    for i, vid in enumerate(['front', 'q3', 'side', 'back']):
        v = rig['views'][vid]
        hp = next(p for p in v['parts'] if p['id'] == 'hood')
        im = rgba(ROOT / 'apps/web/public/rig/member-43d' / hp['src'])
        cell = 384
        k = min((cell - 16) / im.shape[1], 900 / im.shape[0])
        c = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
        ox, oy = i * cell + (cell - c.shape[1]) // 2, 1024 // 2 - c.shape[0] // 2
        a = c[..., 3:].astype(np.float32) / 255
        S[oy:oy + c.shape[0], ox:ox + c.shape[1], :3] = (S[oy:oy + c.shape[0], ox:ox + c.shape[1], :3] * (1 - a) + c[..., :3] * a).astype(np.uint8)
        # editable: the head (its painted area, grown) — hair may also fall into the grown box below
        # the whole grown box is editable (long hair may fall to the shoulders); the plain grey stays background
        M[oy:oy + c.shape[0], ox:ox + c.shape[1]] = 255
        place[vid] = dict(ox=ox, oy=oy, k=k, w=c.shape[1], h=c.shape[0])
    cv2.imwrite(str(SRC / 'heads-down.png'), cv2.cvtColor(S, cv2.COLOR_RGBA2BGRA))
    cv2.imwrite(str(SRC / 'heads-down-mask.png'), M)
    json.dump(place, open(SRC / 'heads-down.json', 'w'))
    print('sheet', SRC / 'heads-down.png')


def paste_down(pid):
    """art/hair-<id>: each cell back to the head part's box of member-43d → faces/<id>-<view>-hood.webp; the painted
    sheet's background (the plain grey) and anything outside the mask become transparent"""
    rig = json.load(open(ROOT / 'apps/web/public/rig/member-43d/rig.json'))
    place = json.load(open(SRC / 'heads-down.json'))
    art = rgba(ART / f'hair-{pid}.alpha.png') if (ART / f'hair-{pid}.alpha.png').exists() else rgba(ART / f'hair-{pid}.jpg')
    art = cv2.resize(art, (1536, 1024)) if art.shape[:2] != (1024, 1536) else art
    mask = cv2.imread(str(SRC / 'heads-down-mask.png'), 0)
    out = ROOT / 'apps/web/public/rig/member-43d/faces'
    out.mkdir(parents=True, exist_ok=True)
    for vid, pl in place.items():
        v = rig['views'][vid]
        hp = next(p for p in v['parts'] if p['id'] == 'hood')
        base = rgba(ROOT / 'apps/web/public/rig/member-43d' / hp['src'])
        cellp = art[pl['oy']:pl['oy'] + pl['h'], pl['ox']:pl['ox'] + pl['w']].copy()
        mk = mask[pl['oy']:pl['oy'] + pl['h'], pl['ox']:pl['ox'] + pl['w']]
        bg = np.abs(cellp[..., :3].astype(int) - [214, 206, 196]).sum(2) < 70
        alpha = np.where(mk > 0, np.where(bg, 0, cellp[..., 3]), cv2.resize(base, (pl['w'], pl['h']))[..., 3])
        cellp[..., 3] = cv2.GaussianBlur(alpha.astype(np.float32), (0, 0), 0.8).astype(np.uint8)
        # outside the mask the base head stays exactly
        b2 = cv2.resize(base, (pl['w'], pl['h']), interpolation=cv2.INTER_AREA)
        keep = mk == 0
        cellp[keep] = b2[keep]
        full = cv2.resize(cellp, (base.shape[1], base.shape[0]), interpolation=cv2.INTER_CUBIC)
        # no half-transparent grey: alpha is either the painting or nothing (a soft 1 px edge)
        al = full[..., 3].astype(np.float32)
        full[..., 3] = np.where(al > 140, 255, 0).astype(np.uint8)
        # round 2 (2026-12-14): no pale haze — below the neck line (over the collar) the painting's light, greyish
        # pixels (the sheet's grey blended into the edge) are dropped, so the robe's own collar shows clean
        neck = next((b['y'] for b in v['bones'] if b['id'] == 'head'), None)
        if neck is not None:
            ny = int(neck - hp['y'])
            rgbf = full[..., :3].astype(np.float32)
            lum = rgbf.mean(2)
            sat = rgbf.max(2) - rgbf.min(2)
            hazy = (lum > 150) & (sat < 60)
            hazy[:max(0, ny)] = False
            full[..., 3] = np.where(hazy, 0, full[..., 3])
        # and no light fringe round the hair: the edge pulled in by a pixel, its colour taken from just inside
        a8 = full[..., 3]
        inner = cv2.erode(a8, np.ones((3, 3), np.uint8))
        edge = (a8 > 0) & (inner < 255)
        fill = cv2.dilate(np.where(inner[..., None] == 255, full[..., :3], 0).astype(np.uint8), np.ones((5, 5), np.uint8))
        full[..., :3] = np.where(edge[..., None] & (fill.sum(2, keepdims=True) > 0), fill, full[..., :3])
        full[..., 3] = inner
        full[..., 3] = cv2.GaussianBlur(full[..., 3], (0, 0), 0.7)
        cv2.imwrite(str(out / f'{pid}-{vid}-hood.webp'), cv2.cvtColor(full, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
        # the face window part shows the same painted face (else the shared body's face would sit on top of it)
        fp = next((p for p in v['parts'] if p['id'] == 'face'), None)
        if fp:
            fx, fy = fp['x'] - hp['x'], fp['y'] - hp['y']
            fw_ = rgba(ROOT / 'apps/web/public/rig/member-43d' / fp['src'])
            crop = full[max(0, fy):fy + fw_.shape[0], max(0, fx):fx + fw_.shape[1]].copy()
            if crop.shape[:2] == fw_.shape[:2]:
                crop[..., 3] = np.minimum(crop[..., 3], fw_[..., 3])
                cv2.imwrite(str(out / f'{pid}-{vid}.webp'), cv2.cvtColor(crop, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
    print('down', pid)


if __name__ == '__main__':
    if sys.argv[1] == 'sheet':
        sheet()
    elif sys.argv[1] == 'sheet-down':
        sheet_down()
    elif sys.argv[1] == 'paste-down':
        for pid in sys.argv[2:]:
            paste_down(pid)
    else:
        rep = {pid: paste(pid) for pid in sys.argv[2:]}
        json.dump(rep, open(SRC / 'face-qa.json', 'w'), indent=1)
        for pid, r in rep.items():
            print(pid, {v: ('OK' if x.get('ok') else 'NG') for v, x in r.items()})
