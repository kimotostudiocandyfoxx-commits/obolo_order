"""Spike: blank face + member features (instead of pasting a whole face window).

For each view (standing front/q3 + a few poses):
  1. compose the shared view at rest, remove the shared face's FEATURES (non-skin pixels in eye/brow/nose/mouth
     zones, dilated) by inpainting -> a blank face that keeps the painted shading, hood rim and fringe;
  2. recolour skin (face + hands) to the member's skin in Lab;
  3. cut the member's features (eyes+brows, nose, mouth, marks, glasses) from their painted face as alpha
     = distance from their own skin, inside an inner-face oval;
  4. place them with the similarity transform eyes->eyes, clipped to the blank view's skin (so the hood rim
     and fringe stay on top).
Outputs: composites for the comparison sheets, per-view gates, optional talking frames.
"""
import json, sys, os, math
import numpy as np, cv2
from PIL import Image

ROOT = os.environ.get('M43', 'apps/web/public/rig/member-43')
RIG = json.load(open(f'{ROOT}/rig.json'))
POSES = json.load(open(f'{ROOT}/poses/poses.json'))

def rgba(p):
    return np.array(Image.open(p).convert('RGBA')).astype(np.float32) / 255.0

def over(dst, src, x, y):
    h, w = src.shape[:2]
    H, W = dst.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    if x1 <= x0 or y1 <= y0: return
    s = src[y0 - y:y1 - y, x0 - x:x1 - x]
    d = dst[y0:y1, x0:x1]
    a = s[..., 3:4]
    out_a = a + d[..., 3:4] * (1 - a)
    rgb = (s[..., :3] * a + d[..., :3] * d[..., 3:4] * (1 - a)) / np.maximum(out_a, 1e-6)
    d[..., :3] = rgb; d[..., 3:4] = out_a

def view(vid):
    """the view's rig data + its rest composite; face part separated"""
    v = RIG['views'][vid] if vid in RIG['views'] else POSES['views'][vid]
    W, H = v['w'], v['h']
    base = np.zeros((H, W, 4), np.float32)
    face = None
    for p in sorted(v['parts'], key=lambda p: p['z']):
        img = rgba(f"{ROOT}/{p['src']}")
        if p.get('face') or p['id'] == 'face':
            face = p
        over(base, img, p['x'], p['y'])
    return v, base, face

def lab(img):
    rgb = (np.clip(img[..., :3], 0, 1) * 255).astype(np.uint8)
    return cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)

def lab1(c):
    return cv2.cvtColor(np.uint8([[c]]), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]

def dE(L, c):
    return np.sqrt(((L - c) ** 2).sum(-1))

def zones(eyes, mouth, mouthW, shape):
    """feature zones (eyes+brows, nose, mouth) and the inner-face oval, as float masks"""
    H, W = shape
    (ex0, ey0), (ex1, ey1) = eyes
    ed = math.hypot(ex1 - ex0, ey1 - ey0)
    ew = 0.46 * ed
    ang = math.degrees(math.atan2(ey1 - ey0, ex1 - ex0))
    m = np.zeros((H, W), np.uint8)
    for (x, y) in eyes:  # eye + brow: taller box reaching the brow
        cv2.ellipse(m, (int(x), int(y - 0.2 * ew)), (int(0.78 * ew), int(0.92 * ew)), ang, 0, 360, 255, -1)
    mx, my = mouth
    cx, cy = (ex0 + ex1) / 2, (ey0 + ey1) / 2
    # nose: between the eyes and the mouth
    cv2.ellipse(m, (int((cx + mx) / 2), int((cy + my) / 2)), (int(0.28 * ed), int(0.32 * math.hypot(mx - cx, my - cy) + 4)), ang, 0, 360, 255, -1)
    cv2.ellipse(m, (int(mx), int(my)), (int(0.75 * max(mouthW, 0.45 * ed)), int(0.42 * max(mouthW, 0.45 * ed))), ang, 0, 360, 255, -1)
    oval = np.zeros((H, W), np.uint8)
    ocx, ocy = cx, (cy + my) / 2
    cv2.ellipse(oval, (int(ocx), int(ocy - 0.12 * ed)), (int(0.98 * ed), int(1.02 * ed)), ang, 0, 360, 255, -1)
    return m.astype(np.float32) / 255, oval.astype(np.float32) / 255, ed

def frame_of(v, vid, member=None):
    f = v.get('face') or {}
    return f

def islands(nonskin, z, oval, inside=0.8):
    """non-skin connected pieces that lie (mostly) inside the feature zones: eyes, brows, nose, mouth, glasses,
    marks. Pieces that run out of the zones (fringe, hood, face outline, jaw shadow) are left alone."""
    n, lab_, stats, _ = cv2.connectedComponentsWithStats(nonskin.astype(np.uint8), 8)
    zz = (np.maximum(z, 0) > 0.5)
    inside_px = np.bincount(lab_.ravel(), weights=zz.ravel().astype(np.float64), minlength=n)
    tot = stats[:, cv2.CC_STAT_AREA].astype(np.float64)
    ov = (oval > 0.5)
    in_oval = np.bincount(lab_.ravel(), weights=ov.ravel().astype(np.float64), minlength=n)
    keep = (inside_px / np.maximum(tot, 1) >= inside) | ((tot < 60) & (in_oval / np.maximum(tot, 1) > 0.95))
    keep[0] = False
    return keep[lab_].astype(np.uint8)

def blank(vid):
    v, img, _ = view(vid)
    f = v['face']
    H, W = img.shape[:2]
    z, oval, ed = zones(f['eyes'], f['mouth'], f.get('mouthW', 40), (H, W))
    L = lab(img)
    d = dE(L, lab1(f['skin']))
    feat = islands((d > 16) & (img[..., 3] > 0.9), z, oval)
    feat = cv2.dilate(feat, np.ones((3, 3), np.uint8), iterations=3)
    rgb = (np.clip(img[..., :3], 0, 1) * 255).astype(np.uint8)
    inp = cv2.inpaint(rgb, feat * 255, 7, cv2.INPAINT_TELEA)
    # soften the fill a little so it carries the painted grain around it
    blur = cv2.GaussianBlur(inp, (0, 0), 2.2)
    k = cv2.GaussianBlur(feat.astype(np.float32), (0, 0), 2.0)[..., None]
    fill = (inp * (1 - 0.5 * k) + blur * 0.5 * k).astype(np.uint8)
    out = img.copy()
    out[..., :3] = fill.astype(np.float32) / 255
    return v, img, out, feat

def recolour(img, skin_from, skin_to):
    L = lab(img)
    s0, s1 = lab1(skin_from), lab1(skin_to)
    w = np.clip(1 - dE(L, s0) / 30, 0, 1) ** 0.8
    w *= (img[..., 3] > 0.5)
    L2 = L + w[..., None] * (s1 - s0)
    rgb = cv2.cvtColor(np.clip(L2, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    out = img.copy(); out[..., :3] = rgb.astype(np.float32) / 255
    return out, w

def member_face(mid, which, state=None):
    """the member's painted face (with an optional mouth/eye state) composed in the standing view's coords"""
    J = json.load(open(f'{ROOT}/faces/{mid}.json'))[which]
    v = RIG['views'][which]
    fp = [p for p in v['parts'] if p['id'] == 'face'][0]
    H, W = v['h'], v['w']
    can = np.zeros((H, W, 4), np.float32)
    over(can, rgba(f'{ROOT}/faces/{mid}-{which}.webp'), fp['x'], fp['y'])
    if state:
        st = J['states']; sheet = rgba(f"{ROOT}/{st['src']}")
        c = st['cells'][state]
        for key, rect in (('m', st['mouth']), ('e', st['eyes'])):
            if key in c:
                x, y, w, h = rect; cx, cy = c[key]
                over(can, sheet[cy:cy + h, cx:cx + w], x, y)
    return J, can

def hair_of(img, L, skinL, oval):
    """dark pixels connected (after cutting thin links) to the outside of the inner-face oval: fringe, hood, outline"""
    dark = ((L[..., 0] < 0.6 * skinL) & (img[..., 3] > 0.5)).astype(np.uint8)
    cut = cv2.erode(dark, np.ones((3, 3), np.uint8), iterations=1)
    n, lab_ = cv2.connectedComponents(cut, connectivity=8)
    outside = (oval < 0.5)
    touch = np.zeros(n, bool); touch[np.unique(lab_[outside & (cut > 0)])] = True; touch[0] = False
    hair = cv2.dilate(touch[lab_].astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2) & dark
    return hair.astype(np.float32)

_FM = {}

def features(J, can):
    """the member's features as a layer: landmark shapes (both eyes with lashes and brows, nose, lips) plus dark
    marks/glasses lines inside the inner face, feathered; everything else transparent"""
    import facefit
    H, W = can.shape[:2]
    ys, xs = np.where(can[..., 3] > 0.5)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    key = (round(J['eyes'][0][0], 2), round(J['mouth'][1], 2), x0, y0)
    if key not in _FM:
        u8 = (can[y0:y1, x0:x1] * 255).astype(np.uint8)
        _FM[key] = facefit.measure(u8[..., :3].copy(), u8[..., 3].copy(), trust=True)
    m = _FM[key]
    mask = np.zeros((H, W), np.uint8)
    ed = math.hypot(J['eyes'][1][0] - J['eyes'][0][0], J['eyes'][1][1] - J['eyes'][0][1])
    for e in m['eyes']:
        pts = np.array(e['up'] + e['lo'][::-1], np.float32) + [x0, y0]
        hull = cv2.convexHull(pts.astype(np.int32))
        cv2.fillPoly(mask, [hull], 255)
        # lashes/lid line above, the brow higher up (a band over the eye)
        cx, cy = pts[:, 0].mean(), pts[:, 1].mean(); w = pts[:, 0].max() - pts[:, 0].min()
        cv2.ellipse(mask, (int(cx), int(cy - 0.06 * ed)), (int(0.62 * w), int(0.42 * w)), 0, 0, 360, 255, -1)
        cv2.ellipse(mask, (int(cx), int(cy - 0.42 * ed)), (int(0.62 * w), int(0.16 * w)), 0, 0, 360, 255, -1)
    lips = np.array(m['lips']['outUp'] + m['lips']['outLo'][::-1], np.float32) + [x0, y0]
    cv2.fillPoly(mask, [cv2.convexHull(lips.astype(np.int32))], 255)
    nb = np.array(m['noseBase']) + [x0, y0]
    cv2.ellipse(mask, (int(nb[0]), int(nb[1] - 0.05 * ed)), (int(0.17 * ed), int(0.14 * ed)), 0, 0, 360, 255, -1)
    mask = cv2.dilate(mask, np.ones((3, 3), np.uint8), iterations=3)
    soft = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 2.0)
    # dark marks and glasses frames inside the inner face (moles, freckles, frames), by contrast with the local skin
    z, oval, _ = zones(J['eyes'], J['mouth'], J.get('mouthW', 40), (H, W))
    L = lab(can)
    loc = cv2.GaussianBlur(L[..., 0], (0, 0), 6)
    inner = cv2.erode((oval > 0.5).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=max(1, int(0.22 * ed))).astype(np.float32)
    dark = np.clip((loc - L[..., 0] - 18) / 25, 0, 1) * cv2.GaussianBlur(inner, (0, 0), 3)
    alpha = np.maximum(soft, dark) * can[..., 3]
    out = can.copy(); out[..., 3] = alpha
    return out, ed

def sim(src, dst):
    (a0, a1), (b0, b1) = src, dst
    va = np.subtract(a1, a0); vb = np.subtract(b1, b0)
    s = math.hypot(*vb) / math.hypot(*va)
    r = math.atan2(vb[1], vb[0]) - math.atan2(va[1], va[0])
    c, si = s * math.cos(r), s * math.sin(r)
    M = np.array([[c, -si, 0], [si, c, 0]], np.float32)
    p = M[:, :2] @ np.array(a0, np.float32)
    M[:, 2] = np.array(b0, np.float32) - p
    return M, s, math.degrees(r)

def fit(J, f):
    """eyes -> eyes and mouth -> mouth: a 3-point affine (lets a 3/4 face squash), limited to mild shear"""
    src = np.float32([J['eyes'][0], J['eyes'][1], J['mouth']])
    dst = np.float32([f['eyes'][0], f['eyes'][1], f['mouth']])
    A = cv2.getAffineTransform(src, dst)
    Ms, s, rot = sim(J['eyes'], f['eyes'])
    # blend toward the similarity when the affine shears a lot
    u, sv, vt = np.linalg.svd(A[:, :2])
    aniso = sv[0] / max(sv[1], 1e-6)
    w = 1.0 if aniso < 1.35 else max(0.0, 1 - (aniso - 1.35) / 0.5)
    M = (A * w + Ms * (1 - w)).astype(np.float32)
    return M, float(np.sqrt(abs(np.linalg.det(M[:, :2])))), rot

def place(vid, mid, state=None, blanked=None):
    v, img, bl, feat = blanked or blank(vid)
    f = v['face']
    which = 'q3' if (vid == 'q3' or vid.endswith('@q3')) else 'front'
    J, can = member_face(mid, which, state)
    rec, skw = recolour(bl, f['skin'], J['skin'])
    ft, ed = features(J, can)
    M, s, rot = fit(J, f)
    H, W = img.shape[:2]
    warped = cv2.warpAffine(ft, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    skinm = cv2.GaussianBlur((skw > 0.35).astype(np.float32), (0, 0), 1.2)
    keep = warped[..., 3] * skinm
    lost = float((warped[..., 3] - keep).clip(0).sum() / max(warped[..., 3].sum(), 1))
    out = rec.copy()
    a = keep[..., None]
    out[..., :3] = warped[..., :3] * a + rec[..., :3] * (1 - a)
    mo = M[:, :2] @ np.array(J['mouth'], np.float32) + M[:, 2]
    fed = math.hypot(f['eyes'][1][0] - f['eyes'][0][0], f['eyes'][1][1] - f['eyes'][0][1])
    gate = {
        'mouthErr': float(math.hypot(mo[0] - f['mouth'][0], mo[1] - f['mouth'][1]) / fed),
        'scale': s, 'rot': rot, 'lostUnderHood': lost,
        'outside': float(np.abs(out[..., :3] - rec[..., :3]).max(-1)[keep < 0.01].max() if (keep < 0.01).any() else 0),
    }
    return out, gate, img

def current(vid, mid):
    """today's method: the member's face window pasted on the view"""
    v = RIG['views'].get(vid) or POSES['views'][vid]
    W, H = v['w'], v['h']
    base = np.zeros((H, W, 4), np.float32)
    for p in sorted(v['parts'], key=lambda p: p['z']):
        if p.get('face') or p['id'] == 'face':
            if vid in ('front', 'q3'):
                src = f'{ROOT}/faces/{mid}-{vid}.webp'
            else:
                src = f"{ROOT}/poses/faces/{mid}-{vid.replace('@q3', '_q3')}.webp"
            over(base, rgba(src) if os.path.exists(src) else rgba(f"{ROOT}/{p['src']}"), p['x'], p['y'])
        else:
            over(base, rgba(f"{ROOT}/{p['src']}"), p['x'], p['y'])
    return base

def crop_head(img, v, pad=1.7):
    f = v['face']; (x0, y0), (x1, y1) = f['eyes']
    ed = math.hypot(x1 - x0, y1 - y0)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2 + 0.3 * ed
    r = int(pad * ed)
    H, W = img.shape[:2]
    a, b, c, d = max(0, int(cx - r)), max(0, int(cy - r * 1.15)), min(W, int(cx + r)), min(H, int(cy + r * 0.95))
    return img[b:d, a:c]

def to_pil(img, bg=(238, 232, 222)):
    rgb = img[..., :3] * img[..., 3:4] + np.array(bg, np.float32)[None, None] / 255 * (1 - img[..., 3:4])
    return Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8))

ART = os.environ.get('BLANK_ART', 'design/style-ac/rig/m43/blankface/art')
BOXES = 'design/style-ac/rig/m43/blankface/src/boxes.json'

def blank_painted(vid):
    """the blank face painted by the image model, pasted back over the shared view's face only (skin area of the
    inner face), colour-matched to the original skin; the hood rim and fringe stay the original pixels"""
    v, img, _ = view(vid)
    f = v['face']
    a, b, side = json.load(open(BOXES))[vid]
    art = np.array(Image.open(f"{ART}/{vid.replace('@', '_')}.jpg").convert('RGB').resize((side, side), Image.LANCZOS)).astype(np.float32) / 255
    H, W = img.shape[:2]
    full = img[..., :3].copy()
    y0, x0 = max(0, b), max(0, a)
    y1, x1 = min(H, b + side), min(W, a + side)
    full[y0:y1, x0:x1] = art[y0 - b:y1 - b, x0 - a:x1 - a]
    z, oval, ed = zones(f['eyes'], f['mouth'], f.get('mouthW', 40), (H, W))
    L0 = lab(img)
    skin0 = (dE(L0, lab1(f['skin'])) < 26) & (img[..., 3] > 0.9)
    reg = ((oval > 0.5) & (skin0 | (z > 0.5))).astype(np.uint8)
    reg = cv2.morphologyEx(reg, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    # colour-match the painted patch to the original skin (mean Lab over the plain skin of the oval)
    tmp = img.copy(); tmp[..., :3] = full
    L1 = lab(tmp)
    plain = (oval > 0.5) & skin0 & (z < 0.5)
    if plain.sum() > 50:
        shift = L0[plain].mean(0) - L1[plain].mean(0)
        L1 = L1 + shift
    rgb = cv2.cvtColor(np.clip(L1, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB).astype(np.float32) / 255
    m = cv2.GaussianBlur(reg.astype(np.float32), (0, 0), 3.0)[..., None]
    out = img.copy()
    out[..., :3] = rgb * m + img[..., :3] * (1 - m)
    feat = reg
    return v, img, out, feat

# ---- method D: the member's whole hood-down head (one painting) under a shared hood shell ----
D43 = os.environ.get('M43D', 'apps/web/public/rig/member-43d')
_hm = {}

def head_of(mid, ears, kind):
    """the member's painted hood-down head (RGBA) and its measured eyes/mouth/chin in that picture"""
    key = (mid, ears, kind)
    if key not in _hm:
        import facefit
        im = rgba(f'{D43}/faces/{mid}-head-{ears}-{kind}.webp')
        u8 = (im * 255).astype(np.uint8)
        m = facefit.measure(u8[..., :3].copy(), u8[..., 3].copy(), trust=True)
        eyes = [m['eyes'][0]['iris'], m['eyes'][1]['iris']]
        eyes.sort(key=lambda p: p[0])
        mouth = list(np.mean(np.array(m['corners']), 0))
        _hm[key] = (im, {'eyes': eyes, 'mouth': mouth, 'chin': m['chin'], 'skin': m['colours']['skin']})
    return _hm[key]

def shell_mask(img, region, skin=None):
    """the hood's cloth in front of the head: red cloth, cream trim, the trim's pattern — not the dark lining, not skin"""
    rgb = (np.clip(img[..., :3], 0, 1) * 255).astype(np.uint8)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV).astype(np.int32)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    red = ((h <= 7) | (h >= 168)) & (s > 150) & (v > 50) & (v < 235)
    cream = (v > 175) & (s < 70)
    trim_dark = ((h <= 8) | (h >= 165)) & (s > 80) & (v > 30) & (v <= 70)
    m = (red | cream) & (img[..., 3] > 0.5) & (region > 0)
    if skin is not None:
        m &= dE(lab(img), lab1(skin)) > 28
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    # only the big pieces (the hood itself): small red/cream bits are mouths, lips, catchlights
    n, lb, st, _ = cv2.connectedComponentsWithStats(m, 8)
    if n > 1:
        area = st[1:, cv2.CC_STAT_AREA]
        keep = np.zeros(n, bool); keep[1:] = area >= max(400, 0.08 * area.max())
        m = keep[lb].astype(np.uint8)
    # the trim's dark threads are holes in the cloth mask: small enclosed holes are cloth too
    inv = (1 - m).astype(np.uint8)
    n2, lb2, st2, _ = cv2.connectedComponentsWithStats(inv, 4)
    small = np.zeros(n2, bool)
    small[1:] = st2[1:, cv2.CC_STAT_AREA] < 900
    m = np.maximum(m, small[lb2].astype(np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    return m

def compose_D(vid, mid, ears):
    which = 'q3' if (vid == 'q3' or vid.endswith('@q3')) else 'front'
    v = RIG['views'].get(vid) or POSES['views'][vid]
    f = v['face']
    W, H = v['w'], v['h']
    base = np.zeros((H, W, 4), np.float32)
    for p in sorted(v['parts'], key=lambda p: p['z']):
        if p.get('face') or p['id'] == 'face':
            continue  # no face window at all
        over(base, rgba(f"{ROOT}/{p['src']}"), p['x'], p['y'])
    hd, hf = head_of(mid, ears, which)
    M, s, rot = sim(hf['eyes'], f['eyes'])
    warped = cv2.warpAffine(hd, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    (x0, y0), (x1, y1) = f['eyes']
    ed = math.hypot(x1 - x0, y1 - y0)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    region = np.zeros((H, W), np.uint8)
    cv2.ellipse(region, (int(cx), int(cy - 0.2 * ed)), (int(2.6 * ed), int(2.6 * ed)), 0, 0, 360, 1, -1)
    # the hood's OPENING: from the face's middle, everything reachable without crossing the hood's cloth
    rgb8 = (np.clip(base[..., :3], 0, 1) * 255).astype(np.uint8)
    hsv = cv2.cvtColor(rgb8, cv2.COLOR_RGB2HSV).astype(np.int32)
    hh, ss, vv = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    cloth = ((((hh <= 12) | (hh >= 165)) & (ss > 95) & (vv > 35)) | ((vv > 175) & (ss < 70))) & (dE(lab(base), lab1(f['skin'])) > 28)
    # the shared face window's own area is never cloth (its eye whites / mouth are not a barrier)
    fwin = np.zeros((H, W), np.float32)
    for p in v['parts']:
        if p.get('face') or p['id'] == 'face':
            over4 = np.zeros((H, W, 4), np.float32); over(over4, rgba(f"{ROOT}/{p['src']}"), p['x'], p['y']); fwin = over4[..., 3]
    fwin = cv2.dilate((fwin > 0.3).astype(np.uint8), np.ones((5, 5), np.uint8))
    cloth = (cloth & (fwin == 0)).astype(np.uint8)
    cloth = cv2.morphologyEx(cloth, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    free = ((1 - cloth) * (region > 0)).astype(np.uint8)
    n, lb = cv2.connectedComponents(free, connectivity=4)
    seeds = set()
    for pnt in (f['eyes'][0], f['eyes'][1], f['mouth'], ((x0 + x1) / 2, (y0 + y1) / 2)):
        q = lb[int(pnt[1]), int(pnt[0])]
        if q: seeds.add(q)
    opening = np.isin(lb, list(seeds)).astype(np.uint8)
    opening = cv2.morphologyEx(opening, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    sh = ((base[..., 3] > 0.5) & (region > 0) & (opening == 0)).astype(np.uint8)
    # never over the member's eyes or mouth
    fz = np.zeros((H, W), np.uint8)
    for pnt, rr in ((M[:, :2] @ np.array(hf['eyes'][0], np.float32) + M[:, 2], 0.42), (M[:, :2] @ np.array(hf['eyes'][1], np.float32) + M[:, 2], 0.42), (M[:, :2] @ np.array(hf['mouth'], np.float32) + M[:, 2], 0.45)):
        cv2.circle(fz, (int(pnt[0]), int(pnt[1])), int(rr * ed), 1, -1)
    sh = sh & (1 - fz)
    sil = np.maximum(opening, sh)
    mo = M[:, :2] @ np.array(hf['mouth'], np.float32) + M[:, 2]
    below = (np.arange(H)[:, None] > (mo[1] + 0.6 * ed)).astype(np.uint8)
    allow = np.maximum(opening, below * (np.abs(np.arange(W)[None, :] - cx) < 1.6 * ed) * (1 - sh))
    allow = cv2.GaussianBlur(allow.astype(np.float32), (0, 0), 1.5)
    hd_a = warped[..., 3] * allow
    # the shared face window's area that the member's head does not cover becomes the hood's dark lining
    # (no shared fringe or face peeking out), and the shared neck/hands take the member's skin
    base2, _skw = recolour(base, f['skin'], hf['skin'])
    lin = (opening > 0) & (fwin == 0) & (base[..., 3] > 0.5)
    Lb = lab(base)
    lin &= Lb[..., 0] < 90
    lining = np.median(base[lin][:, :3], 0) if lin.sum() > 50 else np.array([0.16, 0.13, 0.13], np.float32)
    # also the shared head's own forehead/fringe above the eyes inside the opening (it shows as a band under the rim)
    pskin = (dE(Lb, lab1(f['skin'])) < 32) | (Lb[..., 0] < 110)
    up = (np.arange(H)[:, None] < (min(y0, y1) - 0.1 * ed))
    extra = (opening > 0) & pskin & up & (sh == 0)
    fw2 = np.maximum(fwin, extra.astype(np.uint8))
    fill = cv2.GaussianBlur(fw2.astype(np.float32), (0, 0), 2.0)[..., None] * (hd_a[..., None] < 0.98)
    # above the eyes the uncovered window is the member's own hair going up under the hood (their hair colour,
    # a little darker in the hood's shade); beside and below the face it is the hood's lining
    hj = json.load(open(f'{D43}/faces/{mid}-ears-{ears}.json'))[which]
    hair = np.array(hj.get('hair', [40, 30, 25]), np.float32) / 255 * 0.85
    top = (np.arange(H)[:, None] < (min(y0, y1) - 0.2 * ed)).astype(np.float32)
    top = cv2.GaussianBlur(np.repeat(top, W, 1), (0, 0), 0.25 * ed)[..., None]
    colour = hair[None, None] * top + lining[None, None] * (1 - top)
    base2[..., :3] = base2[..., :3] * (1 - fill) + colour * fill
    out = base2.copy()
    a = hd_a[..., None]
    out[..., :3] = warped[..., :3] * a + out[..., :3] * (1 - a)
    out[..., 3:4] = np.maximum(out[..., 3:4], a)
    # the shell on top, from the view's own painting (exact rim, no re-painting)
    shs = cv2.GaussianBlur(sh.astype(np.float32), (0, 0), 0.8)[..., None]
    out[..., :3] = base2[..., :3] * shs + out[..., :3] * (1 - shs)
    gate = {'scale': s, 'rot': rot, 'mouthErr': float(math.hypot(mo[0] - f['mouth'][0], mo[1] - f['mouth'][1]) / ed),
            'hairCut': float((warped[..., 3] * (1 - allow)).sum() / max(warped[..., 3].sum(), 1))}
    return out, gate

def compose_down(mid, ears, which):
    """method D hood down on the standing views: the hood-down body with the member's one-painting head (as the app's oneHead)"""
    r = json.load(open(f'{D43}/rig.json'))['views'][which]
    J = json.load(open(f'{D43}/faces/{mid}-ears-{ears}.json'))[which]
    W, H = r['w'], r['h']
    base = np.zeros((H, W, 4), np.float32)
    parts = [p for p in r['parts'] if p['id'] not in ('hood', 'face')] + J['parts']
    for p in sorted(parts, key=lambda p: p['z']):
        over(base, rgba(f"{D43}/{p['src']}"), p['x'], p['y'])
    return base, r
