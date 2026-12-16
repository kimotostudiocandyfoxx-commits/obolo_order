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
        cv2.ellipse(m, (int(x), int(y - 0.25 * ew)), (int(0.82 * ew), int(1.05 * ew)), ang, 0, 360, 255, -1)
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

def features(J, can):
    H, W = can.shape[:2]
    z, oval, ed = zones(J['eyes'], J['mouth'], J.get('mouthW', 40), (H, W))
    L = lab(can)
    d = dE(L, lab1(J['skin']))
    a = np.clip((d - 9) / 20, 0, 1) * can[..., 3]
    core = islands((d > 14) & (can[..., 3] > 0.9), z, oval)
    reg = cv2.GaussianBlur(cv2.dilate(core, np.ones((3, 3), np.uint8), iterations=3).astype(np.float32), (0, 0), 1.5)
    alpha = np.clip(a * np.clip(reg * 1.5, 0, 1), 0, 1)
    alpha = cv2.GaussianBlur(alpha, (0, 0), 0.7)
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
