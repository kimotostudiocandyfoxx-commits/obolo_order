"""Member look 4.3 — face method D (client 2026-12-16, production): the member's hood-DOWN head is painted ONCE as one
picture per view (face + own hair + chosen ears + neck: art/down2-<id>.jpg → member-43d/faces/<id>-head-<ears>-<view>
by faces43.paste_down2). Everything else is derived from it at ¥0:

  hood down  the head stands instead of the shared head (member-43d `oneHead`), fitted face states on top.
  hood up    the SAME head is placed in the hood's opening of every hood-up view (member-43 standing views and every
             pose of the pose library), fitted on eyes + mouth; the view's own painted hood cloth stays on top (one rim,
             no doubling); the window the head does not cover is filled from the member's own head; the neck meets
             the body's neck with a soft, skin-matched join.

  python3 methodD.py heads <id> ...   hood-down heads from art (paste_down2 + hair cleanup), anchors measured
  python3 methodD.py up <id> ...      hood-up faces: member-43/faces/<id>-<view>.webp (+ states, <id>.json) and
                                      member-43/poses/faces/<id>-<pose>.webp
  python3 methodD.py down <id> ...    hood-down face states: member-43d/faces/<id>.json (+ states)
  python3 methodD.py gates <id> ...   src/gatesD.json (holes, seams, face size, mouth fit, outside-mouth ΔE, ears)
"""
import json, math, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import facefit  # noqa: E402
import faces43  # noqa: E402
import poses43  # noqa: E402

ROOT = HERE.parents[4]
R43 = ROOT / 'apps/web/public/rig/member-43'
R43D = ROOT / 'apps/web/public/rig/member-43d'
POS = R43 / 'poses'
# Gate exception (design, 2026-12-16): the ears L/R area gate (+-12 %) is waived for p3 ONLY. p3's rabbit is lop-eared by design: one
# ear stands, the other is folded over (front, 3/4, back and the hood-up front all show it the same way, mirrored in the back view),
# so the two ears cannot have the same area (front 0.86, back 0.99). Reviewed in sheets/final: reads as intended and cute.
EARS_LR_EXCEPTION = {'p3': 'lop-eared rabbit: one ear folded over by design (allowed for p3 only)'}
TILT_SHARE, TILT_CAP = 0.30, 6.0   # hood-up poses: the head turns this share of the pose's eye-line angle further (at most this many degrees)
SRC = HERE.parent / 'src'
ART = HERE.parent / 'art'
ANCH = SRC / 'methodD-anchors.json'


def rgba(p):
    im = cv2.imread(str(p), cv2.IMREAD_UNCHANGED)
    if im.ndim == 2:
        im = cv2.cvtColor(im, cv2.COLOR_GRAY2BGRA)
    if im.shape[2] == 3:
        im = cv2.cvtColor(im, cv2.COLOR_BGR2BGRA)
    return cv2.cvtColor(im, cv2.COLOR_BGRA2RGBA)


def save(img, p, q=92):
    cv2.imwrite(str(p), cv2.cvtColor(np.clip(img, 0, 255).astype(np.uint8), cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, q])


def over(can, im, x, y):
    """im (uint8 RGBA) over can (float RGBA 0..255) at x, y"""
    h, w = im.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(can.shape[1], x + w), min(can.shape[0], y + h)
    if x1 <= x0 or y1 <= y0:
        return
    s = im[y0 - y:y1 - y, x0 - x:x1 - x].astype(np.float32)
    a = s[..., 3:] / 255
    d = can[y0:y1, x0:x1]
    oa = a + d[..., 3:] / 255 * (1 - a)
    d[..., :3] = (s[..., :3] * a + d[..., :3] * (d[..., 3:] / 255) * (1 - a)) / np.maximum(oa, 1e-6)
    d[..., 3:] = oa * 255


def ears_of(mid):
    """the ear kind painted into this member's hood-down head"""
    for e in ('fox', 'cat', 'bear', 'rabbit', 'hamster'):
        if (R43D / 'faces' / f'{mid}-head-{e}-front.webp').exists():
            return e
    q = json.load(open(ROOT / 'design/style-ac-m43d-queue.json'))
    for it in q['items']:
        if it['id'] == f'down2-{mid}':
            return it['mask'].split('-')[-1].split('.')[0]
    raise SystemExit(f'{mid}: no hood-down head')


# ---------------------------------------------------------------- heads


def clean_hair(mid, ears, tol=46):
    """the hair's outline: no wispy halo of the sheet's grey, no stray single strands sticking out"""
    for vid in ('front', 'q3', 'side', 'back'):
        p = R43D / 'faces' / f'{mid}-head-{ears}-{vid}.webp'
        im = rgba(p)
        a = im[..., 3].astype(np.float32)
        rgb = im[..., :3].astype(np.float32)
        solid = (a > 200).astype(np.uint8)
        inner = cv2.erode(solid, np.ones((7, 7), np.uint8))
        # the edge band's pixels that are greyer and lighter than the hair just inside (the sheet's light grey haze)
        grey = np.array([212, 206, 194], np.float32)
        near_bg = np.sqrt(((rgb - grey) ** 2).sum(2)) < tol
        band = (a > 8) & (inner == 0)
        drop = band & near_bg
        a[drop] = 0
        # thin strands: an opening that removes anything under ~4 px wide at the outline, then the body kept whole
        keep = cv2.morphologyEx((a > 100).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
        n, lb, st, _ = cv2.connectedComponentsWithStats(keep)
        if n > 1:
            big = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
            keep = (lb == big).astype(np.uint8)
        keep = cv2.dilate(keep, np.ones((3, 3), np.uint8))
        a = np.minimum(a, keep * 255.0)
        a = cv2.GaussianBlur(a, (0, 0), 0.7)
        a8 = np.clip(a, 0, 255).astype(np.uint8)
        # no see-through spot inside the head above the neck line: close it with the colour round it
        jj = json.load(open(R43D / 'faces' / f'{mid}-ears-{ears}.json'))[vid]['parts'][0]
        lim = max(1, json.load(open(R43D / 'faces' / f'{mid}-ears-{ears}.json'))[vid]['line'] - jj['y'])
        cs, _ = cv2.findContours((a8 > 20).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        fill = np.zeros(a8.shape, np.uint8)
        cv2.drawContours(fill, cs, -1, 1, -1)
        hole = ((cv2.erode(fill, np.ones((9, 9), np.uint8)) > 0) & (a8 < 200)).astype(np.uint8)
        hole[lim:] = 0
        if hole.any():
            hole = cv2.dilate(hole, np.ones((3, 3), np.uint8))
            rgb3 = cv2.inpaint(np.ascontiguousarray(im[..., :3]), hole * 255, 4, cv2.INPAINT_TELEA)
            im[..., :3] = rgb3
            a8[hole > 0] = 255
        im[..., 3] = a8
        save(im, p, 92)


PALE = {'p6', 'p7'}  # grey / white hair or beard: close to the sheet's grey, so the background cut is tighter


def down_size(mid, ears):
    """the face width of the hood-down front vs the shared standing head (gate: ±5 %)"""
    import gates43
    import preview43
    rigd = json.load(open(R43D / 'rig.json'))
    v = rigd['views']['front']
    hpd = next(p for p in v['parts'] if p['id'] == 'hood')
    c2 = gates43.flat(preview43.compose('member-43d', mid, ears, 'front')).astype(np.uint8)
    crop = c2[hpd['y']:hpd['y'] + hpd['h'], hpd['x']:hpd['x'] + hpd['w']]
    g = facefit.measure(cv2.resize(crop, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC), trust=True)
    return (g['fw'] / 2 / hpd['w']) / gates43.face_ratio('member-43d', '-', 'front') - 1


def rescale_head(mid, ears, s):
    """scale the painted head (all four views alike) about the neck line, so the face has the standard size"""
    rigd = json.load(open(R43D / 'rig.json'))
    jp = R43D / 'faces' / f'{mid}-ears-{ears}.json'
    j = json.load(open(jp))
    for vid in ('front', 'q3', 'side', 'back'):
        pt = j[vid]['parts'][0]
        hb = next(b for b in rigd['views'][vid]['bones'] if b['id'] == 'head')
        p = R43D / pt['src']
        im = rgba(p)
        nw, nh = max(1, round(pt['w'] * s)), max(1, round(pt['h'] * s))
        im = cv2.resize(im, (nw, nh), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
        line = j[vid]['line']
        # the neck line stays: the head's bottom is kept at the same row, its centre on the head bone's column
        pt['x'] = round(hb['x'] - (hb['x'] - pt['x']) * s)
        bottom = pt['y'] + pt['h']
        pt['y'] = bottom - nh
        pt['w'], pt['h'] = nw, nh
        save(im, p, 92)
    json.dump(j, open(jp, 'w'), separators=(',', ':'))


def heads(mids):
    an = json.load(open(ANCH)) if ANCH.exists() else {}
    for mid in mids:
        ears = ears_of(mid)
        if (ART / f'down2-{mid}.jpg').exists():
            pale = mid in PALE
            faces43.paste_down2(mid, ears, 22 if pale else None)
            clean_hair(mid, ears, 16 if pale else 46)
            for _ in range(2):
                sz = down_size(mid, ears)
                print('  size', mid, round(sz, 3))
                if abs(sz) <= 0.02:
                    break
                rescale_head(mid, ears, 1 / (1 + sz))
        an[mid] = {'ears': ears}
        for which in ('front', 'q3'):
            im = rgba(R43D / 'faces' / f'{mid}-head-{ears}-{which}.webp')
            big = cv2.resize(im, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
            try:
                g = facefit.measure(np.ascontiguousarray(big[..., :3]), np.ascontiguousarray(big[..., 3]), trust=True)
            except Exception as e:  # noqa: BLE001
                print(mid, which, 'no landmarks', str(e)[:80])
                continue
            A = poses43.anchors(g) / 2
            an[mid][which] = dict(anchors=A.tolist(), chin=[g['chin'][0] / 2, g['chin'][1] / 2], fw=g['fw'] / 2,
                                  skin=[float(c) for c in g['colours']['skin']])
        print('head', mid, ears, [k for k in an[mid] if k != 'ears'])
    json.dump(an, open(ANCH, 'w'), indent=1)


# ---------------------------------------------------------------- placing the head in a hood-up view


def fit3(src, dst, w=(1.0, 1.0, 0.6), k=None):
    """weighted similarity (Umeyama) taking the member's eyes + mouth onto the view's; `k` fixes the scale (the face-size
    rule: the member's face width onto the view's face width — a turned head's eye gap is foreshortened)"""
    s, d, w = np.array(src, np.float64), np.array(dst, np.float64), np.array(w, np.float64)[:, None]
    ms, md = (s * w).sum(0) / w.sum(), (d * w).sum(0) / w.sum()
    S, D = s - ms, d - md
    C = (D * w).T @ S / w.sum()
    U, sv, Vt = np.linalg.svd(C)
    R = U @ Vt
    if np.linalg.det(R) < 0:
        U[:, -1] *= -1
        R = U @ Vt
    var = ((S ** 2) * w).sum() / w.sum()
    if k is None:
        k = sv.sum() / var
    t = md - k * R @ ms
    M = np.hstack([k * R, t[:, None]])
    res = np.linalg.norm((s @ M[:, :2].T + M[:, 2]) - d, axis=1)
    return M, k, res


def cloth_of(base, win, shade=True):
    rgb = np.clip(base[..., :3], 0, 255).astype(np.uint8)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV).astype(np.int32)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    # the hood's red (hue 0-5, very saturated, lit) and its cream / pink trim — not the shared hair (hue 8-11, s ~160)
    # nor the dark quilted lining (v < 70), which sit behind the member's head
    red = ((h <= 5) | (h >= 170)) & (s > 175) & (v > 90)
    cream = (v > 200) & ((s < 40) | (((h <= 6) | (h >= 170)) & (s < 110)))
    # the hood's shaded red (the fold in shadow, v 45-90): still cloth, so a member's hair never lies over the rim
    shade_red = ((h <= 9) | (h >= 165)) & (s > 150) & (v > 60) & (v <= 140) & (cv2.dilate((red | cream).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0)
    c = ((red | cream | (shade_red if shade else False)) & (base[..., 3] > 128) & (win == 0)).astype(np.uint8)
    return cv2.morphologyEx(c, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))


def fill_gap(out, base, gap, ha, region, cloth, hair, dst, ed):
    """the shared face's skin the member's head leaves showing: the member's own hair colour above the eyes (the hair
    reaching up into the hood), the hood's dark lining elsewhere; shaded by the painting's own light so it stays painted"""
    H, W = gap.shape
    b = base[..., :3]
    bh = cv2.cvtColor(np.clip(b, 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.int32)
    dark = (bh[..., 2] < 75) & (cloth == 0) & (region > 0) & (base[..., 3] > 200)
    lining = np.median(b[dark], 0) if dark.sum() > 40 else np.array([38, 30, 32], np.float32)
    lum = b.mean(2)
    ref = cv2.GaussianBlur(lum, (0, 0), 9) + 1
    shade = np.clip(lum / ref, 0.85, 1.12)[..., None]
    rows = np.arange(H)[:, None].repeat(W, 1)
    eye_y = (dst[0][1] + dst[1][1]) / 2
    up = (rows < eye_y - 0.55 * ed).astype(np.float32)
    up = cv2.GaussianBlur(up, (0, 0), 0.15 * ed)[..., None]
    g8 = cv2.dilate(gap, np.ones((3, 3), np.uint8))
    # below the hair line: the painting's own skin there, re-toned to the member's skin (smooth, no smudges)
    sk = (bh[..., 0] >= 7) & (bh[..., 0] <= 22) & (bh[..., 1] > 60) & (bh[..., 2] > 150) & (region > 0) & (cloth == 0)
    mh = ha[..., 0] > 0.9
    msk = out[..., :3][mh & (cv2.cvtColor(np.clip(out[..., :3], 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV)[..., 2] > 120)]
    tone = (np.median(msk, 0) / np.maximum(np.median(b[sk], 0), 1)) if len(msk) > 50 and sk.sum() > 50 else np.ones(3)
    cont = np.clip(b * tone, 0, 255)
    # above: the hood's inner shadow over the member's own hair colour (the hair going on up under the hood)
    top = (0.55 * np.array(hair, np.float32) + 0.45 * lining) * shade
    # below the hair line the old skin is kept only in the neck's own column; beside the face the gap is the hood's shade
    # (never a second cheek / ear of the shared face)
    cols = np.arange(W)[None, :].repeat(H, 0)
    nm = np.clip((1.0 * ed - np.abs(cols - dst[2][0])) / (0.3 * ed), 0, 1)
    nm = (nm * (rows > dst[2][1] + 0.5 * ed))[..., None].astype(np.float32)
    nm = cv2.GaussianBlur(nm[..., 0], (0, 0), 2.0)[..., None]
    dark_fill = np.array(lining, np.float32) * shade
    col = top * up + (cont * nm + dark_fill * (1 - nm)) * (1 - up)
    g = np.clip(cv2.GaussianBlur(g8.astype(np.float32), (0, 0), 2.5) * 1.6, 0, 1)[..., None] * (1 - ha)
    return col * g + out[..., :3] * (1 - g)


def rim_shadow(out, ha, cloth, ed, strength=0.30, reach=0.28):
    """the hood's rim shades what lies under it: a soft shadow on the member's head along the cloth's edge (one shared
    light with the painted hood), strongest at the rim and gone within ~a quarter of the eye distance"""
    d = cv2.distanceTransform((cloth == 0).astype(np.uint8), cv2.DIST_L2, 5)
    s = strength * np.exp(-d / max(1.0, reach * ed))
    s = cv2.GaussianBlur(s.astype(np.float32), (0, 0), 1.5)
    w = np.clip(ha[..., 0], 0, 1) * s
    return out * (1 - w[..., None])


def crop_of(out, base, win):
    """the face part for this member: everything the head changed plus the old window, as one opaque picture in its
    own (bigger) box — the renderer takes the box from the member's face json (faceAt[view].box)"""
    ch = (np.abs(out[..., :3] - base[..., :3]).max(2) > 3) | (np.abs(out[..., 3] - base[..., 3]) > 3)
    m = (ch | (win > 8)).astype(np.uint8)
    m = cv2.dilate(m, np.ones((5, 5), np.uint8))
    ys, xs = np.where(m > 0)
    x0, y0, x1, y1 = max(0, xs.min() - 2), max(0, ys.min() - 2), min(m.shape[1], xs.max() + 3), min(m.shape[0], ys.max() + 3)
    a = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.0) * 255
    a = np.where(win > 8, np.maximum(a, win), a)
    a = np.minimum(a, np.maximum(out[..., 3], 0))
    crop = out[y0:y1, x0:x1].copy()
    crop[..., 3] = a[y0:y1, x0:x1]
    return np.clip(crop, 0, 255).astype(np.uint8), dict(x=int(x0), y=int(y0), w=int(x1 - x0), h=int(y1 - y0))


def extra_tilt(dst, share=TILT_SHARE, cap=TILT_CAP):
    """a leaning / laughing pose tilts the hood further than the painted face's own eye line (the hood is the bigger shape): the head
    follows with a little more, turning about the mouth so the neck stays under it. Returns dst with the eyes turned about the mouth."""
    d = np.array(dst, np.float64).copy()
    e = d[:2][np.argsort(d[:2, 0])]
    th = math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0])
    dl = float(np.clip(share * th, -math.radians(cap), math.radians(cap)))
    c, s_ = math.cos(dl), math.sin(dl)
    R = np.array([[c, -s_], [s_, c]])
    for i in (0, 1):
        d[i] = d[2] + R @ (d[i] - d[2])
    return d, math.degrees(dl)


def place(base, win, box, dst, head, src, mirror=False, skin=None, hair=(60, 42, 32), kf=None, force=False, shade=True, floor=False):
    """base: the view without its face window (float RGBA, view px); win: the window's alpha (view px, 0..255);
    dst: the view's eyes + mouth; head: the member's hood-down head (uint8 RGBA) and src its eyes + mouth.
    Returns (composite float RGBA view px, the face part crop RGBA uint8 for `box`, stats)."""
    H, W = base.shape[:2]
    if mirror:
        head = head[:, ::-1].copy()
        src = np.array(src, np.float64).copy()
        src[:, 0] = head.shape[1] - 1 - src[:, 0]
        src = src[[1, 0, 2]]
    kfix = None
    M, k, res = fit3(src, dst)
    if kf is not None and force:
        kfix = float(kf)
        M, k, res = fit3(src, dst, k=kfix)
    elif kf is not None and not (0.88 * kf <= k <= 1.12 * kf):  # the face-size rule: within ±12 % of the face-width ratio
        kfix = float(np.clip(k, 0.88 * kf, 1.12 * kf))
        M, k, res = fit3(src, dst, k=kfix)
    (x0, y0), (x1, y1) = dst[0], dst[1]
    ed = math.hypot(x1 - x0, y1 - y0)
    if res[2] > 0.22 * ed:  # the mouth disagrees too much (a smiling / tilted pose): the eyes alone
        M, k, res = fit3(src, dst, (1.0, 1.0, 0.05), k=kfix)
    warped = cv2.warpAffine(head, M, (W, H), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0)).astype(np.float32)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    region = np.zeros((H, W), np.uint8)
    cv2.ellipse(region, (int(cx), int(cy - 0.1 * ed)), (int(2.7 * ed), int(2.9 * ed)), 0, 0, 360, 1, -1)
    cloth = cloth_of(base, (win > 60).astype(np.uint8), shade=shade)
    free = ((1 - cloth) * region).astype(np.uint8)
    n, lb = cv2.connectedComponents(free, connectivity=4)
    seeds = {lb[int(p[1]), int(p[0])] for p in (dst[0], dst[1], dst[2], (cx, cy))} - {0}
    opening = np.isin(lb, list(seeds)).astype(np.uint8)
    opening = cv2.morphologyEx(opening, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    opening = np.maximum(opening, (win > 60).astype(np.uint8))
    allow = cv2.GaussianBlur(opening.astype(np.float32), (0, 0), 0.9)
    if floor:
        # a pose: the member's hair never hangs below the painted face window (long hair would lie over the brooch / collar once the
        # head is turned further); it fades out over ~14 px at the window's bottom
        wb = np.where((win > 30).any(1))[0].max()
        rws = np.arange(H, dtype=np.float32)[:, None]
        allow = allow * np.clip((wb + 8 - rws) / 14.0, 0, 1)
    ha = warped[..., 3:] / 255 * allow[..., None]
    out = base.copy()
    out[..., :3] = warped[..., :3] * ha + base[..., :3] * (1 - ha)
    # the window the head does not cover: never the shared face — the member's own head reaching out, inpainted
    wn = (win > 30)
    # only the shared face's SKIN must go (its lining and dark hair beside the member's head read as the hood's inside)
    bh = cv2.cvtColor(np.clip(base[..., :3], 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.int32)
    bskin0 = (bh[..., 0] >= 7) & (bh[..., 0] <= 24) & (bh[..., 1] > 45) & (bh[..., 2] > 140)
    bskin0 = cv2.dilate(bskin0.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    gap = ((wn | (opening > 0)) & (ha[..., 0] < 0.97) & bskin0 & (cloth == 0)).astype(np.uint8)
    if gap.any():
        out[..., :3] = fill_gap(out, base, gap, ha, region, cloth, hair, dst, ed)
    # the join at the window's bottom: the member's neck eased into the body's own neck (re-toned to the member's skin
    # the way the app tints it) over a short band, so no line runs across the throat
    if skin is not None:
        dist = cv2.distanceTransform(wn.astype(np.uint8), cv2.DIST_L2, 5)
        rows = np.arange(H)[:, None]
        chin = (M[:, :2] @ np.array(src[2], np.float64) + M[:, 2])[1] + 0.55 * ed
        low = (rows > chin) & wn & (dist < 0.22 * ed)
        if low.any():
            b = base[..., :3]
            bh = cv2.cvtColor(np.clip(b, 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.int32)
            bskin = ((bh[..., 0] >= 3) & (bh[..., 0] <= 25) & (bh[..., 1] > 40) & (bh[..., 2] > 70))
            ref = np.median(b[bskin & (region > 0)], 0) if (bskin & (region > 0)).sum() > 30 else np.array([230, 180, 150], np.float32)
            tinted = np.clip(b * (np.array(skin, np.float32) / np.maximum(ref, 1)), 0, 255)
            t = np.clip(1 - dist / (0.22 * ed), 0, 1)[..., None] * low[..., None] * bskin[..., None]
            out[..., :3] = tinted * t + out[..., :3] * (1 - t)
    # the hood's rim shades the head under it
    out[..., :3] = rim_shadow(out[..., :3], ha, cloth, ed)
    # the old neck's outline the head leaves behind (thin light / dark strokes beside the neck): a thin line is what a
    # median filter removes and a real edge is what it keeps, so only thin lines are painted over (collar shade / skin)
    if skin is not None:
        rws = np.arange(H)[:, None]
        cols = np.arange(W)[None, :]
        mouth_y = (M[:, :2] @ np.array(src[2], np.float64) + M[:, 2])[1]
        nC, lbC, stC, _ = cv2.connectedComponentsWithStats(cloth, connectivity=8)
        speck = np.isin(lbC, [i for i in range(1, nC) if stC[i, cv2.CC_STAT_AREA] < 120])
        area = (rws > mouth_y + 0.6 * ed) & (cv2.dilate((win > 8).astype(np.uint8), np.ones((11, 11), np.uint8)) > 0) & ((cloth == 0) | speck) & (base[..., 3] > 100)
        o8 = np.clip(out[..., :3], 0, 255).astype(np.uint8)
        med = cv2.medianBlur(o8, 9)
        line = (np.abs(o8.astype(np.int32) - med.astype(np.int32)).max(2) > 22) & area
        line = cv2.dilate(line.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        line &= area
        out[..., :3] = np.where(line[..., None], med.astype(np.float32), out[..., :3])
    # the view's own hood cloth on top (its exact rim: one rim, never doubled)
    shell = ((cloth > 0) & (region > 0)).astype(np.float32)
    shell = cv2.GaussianBlur(shell, (0, 0), 0.7)[..., None] * (base[..., 3:] / 255)
    out[..., :3] = base[..., :3] * shell + out[..., :3] * (1 - shell)
    out[..., 3] = np.maximum(base[..., 3], ha[..., 0] * 255)
    crop, box = crop_of(out, base, win)
    stats = dict(k=float(k), mouthErr=float(res[2] / ed), eyeErr=float(max(res[0], res[1]) / ed),
                 hidden=float((warped[..., 3] * (1 - allow)).sum() / max(warped[..., 3].sum(), 1)))
    stats['box'] = box
    return out, crop, stats


# ---------------------------------------------------------------- views


def standing(vid):
    """a member-43 standing view without its face window: (base, window alpha, face part, the view's anchors)"""
    rig = json.load(open(R43 / 'rig.json'))
    v = rig['views'][vid]
    can = np.zeros((v['h'], v['w'], 4), np.float32)
    fp = None
    for p in sorted(v['parts'], key=lambda p: p['z']):
        if p['id'] == 'face':
            fp = p
            continue
        over(can, rgba(R43 / p['src']), p['x'], p['y'])
    win = np.zeros((v['h'], v['w']), np.float32)
    if fp:
        fa = rgba(R43 / fp['src'])[..., 3]
        win[fp['y']:fp['y'] + fp['h'], fp['x']:fp['x'] + fp['w']] = fa
    f = SRC / f'fit-{vid}.json'
    g = json.load(open(f)) if f.exists() else {}
    dst = poses43.anchors(g) if 'eyes' in g else None
    return can, win, fp, dst


def pose(vid):
    pj = json.load(open(POS / 'poses.json'))
    v = pj['views'][vid]
    can = np.zeros((v['h'], v['w'], 4), np.float32)
    fp = None
    for p in sorted(v['parts'], key=lambda p: p['z']):
        if p['id'] == 'face':
            fp = p
            continue
        over(can, rgba(R43 / p['src']), p['x'], p['y'])
    win = np.zeros((v['h'], v['w']), np.float32)
    fa = rgba(R43 / fp['src'])[..., 3]
    win[fp['y']:fp['y'] + fp['h'], fp['x']:fp['x'] + fp['w']] = fa
    f = json.load(open(SRC / 'poselib-fit' / f'{vid}.json'))
    return can, win, fp, np.array(f['anchors'], np.float64), f


def which_face(vid, dst, fw):
    import poselib43
    return poselib43.which_face(vid, np.array(dst, np.float32), fw)


def member_head(mid, which):
    an = json.load(open(ANCH))[mid]
    im = rgba(R43D / 'faces' / f'{mid}-head-{an["ears"]}-{which}.webp')
    return im, np.array(an[which]['anchors'], np.float64), an[which]


def up(mids, only=None):
    import gates43  # noqa: F401
    out_stats = json.load(open(SRC / 'gatesD-fit.json')) if (SRC / 'gatesD-fit.json').exists() else {}
    pj = json.load(open(POS / 'poses.json'))
    for mid in mids:
        st = out_stats.setdefault(mid, {})
        heads_ = {w: member_head(mid, w) for w in ('front', 'q3')}
        skin = heads_['front'][2]['skin']
        an_ = json.load(open(ANCH))[mid]
        corr = an_.get('corr', {})  # measured face-size correction per head view (gate: face size)
        hair = json.load(open(R43D / 'faces' / f'{mid}-ears-{an_["ears"]}.json'))['front'].get('hair', [60, 42, 32])
        meta = {}
        for vid in ('front', 'q3'):
            if only and vid not in only:
                continue
            base, win, fp, dst = standing(vid)
            im, src, hm = heads_[vid]
            kk = json.load(open(SRC / f'fit-{vid}.json'))['fw'] / hm['fw'] * corr.get(vid, 1.0)
            comp, crop, s = place(base, win, (fp['x'], fp['y'], fp['w'], fp['h']), dst, im, src, skin=skin, hair=hair, kf=kk, force=vid in corr)
            save(crop, R43 / 'faces' / f'{mid}-{vid}.webp', 94)
            st[vid] = s
            meta[vid] = states_of(mid, vid, comp, fp, R43)
            meta[vid]['box'] = s['box']
        # the profile: no landmarks — the side head placed by the head bone (the two rigs share the body)
        if not only or 'side' in only:
            meta['side'] = dict(box=side_up(mid))
        for vid in pj['views']:
            if only and vid not in only:
                continue
            base, win, fp, dst, f = pose(vid)
            use, mirror = which_face(vid, dst, f['fw'])
            im, src, hm = heads_[use]
            kk = f['fw'] / hm['fw'] * corr.get(use, 1.0)
            dst2, dl = extra_tilt(dst)
            comp, crop, s = place(base, win, (fp['x'], fp['y'], fp['w'], fp['h']), dst2, im, src, mirror=bool(mirror), skin=skin, hair=hair, kf=kk, shade=False, floor=True)
            s['tilt'] = round(dl, 2)
            save(crop, POS / 'faces' / f'{mid}-{vid.replace("@", "_")}.webp', 92)
            st[vid] = s
            meta[vid] = dict(box=s['box'])
        if meta:
            pj_ = R43 / 'faces' / f'{mid}.json'
            old = json.load(open(pj_)) if pj_.exists() else {}
            for k_, v_ in meta.items():
                old[k_] = {**old.get(k_, {}), **v_} if k_ not in ('front', 'q3') else v_
            json.dump(old, open(pj_, 'w'), separators=(',', ':'))
        print('up', mid, 'mouthErr max', round(max(x['mouthErr'] for x in st.values()), 3))
    fresh = json.load(open(SRC / 'gatesD-fit.json')) if (SRC / 'gatesD-fit.json').exists() else {}
    for mid_ in mids:  # several members may run side by side: write only our own entries onto the file as it is now
        fresh[mid_] = out_stats[mid_]
    json.dump(fresh, open(SRC / 'gatesD-fit.json', 'w'), indent=0)


def side_up(mid):
    r43 = json.load(open(R43 / 'rig.json'))['views']['side']
    rd = json.load(open(R43D / 'rig.json'))['views']['side']
    an = json.load(open(ANCH))[mid]
    J = json.load(open(R43D / 'faces' / f'{mid}-ears-{an["ears"]}.json'))['side']
    hp = J['parts'][0]
    ha = next(b for b in r43['bones'] if b['id'] == 'head')
    hb = next(b for b in rd['bones'] if b['id'] == 'head')
    base, win, fp, _ = standing('side')
    H, W = base.shape[:2]
    head = np.zeros((H, W, 4), np.float32)
    sx, sy = an.get('sideShift', [0, 0])  # per-member profile anchor tuning (eyes clear of the rim)
    over(head, rgba(R43D / hp['src']), hp['x'] + ha['x'] - hb['x'] + sx, hp['y'] + ha['y'] - hb['y'] + sy)
    cloth = cloth_of(base, (win > 60).astype(np.uint8), shade=False)
    # the shared face part also carries a piece of the hood's trim and rim (the window overlaps the ribbon): the cloth bits of it
    # that continue the hood's own cloth stay (never the shared face's lips or skin, which touch no rim)
    full = base.copy()
    over(full, rgba(R43 / fp['src']), fp['x'], fp['y'])
    cf = cloth_of(full, np.zeros_like(win), shade=False)
    n0, lb0 = cv2.connectedComponents(np.maximum(cf, cloth), connectivity=8)
    big = [i for i in set(np.unique(lb0[cloth > 0])) if i and ((lb0 == i) & (cloth > 0)).sum() > 200]
    cloth = np.maximum(cloth, (np.isin(lb0, big) & (cf > 0)).astype(np.uint8))
    ys, xs = np.where(win > 60)
    region = np.zeros((H, W), np.uint8)
    cv2.circle(region, (int(xs.mean()), int(ys.mean())), int(max(fp['w'], fp['h']) * 1.2), 1, -1)
    free = ((1 - cloth) * region).astype(np.uint8)
    n, lb = cv2.connectedComponents(free, connectivity=4)
    seeds = set(np.unique(lb[win > 60])) - {0}
    opening = np.maximum(np.isin(lb, list(seeds)).astype(np.uint8), (win > 60).astype(np.uint8))
    a = head[..., 3:] / 255 * cv2.GaussianBlur(opening.astype(np.float32), (0, 0), 0.9)[..., None]
    out = base.copy()
    out[..., :3] = head[..., :3] * a + base[..., :3] * (1 - a)
    wn = win > 30
    bh = cv2.cvtColor(np.clip(base[..., :3], 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.int32)
    bskin0 = cv2.dilate(((bh[..., 0] >= 2) & (bh[..., 0] <= 28) & (bh[..., 1] > 35) & (bh[..., 2] > 105)).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    gap = (wn & (a[..., 0] < 0.97) & bskin0 & (cloth == 0)).astype(np.uint8)
    if gap.any():
        fill = cv2.inpaint(np.clip(out[..., :3], 0, 255).astype(np.uint8), cv2.dilate(gap, np.ones((3, 3), np.uint8)), 7, cv2.INPAINT_TELEA).astype(np.float32)
        # a gap far from the head is the hood's shade, not skin
        far = (cv2.distanceTransform((a[..., 0] < 0.5).astype(np.uint8), cv2.DIST_L2, 5) > 9)[..., None].astype(np.float32)
        far = cv2.GaussianBlur(far[..., 0], (0, 0), 2.0)[..., None]
        fill = fill * (1 - far) + np.array([46, 33, 31], np.float32) * far
        g = cv2.GaussianBlur(gap.astype(np.float32), (0, 0), 1.2)[..., None] * (1 - a)
        out[..., :3] = fill * g + out[..., :3] * (1 - g)
    out[..., :3] = rim_shadow(out[..., :3], a, cloth, 0.45 * max(fp['w'], fp['h']))
    shell = cv2.GaussianBlur(((cloth > 0) & (region > 0)).astype(np.float32), (0, 0), 0.7)[..., None] * (full[..., 3:] / 255)
    out[..., :3] = full[..., :3] * shell + out[..., :3] * (1 - shell)
    out[..., 3] = np.maximum(full[..., 3], a[..., 0] * 255)
    crop, box = crop_of(out, base, win)
    save(crop, R43 / 'faces' / f'{mid}-side.webp', 94)
    return box


def states_of(mid, vid, comp, fp, root, char_face=None):
    """the fitted face states on the composed head, as faces43.paste does (atlas + meta in view px)"""
    X0, Y0, w, h = fp['x'], fp['y'], fp['w'], fp['h']
    pad = int(max(w, h) * 0.6)
    H, W = comp.shape[:2]
    bx0, by0 = max(0, X0 - pad), max(0, Y0 - pad)
    bx1, by1 = min(W, X0 + w + pad), min(H, Y0 + h + pad)
    rgb = np.clip(comp[by0:by1, bx0:bx1, :3], 0, 255).astype(np.uint8).copy()
    rgb[comp[by0:by1, bx0:bx1, 3] < 30] = 40
    win = np.zeros(rgb.shape[:2], np.uint8)
    win[Y0 - by0:Y0 - by0 + h, X0 - bx0:X0 - bx0 + w] = 1
    try:
        try:
            g = facefit.measure(rgb, eye_tol=0.14 if vid == 'q3' else 0.10)
            safe = False
        except ValueError as e:
            if 'disagree' not in str(e):
                raise
            g = facefit.measure(rgb, trust=True)
            safe = True
        g['view'] = vid
        g['mask'] = win
        q = facefit.qa(rgb, g)
        atlas, meta = faces43.states_atlas(rgb, g, (bx0, by0))
        name = f'{mid}-{vid}-states.webp'
        cv2.imwrite(str(root / 'faces' / name), cv2.cvtColor(atlas, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
        meta['src'] = f'faces/{name}'
        eyes = [[float(np.mean([p[0] for p in e['up'] + e['lo']])) + bx0, float(np.mean([p[1] for p in e['up'] + e['lo']])) + by0] for e in g['eyes']]
        eyeW = float(np.mean([max(p[0] for p in e['up']) - min(p[0] for p in e['up']) for e in g['eyes']]))
        res = dict(states=meta, eyes=eyes, eyeW=eyeW, bone='head',
                   mouth=[(g['corners'][0][0] + g['corners'][1][0]) / 2 + bx0, (g['corners'][0][1] + g['corners'][1][1]) / 2 + by0],
                   mouthW=float(np.linalg.norm(np.array(g['corners'][1]) - np.array(g['corners'][0]))), skin=[int(c) for c in g['colours']['skin']],
                   qa={n: dict(ok=bool(r['ok']), out=float(r.get('outside', r.get('dE_out', 0)) or 0)) for n, r in q.items()})
        keep = {'x_smile', 'blink_34', 'blink_67', 'blink_100'}
        bad = [n for n in meta['cells'] if n not in keep and (safe or not q[n]['ok'])]
        for n in bad:
            meta['cells'].pop(n, None)
        if bad:
            res['fallback'] = bad
        return res
    except ValueError as e:
        return dict(fallback='all', why=str(e)[:120])


def down(mids):
    """hood down: face states fitted on the member's own one-painting head as the app composes it"""
    import preview43
    for mid in mids:
        an = json.load(open(ANCH))[mid]
        ears = an['ears']
        rig = json.load(open(R43D / 'rig.json'))
        J = json.load(open(R43D / 'faces' / f'{mid}-ears-{ears}.json'))
        meta = {}
        for vid in ('front', 'q3'):
            comp = preview43.compose('member-43d', mid, ears, vid).astype(np.float32)
            hp = J[vid]['parts'][0]
            # the face box: the head part's middle two thirds
            fp = dict(x=hp['x'] + hp['w'] // 6, y=hp['y'] + hp['h'] // 4, w=hp['w'] * 2 // 3, h=hp['h'] // 2)
            meta[vid] = states_of(mid, vid, comp, fp, R43D)
            meta[vid]['part'] = 'head1'  # the one-painting head carries the face (lib/rig/gl load)
        json.dump(meta, open(R43D / 'faces' / f'{mid}.json', 'w'), separators=(',', ':'))
        print('down', mid, {v: ('fallback ' + str(m.get('fallback'))[:40] if m.get('fallback') else 'ok') for v, m in meta.items()})


def gates(mids):
    """method D gates -> src/gatesD.json. Hood up (standing front / 3/4 and every pose): holes 0, face size (front +-5 %,
    3/4 +-8 %), mouth fit (eye-distance units, <= 0.5) and eye fit (<= 0.12) from the fit stats, outside-mouth dE <= 2.
    Hood down (front, 3/4, side, back): holes <= 25 px, neck gap 0, face size +-5 % (front), ears L/R area +-12 %
    (front, back). The legacy window gates (rim / haze / seam) do not apply: the hood cloth is the view's own painting
    and a pale beard or hair reads as 'haze'."""
    import gates43
    fit = json.load(open(SRC / 'gatesD-fit.json'))
    out = {}
    for mid in mids:
        c = gates43.check(mid)
        r = {}
        for k, v in c.items():
            if k.startswith('member-43:'):
                lim = 0.05 if k.endswith('front') else 0.08
                ok = v['holes'] <= 0 and abs(v.get('size', 0)) <= lim and 'size_err' not in v
                r[k] = dict(ok=bool(ok), holes=v['holes'], size=v.get('size'), info=dict(rim=v['rim'], haze=v['haze']))
            else:
                exc = ('ears' in v and mid in EARS_LR_EXCEPTION and v['ears'] > 0.12)
                ok = v['holes'] <= 25 and v['neck'] <= 0 and abs(v.get('size', 0)) <= 0.05 and (v.get('ears', 0) <= 0.12 or exc)
                r[k] = dict(ok=bool(ok), **{a: b for a, b in v.items() if a != 'ok'})
                if exc:
                    r[k]['exception'] = EARS_LR_EXCEPTION[mid]
        fj = json.load(open(R43 / 'faces' / f'{mid}.json'))
        outs = [max([q['out'] for q in fj[v].get('qa', {}).values() if q.get('ok')] + [0]) for v in ('front', 'q3') if v in fj and 'qa' in fj[v]]
        r['mouth-outside-dE'] = dict(ok=bool(max(outs + [0]) <= 2), max=round(max(outs + [0]), 2))
        st = fit.get(mid, {})
        bad = {k: dict(mouth=round(x['mouthErr'], 3), eye=round(x['eyeErr'], 3)) for k, x in st.items() if x['mouthErr'] > 0.5 or x['eyeErr'] > 0.12}
        r['fit'] = dict(ok=not bad, views=len(st), mouthMax=round(max(x['mouthErr'] for x in st.values()), 3),
                        eyeMax=round(max(x['eyeErr'] for x in st.values()), 3), bad=bad)
        out[mid] = r
        print(mid, 'ALL OK' if all(x['ok'] for x in r.values()) else 'NG: ' + ', '.join(k for k, x in r.items() if not x['ok']))
    json.dump(out, open(SRC / 'gatesD.json', 'w'), indent=1)


if __name__ == '__main__':
    cmd, ids = sys.argv[1], sys.argv[2:]
    if cmd == 'heads':
        heads(ids)
    elif cmd == 'up':
        up(ids)
    elif cmd == 'up1':
        up(ids[1:], only=ids[0].split(','))
    elif cmd == 'down':
        down(ids)
    elif cmd == 'gates':
        gates(ids)
