"""Member look 4.3 (client 2026-12-14): cut the painted sheets into the production rig `member-43`.

Sheets (design/style-ac/rig/m43/art, 1536x1024, transparent):
  turn2      front / 3/4 / side / back — the master
  noarms     the same four without arms (the hidden robe under the sleeves)
  ears-<k>   the same four with <k> ears on the hood (fox cat rabbit bear hamster)
  poses      fly / sit / point          walk  four walk frames (3/4)          arms  wave / point (front)
Every turnaround sheet shares the master's figure columns, so one crop per view lines all of them up.
Writes apps/web/public/rig/member-43/{rig.json, <view>/<part>.webp, ears/<kind>.json} and src/fit-<view>.json.
    python3 cut43.py
"""
import json, os, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
ROOT = HERE.parents[4]
ART = HERE.parent / 'art'
# `python3 cut43.py down` cuts the hood-down set (down, down-noarms, down-ears-<k>) into member-43d
DOWN = len(sys.argv) > 1 and sys.argv[1] == 'down'
SUFFIX = '-down' if DOWN else ''
OUT = ROOT / ('apps/web/public/rig/member-43d' if DOWN else 'apps/web/public/rig/member-43')
MASTER, NOARMS, EARP = ('down', 'down-noarms', 'down-ears-') if DOWN else ('turn3', 'noarms', 'ears-')
S = 2.0          # sheet px -> view px
VIEWS = ['front', 'q3', 'side', 'back']
EARS = ['fox', 'cat', 'rabbit', 'bear', 'hamster']
CHECKS = {}


# round 2 (2026-12-14, 「体の絵が少しぼやける」): M43_UP=1 cuts from the upscaled sheets (art/up-<name>.jpg, Runware
# imageUpscale ×2 of every layer alike, blended with the plain enlargement to keep the canvas texture) — the view
# pixels stay the same, they are simply drawn from twice as many painted pixels
UP = os.environ.get('M43_UP') == '1'
MG = 2 if UP else 1  # sheet-pixel margins, so the views keep their exact size
if UP:
    S = 1.0


def load(name):
    p = ART / f'{name}.alpha.png'
    if not p.exists():
        return None
    im = cv2.cvtColor(cv2.imread(str(p), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA)
    if UP:
        import up43
        big = up43.load_up(name)
        if big is None:
            big = cv2.resize(im, None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4)
            print('no upscale for', name)
        else:
            # 65 % the upscaler's crisp lines, 35 % the plain enlargement (its canvas grain)
            plain = cv2.resize(im, None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
            big = big.astype(np.float32)
            big[..., :3] = big[..., :3] * 0.65 + plain[..., :3] * 0.35
            big = np.clip(big, 0, 255).astype(np.uint8)
        return big
    return im


def columns(alpha, n):
    """n figure column ranges from the alpha's column profile (gaps between figures)"""
    prof = (alpha > 40).sum(0).astype(float)
    on = prof > 2
    segs, x = [], 0
    W = len(prof)
    while x < W:
        if on[x]:
            s = x
            while x < W and on[x]:
                x += 1
            segs.append([s, x])
        x += 1
    # merge tiny gaps until n
    while len(segs) > n:
        gaps = [segs[i + 1][0] - segs[i][1] for i in range(len(segs) - 1)]
        i = int(np.argmin(gaps))
        segs[i] = [segs[i][0], segs[i + 1][1]]
        del segs[i + 1]
    return segs


def save(rgba, path, box):
    x0, y0, x1, y1 = box
    crop = rgba[y0:y1, x0:x1]
    os.makedirs(path.parent, exist_ok=True)
    cv2.imwrite(str(path), cv2.cvtColor(crop, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])


def bbox(a, thr=8):
    ys, xs = np.where(a > thr)
    if not len(xs):
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def up(img):
    if UP:
        return img.copy()
    big = cv2.resize(img, None, fx=S, fy=S, interpolation=cv2.INTER_LANCZOS4)
    # a light unsharp so the upscaled brush texture keeps its bite
    rgb = big[..., :3].astype(np.float32)
    blur = cv2.GaussianBlur(rgb, (0, 0), 1.2)
    big[..., :3] = np.clip(rgb * 1.35 - blur * 0.35, 0, 255).astype(np.uint8)
    return big


def feather(mask, r):
    m = mask.astype(np.float32)
    return cv2.GaussianBlur(m, (0, 0), r) if r > 0 else m


def with_alpha(rgba, keep):
    out = rgba.copy()
    out[..., 3] = (out[..., 3].astype(np.float32) * np.clip(keep, 0, 1)).astype(np.uint8)
    return out


def main():
    master = load(MASTER)
    noarms = load(NOARMS)
    segs = columns(master[..., 3], 4)
    sheets = {k: load(k) for k in [MASTER, NOARMS] + [f'{EARP}{e}' for e in EARS]}
    # the shared top: the tallest thing above the figures (rabbit ears) over all sheets
    tops = [bbox(s[..., 3])[1] for s in sheets.values() if s is not None]
    y_top = max(0, min(tops) - 12 * MG)
    y_bot = min(master.shape[0], bbox(master[..., 3])[3] + 8 * MG)
    import facefit
    rig = {'id': OUT.name, 'height': 0, 'views': {}}
    ears_out = {e: {} for e in EARS}
    fits = {}
    for vi, vid in enumerate(VIEWS):
        x0 = max(0, segs[vi][0] - 30 * MG)
        x1 = min(master.shape[1], segs[vi][1] + 30 * MG)
        crop = lambda s: up(s[y_top:y_bot, x0:x1])
        M = crop(master)
        H, W = M.shape[:2]
        a = M[..., 3]
        ground = bbox(a)[3] - 2
        cols = np.where(a.max(0) > 40)[0]
        cx = int((cols.min() + cols.max()) / 2)
        # the face (not on the back): landmarks on the painted view
        fit = None
        if vid != 'back':
            rgb = M[..., :3].copy()
            rgb[a < 30] = 40
            try:
                top = bbox(a)[1]
                hh = int((ground - top) * 0.38)
                fit = facefit.measure_in(rgb, (cx - hh, top, cx + hh, top + hh), 3.0)
            except ValueError as e:
                print(vid, 'face:', e)
        if fit:
            neck_y = int(fit['chin'][1] + fit['fh'] * 0.06)
            neck_x = int(fit['chin'][0])
            fits[vid] = fit
        else:
            ref = rig['views']['front']
            # the back: the same neck height over the ground as the front
            neck_y = int(ground - (ref['ground'] - ref['bones'][3]['y']))
            neck_x = cx
        # arms: on the master but not on the armless sheet (alpha gone, or the colour changed a lot)
        parts, bones = [], []
        bones += [dict(id='root', x=cx, y=ground), dict(id='body', parent='root', x=cx, y=int(neck_y + (ground - neck_y) * 0.45), tx=cx, ty=ground - 40),
                  dict(id='chest', parent='body', x=cx, y=int(neck_y + (ground - neck_y) * 0.18), tx=neck_x, ty=neck_y),
                  dict(id='head', parent='chest', x=neck_x, y=neck_y, tx=neck_x, ty=int(neck_y - (ground - neck_y) * 0.3))]
        body_src = M
        arm_masks = []
        if noarms is not None:
            N = crop(noarms)
            na = N[..., 3].astype(np.float32) / 255
            ma = a.astype(np.float32) / 255
            diff = np.abs(M[..., :3].astype(np.float32) - N[..., :3].astype(np.float32)).sum(2)
            arm = ((ma > 0.5) & ((na < 0.35) | ((diff > 90) & (na > 0.35)))).astype(np.uint8)
            arm[: neck_y + 10] = 0
            arm = cv2.morphologyEx(arm, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
            n, lab, st, _ = cv2.connectedComponentsWithStats(arm)
            comps = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 0.004 * H * W]
            for i in sorted(comps, key=lambda i: st[i, cv2.CC_STAT_LEFT]):
                m = cv2.dilate((lab == i).astype(np.uint8), np.ones((9, 9), np.uint8))
                arm_masks.append(m)
            body_src = N
        # the body: the armless robe below the neck (a soft cut, overlapped by the head)
        yy = np.arange(H)[:, None].repeat(W, 1)
        body_keep = np.clip((yy - (neck_y - 0.03 * H)) / (0.02 * H), 0, 1)
        if DOWN:
            # round 2 (2026-12-14, the grey band at the shoulders): the robe is fully opaque well above where the head's
            # soft lower edge fades out, so that fade lies over painted collar, never over nothing
            body_keep = np.clip((yy - (neck_y - 0.09 * H)) / (0.02 * H), 0, 1)
        body = with_alpha(body_src, body_keep)
        bb = bbox(body[..., 3])
        save(body, OUT / vid / 'robe.webp', bb)
        parts.append(dict(id='robe', src=f'{vid}/robe.webp', x=bb[0], y=bb[1], w=bb[2] - bb[0], h=bb[3] - bb[1], z=1, grid=[6, 10],
                          bones=['body', 'chest'], sway=dict(amp=4, **{'from': 'top'}), breathe=neck_y + (ground - neck_y) * 0.25))
        # arms: sleeves with hands, skinned to shoulder / elbow / hand bones from the mask's shape
        for k, m in enumerate(arm_masks):
            side = 'r' if (np.where(m)[1].mean() < cx) else 'l'
            if any(p['id'] == f'arm_{side}' for p in parts):
                side = 'l' if side == 'r' else 'r'
            ys, xs = np.where(m > 0)
            top = ys.min()
            sx = int(xs[ys < top + 25].mean())
            hy = ys.max()
            hx = int(xs[ys > hy - 25].mean())
            ex, ey = int(sx + (hx - sx) * 0.5), int(top + (hy - top) * 0.5)
            bones += [dict(id=f'arm_{side}', parent='chest', x=sx, y=int(top + 8), tx=ex, ty=ey),
                      dict(id=f'fore_{side}', parent=f'arm_{side}', x=ex, y=ey, tx=hx, ty=int(hy - (hy - ey) * 0.2)),
                      dict(id=f'hand_{side}', parent=f'fore_{side}', x=hx, y=int(hy - (hy - ey) * 0.2), tx=hx, ty=hy)]
            sl = with_alpha(M, feather(m, 1.2))
            b = bbox(sl[..., 3])
            save(sl, OUT / vid / f'arm_{side}.webp', b)
            parts.append(dict(id=f'arm_{side}', src=f'{vid}/arm_{side}.webp', x=b[0], y=b[1], w=b[2] - b[0], h=b[3] - b[1], z=3, grid=[4, 8],
                              bones=[f'arm_{side}', f'fore_{side}', f'hand_{side}'], sway=dict(amp=2.5, **{'from': 'top'})))
        # check: no lowered sleeve baked into the body — where an arm rests, the body part must be the armless painting,
        # not the master's sleeve (the lab bug of 2026-12-14). Share of the arm's rest area where the body still looks
        # like the sleeve (close to the master, far from the armless painting); must be ≤ 2 %.
        if arm_masks:
            leftover = []
            for m in arm_masks:
                r = (m > 0) & (a > 128)
                bm = body[..., :3].astype(np.float32)
                dm = np.abs(bm - M[..., :3].astype(np.float32)).sum(2)
                dn = np.abs(bm - N[..., :3].astype(np.float32)).sum(2)
                differs = np.abs(M[..., :3].astype(np.float32) - N[..., :3].astype(np.float32)).sum(2) > 60
                bad = r & differs & (body[..., 3] > 128) & (dm < dn)
                leftover.append(round(float(bad.sum()) / max(1, int((r & differs).sum())), 4))
            CHECKS.setdefault('arms', {})[vid] = leftover
        # the head: the hood and face above the neck, with an overlap that hides the seam when it tilts
        head_keep = np.clip(((neck_y + 0.035 * H) - yy) / (0.025 * H), 0, 1)
        head = with_alpha(M, head_keep)
        # anything of the arms raised above the neck stays with the arms
        for m in arm_masks:
            head[..., 3] = np.where(m > 0, 0, head[..., 3])
        hb = bbox(head[..., 3])
        if DOWN:
            # hood down: the head part's box is grown (sides and down to the shoulders) so a member's own longer hair
            # painted later fits in the same box (the renderer swaps a part's picture at the part's box)
            gw, gh = hb[2] - hb[0], hb[3] - hb[1]
            # round 2: grown upward too (a member's hair is often fuller than the shared head; its top was cut flat)
            hb = (max(0, hb[0] - int(gw * 0.3)), max(0, hb[1] - int(gh * 0.22)), min(W, hb[2] + int(gw * 0.3)), min(H, hb[3] + int(gh * 0.6)))
            head[..., 3] = np.where(yy > neck_y + 0.035 * H, 0, head[..., 3])
        save(head, OUT / vid / 'hood.webp', hb)
        parts.append(dict(id='hood', src=f'{vid}/hood.webp', x=hb[0], y=hb[1], w=hb[2] - hb[0], h=hb[3] - hb[1], z=5, grid=[3, 3], bones=['head']))
        # the face window: the painted face oval (grown a little), its own part so a member's face replaces it
        face = None
        if not fit and vid == 'side' and 'front' in fits:
            # a profile has no landmarks: the window is the skin-coloured area inside the hood (the front's skin colour)
            sk = np.array(fits['front']['colours']['skin'], np.float32)
            d = np.abs(M[..., :3].astype(np.float32) - sk).sum(2)
            m = ((d < 70) & (a > 200)).astype(np.uint8)
            m[neck_y + 10:] = 0
            n, lab, st, _ = cv2.connectedComponentsWithStats(m)
            if n > 1:
                i = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
                fm = cv2.morphologyEx((lab == i).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
                fm = cv2.dilate(fm, np.ones((9, 9), np.uint8))
                fp = with_alpha(M, feather(fm, 2))
                fb = bbox(fp[..., 3])
                save(fp, OUT / vid / 'face.webp', fb)
                parts.append(dict(id='face', src=f'{vid}/face.webp', x=fb[0], y=fb[1], w=fb[2] - fb[0], h=fb[3] - fb[1], z=6, grid=[2, 2], bones=['head'], face=True))
                ys, xs = np.where(fm > 0)
                cs, _ = cv2.findContours(fm, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
                cnt = max(cs, key=cv2.contourArea)[:, 0, :]
                fits['side'] = dict(profile=True, box=list(fb), oval=[[float(x), float(y)] for x, y in cnt],
                                    fw=float(xs.max() - xs.min()), fh=float(ys.max() - ys.min()), chin=[float(xs.mean()), float(ys.max())], colours=fits['front']['colours'])
        if fit:
            fm = np.zeros((H, W), np.uint8)
            cv2.fillPoly(fm, [np.array(fit['oval'], np.int32)], 1)
            # with the skin-coloured area joined to it: on a 3/4 view the landmark oval cuts the far cheek and eye
            sk = np.array(fit['colours']['skin'], np.float32)
            skin = ((np.abs(M[..., :3].astype(np.float32) - sk).sum(2) < 80) & (a > 200)).astype(np.uint8)
            skin[neck_y + 10:] = 0
            near = cv2.dilate(fm, np.ones((int(fit['fw'] * 0.35) | 1,) * 2, np.uint8))
            n2, lab2, st2, _ = cv2.connectedComponentsWithStats(skin & near)
            for i in range(1, n2):
                if st2[i, cv2.CC_STAT_AREA] > 0.02 * fm.sum():
                    fm |= (lab2 == i).astype(np.uint8)
            fm = cv2.morphologyEx(fm, cv2.MORPH_CLOSE, np.ones((int(fit['fw'] * 0.12) | 1,) * 2, np.uint8))
            fm = cv2.dilate(fm, np.ones((int(fit['fw'] * 0.06) | 1,) * 2, np.uint8))
            if not DOWN:
                # round 3 (client 2026-12-14: 「話すとおでこに切れ目の線」): the window reaches up and out to the hood's own
                # rim — everything inside the hood opening above the chin that is not the hood's cloth or trim — so its
                # edge lies along the rim (a real edge in the painting), never across the forehead or the bangs
                rgbf = M[..., :3].astype(np.float32)
                r_, g_, b_ = rgbf[..., 0], rgbf[..., 1], rgbf[..., 2]
                cloth = ((r_ > 85) & (r_ > g_ * 1.45) & (r_ > b_ * 1.45)) | ((r_ > 175) & (g_ > 150) & (b_ > 130) & (np.abs(r_ - g_) < 70))
                opening = ((~cloth) & (a > 200)).astype(np.uint8)
                ybot = int(fit['chin'][1] + fit['fh'] * 0.35)
                opening[ybot:] = 0
                opening[:max(0, int(fit['chin'][1] - fit['fh'] * 2.6))] = 0
                opening = cv2.morphologyEx(opening, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
                n3, lab3, _, _ = cv2.connectedComponentsWithStats(opening)
                touch = set(np.unique(lab3[cv2.dilate(fm, np.ones((5, 5), np.uint8)) > 0])) - {0}
                for i in touch:
                    fm |= (lab3 == i).astype(np.uint8)
                fm = cv2.morphologyEx(fm, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
                # holes closed: no transparent spot can ever open inside the window (the 「目がくり抜かれた」 look)
                cs_, _ = cv2.findContours(fm, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
                fm = np.zeros_like(fm)
                cv2.drawContours(fm, cs_, -1, 1, -1)
            fa_ = feather(fm, 2)
            if not DOWN:
                # the window's lower edge (in the hood's shadow under the chin) fades out over a fifth of the face height
                yy_ = np.arange(H)[:, None].astype(np.float32)
                fa_ = fa_ * np.clip((ybot - yy_) / (fit['fh'] * 0.2), 0, 1)
            fp = with_alpha(M, fa_)
            fb = bbox(fp[..., 3])
            save(fp, OUT / vid / 'face.webp', fb)
            parts.append(dict(id='face', src=f'{vid}/face.webp', x=fb[0], y=fb[1], w=fb[2] - fb[0], h=fb[3] - fb[1], z=6, grid=[2, 2], bones=['head'], face=True))
            e0, e1 = fit['eyes']
            ec = lambda e: [float(np.mean([p[0] for p in e['up'] + e['lo']])), float(np.mean([p[1] for p in e['up'] + e['lo']]))]
            face = dict(eyes=[ec(e0), ec(e1)], eyeW=float(np.linalg.norm(np.array(e0['up'][-1]) - np.array(e0['up'][0]))),
                        mouth=[float((fit['corners'][0][0] + fit['corners'][1][0]) / 2), float((fit['corners'][0][1] + fit['corners'][1][1]) / 2)],
                        mouthW=float(np.linalg.norm(np.array(fit['corners'][1]) - np.array(fit['corners'][0]))),
                        skin=[int(c) for c in fit['colours']['skin']], bone='head', box=list(fb))
        v = dict(id=vid, w=W, h=H, ground=ground, cx=cx, bones=bones, parts=parts)
        if face:
            v['face'] = face
        rig['views'][vid] = v
        if vid == 'front':
            rig['height'] = int(ground - bbox(a)[1])
        # ears: on the ear sheet, outside the master's hood (the ears) + where the hood itself was repainted (the cap)
        for e in EARS:
            s = sheets.get(f'{EARP}{e}')
            if s is None:
                continue
            E = crop(s)
            ea = E[..., 3].astype(np.float32) / 255
            ear = ((ea > 0.45) & (a < 90)).astype(np.uint8)
            ear[neck_y:] = 0
            ear = cv2.morphologyEx(ear, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
            n, lab, st, _ = cv2.connectedComponentsWithStats(ear)
            comps = sorted([i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 30], key=lambda i: -st[i, cv2.CC_STAT_AREA])[:2]
            dif = (np.abs(E[..., :3].astype(np.float32) - M[..., :3].astype(np.float32)).sum(2) > 60) & (a > 90) & (ea > 0.5)
            dif[neck_y - int(0.06 * H):] = False
            if fit:
                fm2 = np.zeros((H, W), np.uint8)
                cv2.fillPoly(fm2, [np.array(fit['oval'], np.int32)], 1)
                dif &= ~(cv2.dilate(fm2, np.ones((15, 15), np.uint8)) > 0)
            dif = cv2.morphologyEx(dif.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
            out = {'bones': [], 'parts': []}
            if dif.sum() > 50:
                cap = with_alpha(E, feather(cv2.dilate(dif, np.ones((11, 11), np.uint8)), 3))
                cb = bbox(cap[..., 3], 20)
                save(cap, OUT / 'ears' / f'{e}-{vid}-cap.webp', cb)
                out['parts'].append(dict(id='ear_cap', src=f'ears/{e}-{vid}-cap.webp', x=cb[0], y=cb[1], w=cb[2] - cb[0], h=cb[3] - cb[1], z=5.2, bones=['head'], grid=[2, 2]))
            for i in sorted(comps, key=lambda i: st[i, cv2.CC_STAT_LEFT]):
                m = cv2.dilate((lab == i).astype(np.uint8), np.ones((5, 5), np.uint8))
                ys, xs = np.where(m > 0)
                side = 'r' if xs.mean() < neck_x else 'l'
                if any(b['id'] == f'ear_{side}' for b in out['bones']):
                    side = 'l' if side == 'r' else 'r'
                ep = with_alpha(E, feather(m, 1))
                b = bbox(ep[..., 3], 20)
                save(ep, OUT / 'ears' / f'{e}-{vid}-{side}.webp', b)
                base_y = ys.max()
                base_x = float(xs[ys > base_y - 12].mean())
                out['bones'].append(dict(id=f'ear_{side}', parent='head', x=round(base_x, 1), y=float(base_y), tx=round(float(xs[ys < ys.min() + 10].mean()), 1), ty=float(ys.min())))
                out['parts'].append(dict(id=f'ear_{side}', src=f'ears/{e}-{vid}-{side}.webp', x=b[0], y=b[1], w=b[2] - b[0], h=b[3] - b[1], z=5.5, bones=[f'ear_{side}'], grid=[3, 4]))
            ears_out[e][vid] = out
        print(vid, W, H, 'ground', ground, 'neck', neck_y, 'arms', len(arm_masks), 'face', bool(fit))
    # poses and walk: whole-figure views on their own sheets, scaled to the master's figure height
    fh = rig['height']
    for sheet, names in ([] if DOWN else [('poses', ['fly', 'sit', 'point']), ('walk', ['walk1', 'walk2', 'walk3', 'walk4']), ('arms', ['wave', 'reach'])]):
        P = load(sheet)
        if P is None:
            continue
        n_, lab_, st_, _ = cv2.connectedComponentsWithStats((P[..., 3] > 40).astype(np.uint8))
        big = sorted([i for i in range(1, n_) if st_[i, cv2.CC_STAT_AREA] > 0.01 * P.shape[0] * P.shape[1]], key=lambda i: st_[i, cv2.CC_STAT_LEFT])
        sg = []
        for i in big[:len(names)]:
            m_ = lab_ == i
            # small loose bits (tassels, ink) near this figure join it
            sg.append((m_, (st_[i, cv2.CC_STAT_LEFT], st_[i, cv2.CC_STAT_LEFT] + st_[i, cv2.CC_STAT_WIDTH])))
        for (m_, (s0, s1)), nm in zip(sg, names):
            near = cv2.dilate(m_.astype(np.uint8), np.ones((25, 25), np.uint8)) > 0
            only = P.copy()
            only[..., 3] = np.where(near, only[..., 3], 0)
            fig = only[:, max(0, s0 - 20):min(only.shape[1], s1 + 20)]
            b = bbox(fig[..., 3])
            fig = fig[max(0, b[1] - 10):b[3] + 4]
            k = 1.0
            if nm.startswith('walk') or nm in ('wave', 'reach'):
                k = fh / max(1, fig.shape[0])  # standing figures: the master's height
            else:
                k = fh * (0.6 if nm == 'fly' else 0.78 if nm == 'sit' else 1.0) / max(1, fig.shape[0])
            big = cv2.resize(fig, None, fx=k, fy=k, interpolation=cv2.INTER_LANCZOS4)
            Hh, Ww = big.shape[:2]
            pad = 40
            can = np.zeros((Hh + pad, Ww + 2 * pad, 4), np.uint8)
            can[pad // 2:pad // 2 + Hh, pad:pad + Ww] = big
            bb = bbox(can[..., 3])
            save(can, OUT / nm / 'all.webp', bb)
            ground = bb[3] - 2
            cx = int((bb[0] + bb[2]) / 2)
            rig['views'][nm] = dict(id=nm, w=can.shape[1], h=can.shape[0], ground=ground, cx=cx,
                                    bones=[dict(id='root', x=cx, y=ground), dict(id='body', parent='root', x=cx, y=int(ground - Hh * 0.45))],
                                    parts=[dict(id='all', src=f'{nm}/all.webp', x=bb[0], y=bb[1], w=bb[2] - bb[0], h=bb[3] - bb[1], z=1, grid=[4, 6], bones=['root', 'body'],
                                                breathe=int(ground - Hh * 0.55))])
            print(nm, can.shape[1], can.shape[0])
    def nat(o):
        if isinstance(o, dict):
            return {k: nat(v) for k, v in o.items()}
        if isinstance(o, (list, tuple)):
            return [nat(v) for v in o]
        if isinstance(o, np.integer):
            return int(o)
        if isinstance(o, np.floating):
            return round(float(o), 2)
        return o
    rig = nat(rig)
    json.dump(rig, open(OUT / 'rig.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    for e, d in ears_out.items():
        if d:
            json.dump(nat(d), open(OUT / 'ears' / f'{e}.json', 'w'), separators=(',', ':'))
    (HERE.parent / 'src').mkdir(exist_ok=True)
    json.dump(CHECKS, open(HERE.parent / 'src' / f'checks{SUFFIX}.json', 'w'), indent=1)
    print('checks', CHECKS)
    for vid, f in fits.items():
        json.dump(nat(f), open(HERE.parent / 'src' / f'fit{SUFFIX}-{vid}.json', 'w'))


if __name__ == '__main__':
    main()
