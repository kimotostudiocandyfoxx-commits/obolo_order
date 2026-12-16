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
    report_zoom = {}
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
        # round 3 (client 2026-12-14: 「顔が不自然に大きい人がいる」): the painted face is resized about its own centre so
        # its width matches the shared turn3 face's (the spec'd face size for this body) — measured on the painting
        fit0 = json.load(open(SRC / f'fit-{vid}.json'))
        fcx, fcy = float(np.mean(np.array(fit0['oval'])[:, 0])), float(np.mean(np.array(fit0['oval'])[:, 1]))
        zoom = 1.0
        if vid == 'q3' and 'front' in report_zoom:
            # the same painting, the same scale: the front's measure (a turned face's width is measured less surely)
            zoom = report_zoom['front']
        elif vid != 'side':
            try:
                cell = art[pl['oy']:pl['oy'] + 488, pl['ox']:pl['ox'] + 488, :3]
                gm = facefit.measure(np.ascontiguousarray(cell), trust=True)
                zoom = float(np.clip((gm['fw'] / k) / fit0['fw'], 0.8, 1.25))
            except Exception:  # noqa: BLE001
                zoom = 1.0
        if abs(zoom - 1) < 0.02:
            zoom = 1.0
        report_zoom[vid] = round(zoom, 3)
        X = (np.arange(w) + X0 - fcx) * zoom + fcx
        Yv = (np.arange(h) + Y0 - fcy) * zoom + fcy
        xs = (X - pl['x0']) * k + pl['ox']
        ys = (Yv - pl['y0']) * k + pl['oy']
        mx, my = np.meshgrid(xs.astype(np.float32), ys.astype(np.float32))
        newrgb = cv2.remap(art[..., :3], mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        part = base.copy()
        # round 3: outside the painted cell (the window now reaches the hood rim) the shared painting stays — a
        # replicated cell edge drew a pale streak at the hood's inner edge; the two meet with a soft blend
        inside = ((mx >= pl['ox'] + 2) & (mx < pl['ox'] + 486) & (my >= pl['oy'] + 2) & (my < pl['oy'] + 486)).astype(np.float32)
        inside = cv2.GaussianBlur(cv2.erode(inside, np.ones((9, 9), np.uint8)), (0, 0), 4)[..., None]
        part[..., :3] = (newrgb * inside + base[..., :3] * (1 - inside)).astype(np.uint8)
        # round 5: outside the painted cell the shared painting is the SHARED face (its pale brow lay as a band across
        # every member's forehead): there only its dark lining / hair stays; lighter pixels are painted from the
        # member's own neighbouring pixels
        out_ = ((inside[..., 0] < 0.98) & (base[..., 3] > 128) & (cv2.cvtColor(base[..., :3], cv2.COLOR_RGB2HSV)[..., 2] >= 95)).astype(np.uint8)
        if out_.any():
            out_ = cv2.dilate(out_, np.ones((5, 5), np.uint8)) & (base[..., 3] > 128).astype(np.uint8)
            src0 = np.ascontiguousarray(part[..., :3])
            f0 = cv2.inpaint(src0, (out_ | (base[..., 3] <= 128).astype(np.uint8)).astype(np.uint8), 5, cv2.INPAINT_TELEA)
            w0 = cv2.GaussianBlur(out_.astype(np.float32), (0, 0), 1.5)[..., None]
            part[..., :3] = (f0 * w0 + src0 * (1 - w0)).astype(np.uint8)
        # round 4 (「フードの縁が二重」): the member painting's OWN copy of the hood's inner rim (red / cream band near the
        # window's edge) is dropped — the shared hood's rim and lining show there, so there is one rim
        # round 5: the shared hood layer under this part carries the SHARED face, so this part stays fully opaque over the
        # whole window (a see-through piece showed the shared brow as a pale band). The painted rim copy near the
        # window's edge (bright red, joined to the edge) is painted over with the shared painting's own dark lining /
        # hair there, or from its inner neighbours where the shared pixel is light
        hsv_ = cv2.cvtColor(np.clip(part[..., :3], 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV)
        win_ = (part[..., 3] > 128).astype(np.uint8)
        dist_ = cv2.distanceTransform(win_, cv2.DIST_L2, 5)
        red_ = (((hsv_[..., 0] < 6) | (hsv_[..., 0] > 170)) & (hsv_[..., 1] > 150) & (hsv_[..., 2] > 105) & (dist_ < 46) & (win_ > 0)).astype(np.uint8)
        red_ = cv2.morphologyEx(red_, cv2.MORPH_CLOSE, np.ones((11, 11), np.uint8)) & win_ & (dist_ < 46).astype(np.uint8)
        nr_, lr_, sr_, _ = cv2.connectedComponentsWithStats(red_)
        edge_ids = set(np.unique(lr_[(dist_ < 12) & (red_ > 0)])) - {0}
        band_ = np.isin(lr_, [j for j in edge_ids if sr_[j, cv2.CC_STAT_AREA] > 50]).astype(np.uint8)
        # with the cream stripe that runs beside it (light, barely coloured, within a few px of the red)
        crn_ = ((hsv_[..., 2] > 150) & (hsv_[..., 1] < 112) & (cv2.dilate(band_, np.ones((19, 19), np.uint8)) > 0) & (dist_ < 52)).astype(np.uint8)
        band_ = cv2.dilate(band_ | crn_, np.ones((9, 9), np.uint8)) & win_ & (dist_ < 56).astype(np.uint8)
        if band_.any():
            src_ = np.ascontiguousarray(part[..., :3])
            fill_ = cv2.inpaint(src_, (band_ | (1 - win_)).astype(np.uint8), 4, cv2.INPAINT_TELEA)
            bdark = (cv2.cvtColor(base[..., :3], cv2.COLOR_RGB2HSV)[..., 2] < 95)[..., None]
            fill_ = np.where(bdark, base[..., :3], fill_)
            wb_ = cv2.GaussianBlur(band_.astype(np.float32), (0, 0), 1.5)[..., None]
            part[..., :3] = (fill_ * wb_ + src_ * (1 - wb_)).astype(np.uint8)
        # the rim's CREAM stripe (it lay under the shared rim as a pale band across the brow): light, barely coloured
        # pixels in the upper window's edge strip, joined to the edge — painted over from the inner side only
        hsv2 = cv2.cvtColor(part[..., :3], cv2.COLOR_RGB2HSV)
        up_ = (np.arange(h)[:, None] < h * 0.42)
        cr_ = ((hsv2[..., 2] > 150) & (hsv2[..., 1] < 112) & (dist_ < 26) & (win_ > 0) & up_).astype(np.uint8)
        cr_ = cv2.morphologyEx(cr_, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) & win_ & (dist_ < 26).astype(np.uint8)
        nc_, lc_, sc_, _ = cv2.connectedComponentsWithStats(cr_)
        eid = set(np.unique(lc_[(dist_ < 6) & (cr_ > 0)])) - {0}
        cb_ = np.isin(lc_, [j for j in eid if sc_[j, cv2.CC_STAT_AREA] > 60]).astype(np.uint8)
        cb_ = cv2.dilate(cb_, np.ones((7, 7), np.uint8)) & win_ & (dist_ < 30).astype(np.uint8)
        if cb_.any():
            src_ = np.ascontiguousarray(part[..., :3])
            fill_ = cv2.inpaint(src_, (cb_ | (1 - win_)).astype(np.uint8), 5, cv2.INPAINT_TELEA)
            wc_ = cv2.GaussianBlur(cb_.astype(np.float32), (0, 0), 1.5)[..., None]
            part[..., :3] = (fill_ * wc_ + src_ * (1 - wc_)).astype(np.uint8)
        # the sheet's fade to light grey at the cell's bottom (「あごの下にもや」): where the painted pixel in the window's
        # lower part is much lighter and greyer than the shared painting's lining there, the shared lining stays
        hsvp = cv2.cvtColor(part[..., :3], cv2.COLOR_RGB2HSV).astype(np.int32)
        hsvb = cv2.cvtColor(base[..., :3], cv2.COLOR_RGB2HSV).astype(np.int32)
        low_ = (np.arange(h)[:, None] > h * 0.62)
        haze_ = (low_ & (hsvp[..., 2] > hsvb[..., 2] + 28) & (hsvp[..., 1] < 95) & (hsvb[..., 2] < 120) & (win_ > 0)).astype(np.uint8)
        # never on the face itself (a grey beard is light and barely coloured too): outside the shared face's oval
        fo_ = np.zeros((h, w), np.uint8)
        cv2.fillPoly(fo_, [(np.array(fit0['oval']) - np.array([X0, Y0])).astype(np.int32)], 1)
        fo_ = cv2.dilate(fo_, np.ones((int(fit0['fw'] * 0.16) | 1,) * 2, np.uint8))
        haze_ &= (1 - fo_)
        haze_ = cv2.morphologyEx(haze_, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        wh_ = cv2.GaussianBlur(cv2.dilate(haze_, np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 2.5)[..., None]
        part[..., :3] = (base[..., :3] * wh_ + part[..., :3] * (1 - wh_)).astype(np.uint8)
        # round 4 (「あごの下にもや」): the painted cell fades to the sheet's light grey under the chin — that fade was the haze.
        # The window now ENDS at the member's own jawline (the face oval, measured on this very picture) with a solid
        # edge; under the jaw the shared hood's neck shows, re-toned to the member's skin (faces/<id>-<view>-hood.webp)
        neck_skin = None
        if vid != 'side':
            try:
                fl_ = part[..., :3].astype(np.float32)
                big_ = cv2.resize(fl_.astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
                gw = facefit.measure(big_, trust=True)
                oval = (np.array(gw['oval']) / 2).astype(np.int32)
                neck_skin = np.array(gw['colours']['skin'], np.float32)
                mid_y = int(np.mean(oval[:, 1]))
                ov = np.zeros((h, w), np.uint8)
                cv2.fillPoly(ov, [oval], 1)
                ov = cv2.dilate(ov, np.ones((3, 3), np.uint8))
                rows_ = np.arange(h)[:, None]
                chin_y = int(gw['chin'][1] / 2)
                # the painted skin joined to the face (a rounder painted cheek than the landmark oval stays whole), down
                # to the chin — never the sheet's fade
                dsk_ = np.sqrt(((fl_ - neck_skin) ** 2).sum(2))
                sk_ = ((dsk_ < 58) & (part[..., 3] > 128)).astype(np.uint8)
                sk_ = cv2.morphologyEx(sk_, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
                n_s, l_s = cv2.connectedComponents(sk_)
                cid = l_s[min(h - 1, int(np.mean(oval[:, 1]))), min(w - 1, int(np.mean(oval[:, 0])))]
                skin_face = (l_s == cid) & (cid > 0) & (rows_ <= chin_y + 3)
                skin_face = cv2.morphologyEx(skin_face.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)) > 0
                keep_ = (rows_ < mid_y) | (ov > 0) | skin_face
                # the member's painted cheeks / jaw may reach past the shared window: they are added (their own pixels)
                newa_ = cv2.remap(art[..., 3], mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0) if art.shape[2] == 4 else np.full((h, w), 255, np.uint8)
                dsk2 = np.sqrt(((newrgb.astype(np.float32) - neck_skin) ** 2).sum(2))
                sk2 = ((dsk2 < 58) & (newa_ > 230) & (inside[..., 0] > 0.5)).astype(np.uint8)
                n2, l2 = cv2.connectedComponents(sk2 | skin_face.astype(np.uint8))
                ids2 = set(np.unique(l2[skin_face])) - {0}
                extra = np.isin(l2, list(ids2)) & (sk2 > 0) & (rows_ <= chin_y + 3) & (rows_ >= mid_y - 20)
                extra = cv2.morphologyEx(extra.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)) > 0
                a_bin = (((part[..., 3] > 128) & keep_) | extra).astype(np.float32)
                # round 5: the part stays the whole window (opaque) — see above
            except Exception as e:  # noqa: BLE001
                print(pid, vid, 'jaw fit failed', str(e)[:60])
        if neck_skin is not None:
            hp_ = next(p_ for p_ in v['parts'] if p_['id'] == 'hood')
            H_ = rgba(RIG / hp_['src']).copy()
            Hf = H_[..., :3].astype(np.float32)
            hsvH = cv2.cvtColor(H_[..., :3], cv2.COLOR_RGB2HSV).astype(np.float32)
            skinH = (((hsvH[..., 0] >= 3) & (hsvH[..., 0] <= 25)) & (hsvH[..., 1] > 45) & (hsvH[..., 2] > 70) & (H_[..., 3] > 128))
            # the neck: skin-hued hood pixels under the face window's middle, in the face's own column
            fy0_, fx0_ = Y0 - hp_['y'], X0 - hp_['x']
            colm = np.zeros(skinH.shape, bool)
            colm[max(0, fy0_ + h // 2):, max(0, fx0_ + w // 5):fx0_ + w * 4 // 5] = True
            nm = skinH & colm
            if nm.sum() > 30:
                ref_ = np.median(Hf[nm], 0)
                wgt = cv2.GaussianBlur(nm.astype(np.float32), (0, 0), 1.2)[..., None]
                Hf = Hf * (1 - wgt) + np.clip(Hf * (neck_skin / np.maximum(ref_, 1)), 0, 255) * wgt
                H_[..., :3] = Hf.astype(np.uint8)
            cv2.imwrite(str(RIG / 'faces' / f'{pid}-{vid}-hood.webp'), cv2.cvtColor(H_, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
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
    for v_, z_ in report_zoom.items():
        report.setdefault(v_, {})['zoom'] = z_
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


down_scale = {}
down_skin = {}
down_chin = {}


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
        # round 4 (「目がくり抜かれている」): background is only the plain grey CONNECTED to the cell's border — a light eye
        # white or highlight inside the head is never background
        near = (np.abs(cellp[..., :3].astype(int) - [214, 206, 196]).sum(2) < 70).astype(np.uint8)
        nlab, lab_ = cv2.connectedComponents(near)
        edge_ids = set(np.unique(np.concatenate([lab_[0], lab_[-1], lab_[:, 0], lab_[:, -1]]))) - {0}
        bg = np.isin(lab_, list(edge_ids))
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
        # round 4 (grey / brown smears beside the head): the painting's soft halo is not the head — the head is the
        # biggest solid piece (alpha > 230, holes closed), everything else goes
        sol = (al > 230).astype(np.uint8)
        nn, ll, stt, _ = cv2.connectedComponentsWithStats(sol)
        if nn > 1:
            big = 1 + int(np.argmax(stt[1:, cv2.CC_STAT_AREA]))
            keep_ = (ll == big).astype(np.uint8)
            # only SMALL holes are closed (a gap between a hair strand and the cheek is background, not a hole)
            inv = (1 - keep_).astype(np.uint8)
            nh, lh, sth, _ = cv2.connectedComponentsWithStats(inv)
            fill_ = keep_.copy()
            for j in range(1, nh):
                x_, y_, w_, h_, ar_ = sth[j]
                touches = x_ == 0 or y_ == 0 or x_ + w_ >= inv.shape[1] or y_ + h_ >= inv.shape[0]
                if not touches and ar_ < 600:
                    fill_[lh == j] = 1
            full[..., 3] = np.where(fill_ > 0, 255, 0).astype(np.uint8)
        # round 4 (「顔が不自然に大きい」 on hood down): the painted head is scaled about the neck so the member's face is
        # the shared hood-down face's size — measured on the front, the same scale for every view (one head)
        hb = next((b for b in v['bones'] if b['id'] == 'head'), None)
        if hb is not None:
            ax, ay = float(hb['x'] - hp['x']), float(hb['y'] - hp['y'])
            if vid == 'front':
                try:
                    def _fw(im_):
                        f_ = im_[..., :3].astype(np.float32) * (im_[..., 3:] / 255) + 228 * (1 - im_[..., 3:] / 255)
                        big_ = cv2.resize(f_.astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
                        return facefit.measure(big_, trust=True)['fw']
                    down_scale[pid] = float(np.clip(_fw(base) / _fw(full), 0.75, 1.1))
                except Exception:  # noqa: BLE001
                    down_scale[pid] = 1.0
            sc = down_scale.get(pid, 1.0)
            if abs(sc - 1) > 0.01:
                M_ = np.float32([[sc, 0, ax * (1 - sc)], [0, sc, ay * (1 - sc)]])
                full = cv2.warpAffine(full, M_, (full.shape[1], full.shape[0]), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
        # round 4 (「肩・首に謎の線、首元が破れている」): below the chin the member's layer is the SHARED head's own neck and
        # collar (its skin re-toned to the member's skin), with only the member's HAIR laid over it — so the collar is the
        # body's painting, never a torn copy; above the chin it is the member's painting; the two cross over 10 px
        if hb is not None:
            ny = int(hb['y'] - hp['y'])
            B = cv2.resize(base, (full.shape[1], full.shape[0])) if base.shape[:2] != full.shape[:2] else base.copy()
            # round 4: the shared neck under the head part is partly the ROBE's painting (its neck skin) — B is the robe and
            # the shared head together, so the re-toned skin covers all of the neck (a dark-skinned member got a light neck)
            rp_ = next((p_ for p_ in v['parts'] if p_['id'] == 'robe'), None)
            if rp_ is not None:
                R_ = rgba(ROOT / 'apps/web/public/rig/member-43d' / rp_['src'])
                can_ = np.zeros_like(B)
                ox_, oy_ = rp_['x'] - hp['x'], rp_['y'] - hp['y']
                y0_, x0_ = max(0, oy_), max(0, ox_)
                y1_, x1_ = min(B.shape[0], oy_ + R_.shape[0]), min(B.shape[1], ox_ + R_.shape[1])
                if y1_ > y0_ and x1_ > x0_:
                    can_[y0_:y1_, x0_:x1_] = R_[y0_ - oy_:y1_ - oy_, x0_ - ox_:x1_ - ox_]
                    ah_ = B[..., 3:].astype(np.float32) / 255
                    ar_ = can_[..., 3:].astype(np.float32) / 255
                    aa_ = ah_ + ar_ * (1 - ah_)
                    cc_ = (B[..., :3] * ah_ + can_[..., :3] * ar_ * (1 - ah_)) / np.maximum(aa_, 1e-3)
                    B = np.dstack([cc_.astype(np.uint8), (aa_ * 255).astype(np.uint8)])
            rgbf = full[..., :3].astype(np.float32)
            solid_ = full[..., 3] > 200
            ys_ = np.where(solid_.any(1))[0]
            t0_ = int(ys_.min()) if len(ys_) else 0
            band_ = full[t0_:t0_ + max(4, int((ny - t0_) * 0.2))]
            hp_px = band_[band_[..., 3] > 200][:, :3].astype(np.float32)
            hairc = np.median(hp_px, 0) if len(hp_px) else np.array([60, 40, 30], np.float32)
            # the member's skin and chin from their painted face (front / 3/4); else the neck line
            chin = ny
            skin_m = None
            if vid in ('front', 'q3'):
                try:
                    fl = rgbf * (full[..., 3:] / 255) + 228 * (1 - full[..., 3:] / 255)
                    gm = facefit.measure(cv2.resize(fl.astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC), trust=True)
                    chin = max(ny, int(gm['chin'][1] / 2) + 3)
                    skin_m = np.array(gm['colours']['skin'], np.float32)
                    down_skin[pid] = skin_m
                except Exception:  # noqa: BLE001
                    pass
            if vid == 'front':
                down_chin[pid] = chin - ny
            if vid in ('side', 'back'):
                # no landmarks on a profile or a back: the front's chin (below the neck line) holds for the whole head
                chin = ny + down_chin.get(pid, 0) + 6
            if skin_m is None:
                skin_m = down_skin.get(pid)
            # the shared neck re-toned to the member's skin (its light and shade kept)
            Bf = B[..., :3].astype(np.float32)
            w_ = np.zeros(B.shape[:2] + (1,), np.float32)
            skin_s = np.median(Bf[max(0, ny - 30):ny][B[max(0, ny - 30):ny, :, 3] > 200], 0) if (B[max(0, ny - 30):ny, :, 3] > 200).any() else None
            if skin_m is not None and skin_s is not None:
                # round 4: only the NECK is re-toned — skin-hued pixels (not the cream / red collar) inside the neck's own
                # column under the jaw; the collar keeps the body's colours exactly
                hsvB = cv2.cvtColor(np.clip(Bf, 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
                hueok = ((hsvB[..., 0] >= 3) & (hsvB[..., 0] <= 25)) | (hsvB[..., 0] >= 176)
                satok = (hsvB[..., 1] > 50) & (hsvB[..., 2] > 70)
                sk_ = (hueok & satok).astype(np.float32)
                srow = (full[max(0, ny - 8):ny + 2, :, 3] > 128) & (np.sqrt(((rgbf[max(0, ny - 8):ny + 2] - (skin_m if skin_m is not None else skin_s)) ** 2).sum(2)) < 70)
                cols_ = np.where(srow.any(0))[0]
                colm = np.zeros(B.shape[:2], np.float32)
                if len(cols_):
                    cw_ = cols_.max() - cols_.min()
                    colm[:, max(0, int(cols_.min() - 0.15 * cw_)):int(cols_.max() + 0.15 * cw_) + 1] = 1
                colm[:max(0, ny - 20)] = 0
                w_ = cv2.GaussianBlur(sk_ * colm, (0, 0), 1.2)[..., None]
                Bf = Bf * (1 - w_) + np.clip(Bf * (skin_m / np.maximum(skin_s, 1)), 0, 255) * w_
            # the member's hair below the chin: hair-coloured or dark, connected to the hair above the chin
            dh = np.sqrt(((rgbf - hairc) ** 2).sum(2))
            hairm = (((dh < 75) | (rgbf.mean(2) < max(60, float(hairc.mean()) + 20))) & solid_).astype(np.uint8)
            nl, lb = cv2.connectedComponents(hairm)
            above_ids = set(np.unique(lb[max(0, chin - 12):chin][hairm[max(0, chin - 12):chin] > 0])) - {0}
            hair_below = np.isin(lb, list(above_ids))
            rows = np.arange(full.shape[0])[:, None]
            # above the chin: the member's painting; below it: ONLY their hair — the neck and the collar are the shared
            # body's (re-toned skin), so there is one collar, never two; the chin line is softened over a few px
            am = full[..., 3].astype(np.float32) / 255
            wm = np.clip((chin + 3 - rows) / 6, 0, 1)
            # the member painting's OWN collar (robe red / cream / lining, joined to the bottom) is dropped even above the
            # chin line — the shared collar shows there instead (one collar)
            hsv_ = cv2.cvtColor(np.clip(rgbf, 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
            robe_ = (((hsv_[..., 0] < 8) | (hsv_[..., 0] > 168)) & (hsv_[..., 1] > 110) & (hsv_[..., 2] > 60)).astype(np.uint8)
            robe_ = cv2.morphologyEx(robe_, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
            nrb, lrb, srb, _ = cv2.connectedComponentsWithStats(robe_)
            ybot_ = int(np.where((full[..., 3] > 128).any(1))[0].max()) if (full[..., 3] > 128).any() else full.shape[0]
            # only pieces reaching the bottom of the painting (the collar, never the lips), and only just above the chin
            low_ids = [j for j in range(1, nrb) if srb[j, cv2.CC_STAT_TOP] + srb[j, cv2.CC_STAT_HEIGHT] >= ybot_ - 12 and srb[j, cv2.CC_STAT_AREA] > 80]
            own_collar = np.isin(lrb, low_ids) & (rows > chin - 30)
            own_collar = cv2.dilate(own_collar.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
            wm = np.where(own_collar & ~hair_below, 0.0, wm)
            wm = cv2.GaussianBlur(wm.astype(np.float32), (0, 0), 1.5)
            hb_ = cv2.GaussianBlur((hair_below & (rows > chin - 6)).astype(np.float32), (0, 0), 0.8)
            keep_m = np.maximum(wm, hb_) * am
            # where the shared head does not reach (its painted neck is narrower), the member's own pixels stay — never a
            # see-through gap
            ab = np.where(B[..., 3] > 100, 1.0, 0.0) * (1 - wm)
            out_a = keep_m + ab * (1 - keep_m)
            out_rgb = (rgbf * keep_m[..., None] + Bf * (ab * (1 - keep_m))[..., None]) / np.maximum(out_a[..., None], 1e-3)
            full = np.dstack([np.clip(out_rgb, 0, 255).astype(np.uint8), (out_a * 255).astype(np.uint8)])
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
                # the window's own outline, holes filled (no eye-shaped holes: 「目がくり抜かれて見える」)
                wa = (fw_[..., 3] > 20).astype(np.uint8)
                cs2, _ = cv2.findContours(wa, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
                wf = np.zeros_like(wa)
                cv2.drawContours(wf, cs2, -1, 255, -1)
                wf = np.maximum(wf, fw_[..., 3]) if False else np.where(wf > 0, np.maximum(fw_[..., 3], np.where(cv2.erode(wf, np.ones((7, 7), np.uint8)) > 0, 255, fw_[..., 3])), 0)
                crop[..., 3] = np.minimum(crop[..., 3], wf.astype(np.uint8))
                cv2.imwrite(str(out / f'{pid}-{vid}.webp'), cv2.cvtColor(crop, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
    print('down', pid)


BG_TOL = 60  # L1 distance to the sheet's grey that counts as background (tight for pale hair)


def paste_down2(pid, ears, tol=None):
    global BG_TOL
    if tol:
        BG_TOL = tol
    """round 5 (client 2026-12-14: hood down as ONE coherent painting): art/down2-<id> (the member's whole head — face,
    own hair, the chosen ears, neck — painted together per view) → ONE head part per view
    (member-43d/faces/<id>-head-<ears>-<view>.webp) listed in faces/<id>-ears-<ears>.json with `oneHead`: the app then
    shows this part INSTEAD of the shared head, face window and ear parts. Cut: the sheet's plain grey joined to the
    cell's border is background; below the neck line the painting's own collar / robe / brooch is dropped (the shared
    robe shows there), the member's hair and neck stay."""
    rig = json.load(open(ROOT / 'apps/web/public/rig/member-43d/rig.json'))
    place = json.load(open(SRC / f'heads-down2-{ears}.json'))
    art = rgba(ART / f'down2-{pid}.jpg')
    if art.shape[:2] != (1024, 1536):
        art = cv2.resize(art, (1536, 1024), interpolation=cv2.INTER_CUBIC)
    out = ROOT / 'apps/web/public/rig/member-43d/faces'
    res = {'oneHead': True}
    for vid, pl in place.items():
        v = rig['views'][vid]
        hp = next(p for p in v['parts'] if p['id'] == 'hood')
        hb = next(b for b in v['bones'] if b['id'] == 'head')
        cell = art[pl['oy']:pl['oy'] + pl['h'], pl['ox']:pl['ox'] + pl['w'], :3]
        img = cv2.resize(cell, (pl['cw'], pl['ch']), interpolation=cv2.INTER_AREA)
        H, W = img.shape[:2]
        cx0, cy0 = pl['cx'] + hp['x'], pl['cy'] + hp['y']
        f = img.astype(np.int32)
        hsv = cv2.cvtColor(img, cv2.COLOR_RGB2HSV).astype(np.int32)
        hue, sat, val = hsv[..., 0], hsv[..., 1], hsv[..., 2]
        near = (np.abs(f - [212, 206, 194]).sum(2) < BG_TOL).astype(np.uint8)
        n, lab = cv2.connectedComponents(near)
        ids = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        fg = (~np.isin(lab, list(ids))).astype(np.uint8)
        fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        rows = np.arange(H)[:, None]
        line = int(hb['y'] - cy0 - 34)
        # the robe's cloth and trim, the brooch and its pearls
        red = ((hue <= 8) | (hue >= 170)) & (sat > 120) & (val > 70)
        cream = (val > 172) & (sat < 85)
        blue = (hue >= 95) & (hue <= 132) & (sat > 90)
        metal = (sat < 55) & (val > 95) & (val <= 172)
        # the member's skin (the face's middle on the front; the other views use the front's): the neck is never cloth
        if vid == 'front':
            mid = img[int(H * 0.50):int(H * 0.60), int(W * 0.42):int(W * 0.58)].reshape(-1, 3)
            res['_skin'] = [float(c) for c in np.median(mid, 0)]
        sk = np.array(res.get('_skin', [230, 170, 130]), np.float32)
        skh = cv2.cvtColor(np.uint8([[sk]]), cv2.COLOR_RGB2HSV)[0, 0].astype(np.int32)
        dh = np.minimum(np.abs(hue - skh[0]), 180 - np.abs(hue - skh[0]))
        skin = ((np.abs(f - sk).sum(2) < 95) | ((dh <= 5) & (np.abs(sat - skh[1]) < 55) & (val > skh[2] * 0.55) & (val < skh[2] * 1.08))).astype(np.uint8)
        skin = cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        # only the skin joined to the face above the line (the neck), in the head's own column
        ns, ls = cv2.connectedComponents(skin)
        up_ids = set(np.unique(ls[max(0, line - 40):line])) - {0}
        neck = (np.isin(ls, list(up_ids)) & (np.abs(np.arange(W)[None, :] - (hb['x'] - cx0)) < W * 0.22)).astype(np.uint8)
        # cream / metal (trim, pearls) only where it lies on the red cloth — a pale beard or hair is never cloth
        redn = cv2.dilate(red.astype(np.uint8), np.ones((31, 31), np.uint8))
        pale = (cream | metal).astype(np.uint8)
        npale, lpale = cv2.connectedComponents(pale)
        for i in range(1, npale):
            comp_ = lpale == i
            if (redn[comp_] > 0).mean() < 0.7:
                pale[comp_] = 0
        cloth = ((red | (pale > 0) | blue) & (rows > line) & (neck == 0)).astype(np.uint8)
        cloth = cv2.morphologyEx(cloth, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)) & (1 - neck)
        cloth[:line + 1] = 0
        # the member's hair and skin colours (the top of the head; the face's middle)
        top = img[int(H * 0.22):int(H * 0.34), int(W * 0.35):int(W * 0.65)].reshape(-1, 3)
        hair = np.median(top[top.sum(1) < 330], 0) if (top.sum(1) < 330).any() else np.median(top, 0)
        dark_hair = hair.sum() < 150 and (hair.max() - hair.min()) < 28
        if not dark_hair:
            # the lowered hood's dark neutral lining round the neck is not this member's (coloured) hair
            lining = ((val < 92) & (sat < 80) & (rows > line)).astype(np.uint8)
            cloth |= cv2.morphologyEx(lining, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        keep = fg & (1 - cloth)
        # below the line only what is joined to the head above it (hair strands, the neck)
        n2, lab2 = cv2.connectedComponents(keep)
        ids2 = set(np.unique(lab2[:max(1, line)])) - {0}
        keep = (np.isin(lab2, list(ids2)) & (keep > 0)).astype(np.uint8)
        keep = cv2.morphologyEx(keep, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        keep = (cv2.medianBlur(keep * 255, 7) > 127).astype(np.uint8)
        n3, lab3, st3, _ = cv2.connectedComponentsWithStats(keep)
        big = max(range(1, n3), key=lambda i: st3[i, cv2.CC_STAT_AREA])
        keep = (lab3 == big).astype(np.uint8)
        # holes inside the head closed above the line (an eye white is never see-through)
        cs, _ = cv2.findContours(keep[:line], cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        solid = np.zeros((line, W), np.uint8)
        cv2.drawContours(solid, cs, -1, 1, -1)
        keep[:line] = solid
        a8 = (keep * 255).astype(np.uint8)
        # no light fringe: the edge pulled in by a pixel, its colour taken from just inside
        inner = cv2.erode(a8, np.ones((3, 3), np.uint8))
        edge = (a8 > 0) & (inner < 255)
        fill = cv2.dilate(np.where(inner[..., None] == 255, img, 0).astype(np.uint8), np.ones((5, 5), np.uint8))
        rgb = np.where(edge[..., None] & (fill.sum(2, keepdims=True) > 0), fill, img)
        a8 = cv2.GaussianBlur(inner, (0, 0), 0.8)
        ys, xs = np.where(a8 > 8)
        x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
        full = np.dstack([rgb, a8])[y0:y1, x0:x1]
        name = f'{pid}-head-{ears}-{vid}.webp'
        cv2.imwrite(str(out / name), cv2.cvtColor(full, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
        res[vid] = dict(bones=[], parts=[dict(id='head1', src=f'faces/{name}', x=cx0 + x0, y=cy0 + y0, w=x1 - x0, h=y1 - y0, z=5.5, bones=['head'], grid=[3, 4])],
                        hair=[int(c) for c in hair], line=cy0 + line)
    res.pop('_skin', None)
    json.dump(res, open(out / f'{pid}-ears-{ears}.json', 'w'), separators=(',', ':'))
    print('down2', pid, ears)


if __name__ == '__main__':
    if sys.argv[1] == 'sheet':
        sheet()
    elif sys.argv[1] == 'sheet-down':
        sheet_down()
    elif sys.argv[1] == 'paste-down2':
        paste_down2(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == 'paste-down':
        for pid in sys.argv[2:]:
            paste_down(pid)
    else:
        rep = {pid: paste(pid) for pid in sys.argv[2:]}
        json.dump(rep, open(SRC / 'face-qa.json', 'w'), indent=1)
        for pid, r in rep.items():
            print(pid, {v: ('OK' if x.get('ok') else 'NG') for v, x in r.items()})


def sheet_down2(pid, ears):
    """round 4 (client 2026-12-14: hood down as ONE coherent painting): the four hood-down heads of the shared body WITH
    the chosen animal ears (structure: head, ears, neck, collar), each cropped tight to head + ears + collar and enlarged
    to fill its cell — so the painter repaints face, own hair and ears together at about twice the old resolution"""
    import preview43
    rig = json.load(open(ROOT / 'apps/web/public/rig/member-43d/rig.json'))
    S = np.zeros((1024, 1536, 4), np.uint8)
    S[..., :3] = (214, 206, 196)
    S[..., 3] = 255
    M = np.zeros((1024, 1536, 3), np.uint8)
    place = {}
    for i, vid in enumerate(['front', 'q3', 'side', 'back']):
        v = rig['views'][vid]
        hp = next(p for p in v['parts'] if p['id'] == 'hood')
        hb = next(b for b in v['bones'] if b['id'] == 'head')
        comp = preview43.compose('member-43d', '-', ears, vid)
        a = comp[..., 3]
        # the crop: from the ears' tips to a little below the collar line, around the head
        cy1 = int(hb['y'] + 140)
        top_rows = np.where((a[:hb['y']] > 40).any(1))[0]
        cy0 = int(max(0, (top_rows.min() if len(top_rows) else hp['y']) - 16))
        cols = np.where((a[cy0:hb['y'] - 20] > 40).any(0))[0]
        cx0, cx1 = int(cols.min()) - 30, int(cols.max()) + 30
        cw, ch = cx1 - cx0, cy1 - cy0
        cell = 384
        k = min((cell - 12) / cw, 960 / ch)
        rgb = comp[cy0:cy1, cx0:cx1, :3] * (a[cy0:cy1, cx0:cx1, None] / 255) + np.array([214, 206, 196]) * (1 - a[cy0:cy1, cx0:cx1, None] / 255)
        c = cv2.resize(rgb.astype(np.uint8), None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
        ox, oy = i * cell + (cell - c.shape[1]) // 2, (1024 - c.shape[0]) // 2
        S[oy:oy + c.shape[0], ox:ox + c.shape[1], :3] = c
        M[oy:oy + c.shape[0], ox:ox + c.shape[1]] = 255
        # in head-part px: the crop's origin and size (paste_down maps the cell back there)
        place[vid] = dict(ox=ox, oy=oy, k=k, w=c.shape[1], h=c.shape[0], cx=cx0 - hp['x'], cy=cy0 - hp['y'], cw=cw, ch=ch)
    cv2.imwrite(str(SRC / f'heads-down2-{ears}.png'), cv2.cvtColor(S, cv2.COLOR_RGBA2BGRA))
    cv2.imwrite(str(SRC / 'heads-down2-mask.png'), M)
    json.dump(place, open(SRC / f'heads-down2-{ears}.json', 'w'))
    print('sheet', SRC / f'heads-down2-{ears}.png')
