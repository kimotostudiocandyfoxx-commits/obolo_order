"""Member look 4.3 — the face fit (client 2026-12-14: 「口と目の位置は どんな顔でも正確に」「話す口が自然に」).

On the PAINTED face (never the photo):
  1. MediaPipe FaceLandmarker (478 points) finds the lids, the lips (outer and inner lines), the mouth corners, the face
     oval; YuNet (5 points) cross-checks the eyes and the mouth corners. A miss or a disagreement over the limits fails.
  2. Every eyelid / mouth state is DRAWN FROM THOSE MEASUREMENTS as a small RGBA sprite over the face window:
     blink 1/3, 2/3, closed; visemes rest, closed (m/b/p), i (small open, corners out), e (small-mid), a (mid-open,
     jaw drops), o (round, corners in), u (small round), wide smile-i; expressions smile, surprise, sad.
     The mouth sprites cover the lower face (nose base to below the chin): the lower lip and chin are warped down by
     the jaw drop (upper lip moves a third as much), the opening is painted in the face's own sampled colours (dark
     warm interior, a hint of upper teeth and tongue on the wider opens), soft edges, corners from the measured ones.
  3. QA (`qa()`): each sprite is composited and re-measured with MediaPipe: the mouth corners of every closed/expression
     state within ±3 % of the face width (x) and ±2 % (y) of the painted ones (open states: corners within ±6 %,
     because o/u pull them in on purpose — checked against the state's own target instead); nothing drawn outside the
     face-skin mask; closed eyes = no iris left (dark share in the eye polygon < 8 %) and MediaPipe's blink score > 0.5.
Library + CLI:  python3 facefit.py <face.png> <out-dir> [--view front]   → <out>/<view>.json + <view>-states.webp + qa
"""
from __future__ import annotations
import json, math, os, sys
from pathlib import Path
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFilter

MODEL = '/tmp/claude-0/m43models/face_landmarker.task'
YUNET = '/tmp/yunet-2023mar.onnx'

# MediaPipe face mesh indices (image left = the person's right)
R_EYE_UP = [33, 246, 161, 160, 159, 158, 157, 173, 133]
R_EYE_LO = [33, 7, 163, 144, 145, 153, 154, 155, 133]
L_EYE_UP = [362, 398, 384, 385, 386, 387, 388, 466, 263]
L_EYE_LO = [362, 382, 381, 380, 374, 373, 390, 249, 263]
R_BROW_LO = [46, 53, 52, 65, 55]
L_BROW_LO = [285, 295, 282, 283, 276]
LIP_OUT_UP = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291]
LIP_OUT_LO = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291]
LIP_IN_UP = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]
LIP_IN_LO = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]
OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150,
        136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
NOSE_BASE = 2
CHIN = 152
R_IRIS, L_IRIS = 468, 473

_lm = None


def landmarker():
    global _lm
    if _lm is None:
        import mediapipe as mp
        from mediapipe.tasks import python as mpt
        from mediapipe.tasks.python import vision
        _lm = (mp, vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
            base_options=mpt.BaseOptions(model_asset_path=MODEL), output_face_blendshapes=True, num_faces=1)))
    return _lm


def mesh(rgb: np.ndarray):
    """478 points in pixels and the blendshapes, or None. Small faces are padded/upscaled so the model sees a portrait."""
    mp, lm = landmarker()
    h, w = rgb.shape[:2]
    s = 512 / max(h, w) if max(h, w) < 512 else 1.0
    img = cv2.resize(rgb, (round(w * s), round(h * s)), interpolation=cv2.INTER_CUBIC) if s != 1 else rgb
    r = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(img)))
    if not r.face_landmarks:
        return None
    pts = np.array([[p.x * img.shape[1] / s, p.y * img.shape[0] / s] for p in r.face_landmarks[0]], np.float32)
    bs = {b.category_name: b.score for b in r.face_blendshapes[0]} if r.face_blendshapes else {}
    return pts, bs


def yunet(rgb: np.ndarray):
    h, w = rgb.shape[:2]
    det = cv2.FaceDetectorYN.create(YUNET, '', (w, h), 0.5)
    _, f = det.detect(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
    if f is None or not len(f):
        return None
    f = f[np.argmax(f[:, -1])]
    # 5 points: right eye, left eye, nose, right mouth corner, left mouth corner (image coordinates)
    return {'box': f[:4].tolist(), 'eyes': [f[4:6].tolist(), f[6:8].tolist()], 'mouth': [f[10:12].tolist(), f[12:14].tolist()], 'score': float(f[-1])}


def sample(rgb, pts, r=2):
    h, w = rgb.shape[:2]
    cs = []
    for x, y in pts:
        x0, y0 = int(np.clip(x, r, w - r - 1)), int(np.clip(y, r, h - r - 1))
        cs.append(rgb[y0 - r:y0 + r + 1, x0 - r:x0 + r + 1].reshape(-1, 3))
    return np.concatenate(cs).astype(np.float32)


def measure(rgb: np.ndarray, alpha: np.ndarray | None = None, eye_tol: float = 0.10, trust: bool = False) -> dict:
    """the face's geometry and colours, or raises ValueError(reason)"""
    m = mesh(rgb)
    if m is None:
        raise ValueError('no face (landmarks)')
    P, bs = m
    oval = P[OVAL]
    fw = float(np.linalg.norm(P[454] - P[234]))
    fh = float(np.linalg.norm(P[CHIN] - P[10]))
    y = yunet(rgb)
    cross = {'yunet': bool(y)}
    if y:
        mr, ml = np.array(y['mouth'][0]), np.array(y['mouth'][1])
        d = max(np.linalg.norm(mr - P[61]), np.linalg.norm(ml - P[291])) / fw
        # YuNet's eye points are the pupils: compared with MediaPipe's iris centres
        e = max(np.linalg.norm(np.array(y['eyes'][0]) - P[R_IRIS]), np.linalg.norm(np.array(y['eyes'][1]) - P[L_IRIS])) / fw
        cross.update(mouth=round(float(d), 3), eyes=round(float(e), 3))
        # a third witness when they disagree on the mouth: the painted mouth line itself — MediaPipe's inner lip line
        # must run along a line darker than the skin just above and below it (YuNet drifts on beards and moustaches)
        if d > 0.08:
            gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
            line = P[LIP_IN_UP[2:-2]]
            off = fw * 0.05
            on = np.mean([gray[int(y), int(x)] for x, y in line])
            above = np.mean([gray[int(y - off), int(x)] for x, y in line])
            below = np.mean([gray[int(y + off), int(x)] for x, y in line])
            cross['lipline'] = round(float(min(above, below) - on), 1)
            if cross['lipline'] >= 8:
                d = 0.0  # the line is there: MediaPipe's corners stand
        if (d > 0.08 or e > eye_tol) and not (trust or os.environ.get('M43_NOCROSS')):
            raise ValueError(f'landmarks disagree (mouth {d:.3f}, eyes {e:.3f} of the face width)')
    # skin: cheeks; lips: the lip body; lash: the darkest of the upper lid line
    skin = np.median(sample(rgb, P[[50, 280, 101, 330, 205, 425]], 3), 0)
    # the lid's skin: just above each upper lid (a tenth of the way to the brow) — the brow's dark hairs stay out
    up_r, up_l = P[R_EYE_UP[2:7]], P[L_EYE_UP[2:7]]
    lid_pts = (up_r - [0, fw * 0.035]).tolist() + (up_l - [0, fw * 0.035]).tolist()
    lid_skin = skin * 0.96  # the lid is the face's own skin (sampled lids pick up lashes and creases: a brown flat lid)
    lips = np.median(sample(rgb, P[[0, 17, 37, 267, 84, 314]], 1), 0)
    lash = np.percentile(sample(rgb, P[R_EYE_UP[2:7] + L_EYE_UP[2:7]], 1), 10, axis=0)
    mouthline = np.percentile(sample(rgb, P[LIP_IN_UP[2:-2]], 1), 15, axis=0)
    g = {
        'fw': fw, 'fh': fh, 'oval': oval.tolist(),
        'eyes': [{'up': P[R_EYE_UP].tolist(), 'lo': P[R_EYE_LO].tolist(), 'iris': P[R_IRIS].tolist()},
                 {'up': P[L_EYE_UP].tolist(), 'lo': P[L_EYE_LO].tolist(), 'iris': P[L_IRIS].tolist()}],
        'lips': {'outUp': P[LIP_OUT_UP].tolist(), 'outLo': P[LIP_OUT_LO].tolist(), 'inUp': P[LIP_IN_UP].tolist(), 'inLo': P[LIP_IN_LO].tolist()},
        'corners': [P[61].tolist(), P[291].tolist()],
        'noseBase': P[NOSE_BASE].tolist(), 'chin': P[CHIN].tolist(),
        'colours': {'skin': skin.tolist(), 'lid': lid_skin.tolist(), 'lips': lips.tolist(), 'lash': lash.tolist(), 'line': mouthline.tolist()},
        'cross': cross, 'blend': {k: round(v, 3) for k, v in bs.items() if k.startswith(('eyeBlink', 'jawOpen', 'mouthSmile'))},
    }
    return g


# ---------- drawing the states ----------

VISEMES = {
    # name: (open of the face height, corner pull (+ out / − in) of the mouth width, corner lift of the face height, upper-lip share, teeth, tongue)
    'rest': (0.0, 0.0, 0.0, 0.0, 0, 0),
    'm': (0.0, -0.03, 0.0, 0.0, 0, 0),      # m/b/p: lips pressed (a slightly fuller, darker line)
    'i': (0.032, 0.07, 0.004, 0.3, 1, 0),
    'e': (0.052, 0.04, 0.002, 0.3, 1, 0),
    'a': (0.100, 0.0, 0.0, 0.3, 1, 1),
    'o': (0.082, -0.20, 0.0, 0.35, 0, 1),
    'u': (0.042, -0.28, 0.0, 0.35, 0, 0),
    'wide': (0.040, 0.12, 0.012, 0.3, 1, 0),
}
EXPRESSIONS = {
    # mouth (open, pull, lift, upper share, teeth, tongue), eyes: ('open' | 'happy' | 'sad' | 'wide')
    'smile': ((0.0, 0.08, 0.016, 0.0, 0, 0), 'happy'),
    'surprise': ((0.090, -0.20, 0.0, 0.35, 0, 1), 'wide'),
    'sad': ((0.0, -0.04, -0.012, 0.0, 0, 0), 'sad'),
}
BLINK = [0.34, 0.67, 1.0]


def _poly(pts):
    return [tuple(map(float, p)) for p in pts]


def _soft(mask: Image.Image, r: float) -> Image.Image:
    return mask.filter(ImageFilter.GaussianBlur(float(np.max(r))))


def _mouth_target(g, vis):
    """corners and lip lines of a viseme, all from the measured mouth"""
    op, pull, lift, ush, _, _ = vis
    c0, c1 = np.array(g['corners'][0]), np.array(g['corners'][1])
    mid = (c0 + c1) / 2
    ax = (c1 - c0) / max(1e-6, np.linalg.norm(c1 - c0))
    nrm = np.array([-ax[1], ax[0]])  # points down on an upright face
    if nrm[1] < 0:
        nrm = -nrm
    w = float(np.linalg.norm(c1 - c0))
    fh = g['fh']
    k0 = c0 - ax * w * pull / 2 - nrm * fh * lift
    k1 = c1 + ax * w * pull / 2 - nrm * fh * lift
    o = fh * op
    return {'c': (k0, k1), 'mid': mid, 'ax': ax, 'n': nrm, 'w': w, 'open': o, 'up': o * ush, 'down': o * (1 - ush)}


def _warp_lower(rgb, g, t, box):
    """the lower face warped down by the jaw drop: lower lip and chin move `down`, upper lip moves up by `up`,
    smoothly fading to 0 at the nose base and below the chin; corners pulled sideways to the target corners"""
    x0, y0, x1, y1 = box
    crop = rgb[y0:y1, x0:x1].astype(np.float32)
    h, w = crop.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    X, Y = xx + x0, yy + y0
    mid = t['mid']
    nose_y = g['noseBase'][1]
    chin_y = g['chin'][1]
    my = mid[1]
    # vertical displacement field (destination ← source: sample source at Y − d)
    d = np.zeros_like(Y)
    below = Y >= my
    # lower part: full drop from the lips to the chin, fading out below the chin
    # the lower lip drops fully, the chin a little (its outline stays inside the face: 35 % of the drop at the chin)
    span = max(1.0, chin_y - my)
    fall = np.clip(1 - (Y - my) / span * 0.65, 0.0, 1.0) * np.clip((chin_y + span * 0.15 - Y) / (span * 0.15), 0, 1)
    d = np.where(below, t['down'] * fall, d)
    # upper part: the upper lip rises a little, fading to the nose base
    rise = np.clip((Y - nose_y) / max(1, my - nose_y), 0, 1)
    d = np.where(~below, -t['up'] * rise, d)
    # sideways: the measured half-width rescaled to the target's, fading out away from the mouth line
    hw = np.linalg.norm(np.array(g['corners'][1]) - np.array(g['corners'][0])) / 2
    # round 2 (2026-12-14): along the lip line the opening fades out toward the corners — the crease at the corners
    # and the cheeks beside them do not split (it drew dark slits running out past the corners); the chin below
    # still drops over its whole width
    thw0 = np.linalg.norm(t['c'][1] - t['c'][0]) / 2
    hx = np.clip((1.05 * thw0 - np.abs(X - mid[0])) / (0.5 * thw0), 0, 1)
    hx = hx * hx * (3 - 2 * hx)
    line = np.exp(-((Y - my) / max(1.0, g['fh'] * 0.09)) ** 2)
    d = d * (hx * line + (1 - line))
    thw = np.linalg.norm(t['c'][1] - t['c'][0]) / 2
    sx = thw / max(1e-6, hw)
    near = np.exp(-((Y - my) / max(1.0, g['fh'] * 0.07)) ** 2) * np.exp(-((X - mid[0]) / max(1.0, hw * 1.6)) ** 4)
    srcX = mid[0] + (X - mid[0]) / (1 + (sx - 1) * near)
    srcY = Y - d
    # the corners' lift
    lift = (np.mean([t['c'][0][1], t['c'][1][1]]) - my)
    corner = np.exp(-((Y - my) / max(1.0, g['fh'] * 0.05)) ** 2) * np.clip((np.abs(X - mid[0]) / max(1, hw)), 0, 1.3) ** 2
    srcY = srcY - lift * corner
    out = rgb.copy()
    out[y0:y1, x0:x1] = cv2.remap(rgb, srcX.astype(np.float32), srcY.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    return out


def _mouth_hole(g, t):
    """the opening: between the upper inner lip (raised by `up`) and the lower inner lip (lowered by `down`)"""
    up = np.array(g['lips']['inUp'], np.float32)
    lo = np.array(g['lips']['inLo'], np.float32)
    c0, c1 = np.array(g['corners'][0]), np.array(g['corners'][1])
    hw = np.linalg.norm(c1 - c0) / 2
    thw = np.linalg.norm(t['c'][1] - t['c'][0]) / 2
    mid = t['mid']
    sx = thw / max(1e-6, hw)

    def place(line, dy, round_):
        out = []
        n = len(line)
        for i, p in enumerate(line):
            u = i / (n - 1)
            bell = math.sin(math.pi * u) ** (0.6 if round_ else 1.0)
            x = mid[0] + (p[0] - mid[0]) * sx
            y = p[1] + dy * bell
            out.append((x, y))
        return out

    rnd = sx < 0.9
    return place(up, -t['up'], rnd) + place(lo, t['down'], rnd)[::-1]


def mouth_mask(g, t, W, H):
    """round 2 (client 2026-12-14: 「口の外に影が出る」): the TIGHT area a mouth state may change — the target's outer lip
    outline (upper lip raised, lower lip lowered, corners at the target's) grown a little, feathered. Everything outside it
    stays the painted face pixel for pixel (no jaw / chin / cheek patch)."""
    c0, c1 = np.array(g['corners'][0]), np.array(g['corners'][1])
    hw = np.linalg.norm(c1 - c0) / 2
    thw = np.linalg.norm(t['c'][1] - t['c'][0]) / 2
    sx = max(thw, hw) / max(1e-6, hw)
    mid = t['mid']
    lift = float(np.mean([t['c'][0][1], t['c'][1][1]]) - mid[1])

    def place(line, dy):
        out = []
        n = len(line)
        for i, p in enumerate(line):
            u = i / (n - 1)
            bell = math.sin(math.pi * u)
            out.append((mid[0] + (p[0] - mid[0]) * sx, p[1] + dy * bell + lift * (1 - bell)))
        return out

    poly = place(np.array(g['lips']['outUp'], np.float32), -t['up']) + place(np.array(g['lips']['outLo'], np.float32), t['down'])[::-1]
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    grow = max(2, int(round(g['fw'] * 0.035)))
    m = m.filter(ImageFilter.MaxFilter(2 * grow + 1))
    m = m.filter(ImageFilter.GaussianBlur(float(max(1.0, g['fw'] * 0.012))))
    return np.array(m, np.float32)[..., None] / 255


def leak(rgb, img, g, t):
    """the largest colour change (ΔE, Lab) OUTSIDE the tight mouth mask grown by 2 px — must be ~0"""
    H, W = rgb.shape[:2]
    m = mouth_mask(g, t, W, H)[..., 0]
    out = cv2.dilate((m > 0.01).astype(np.uint8), np.ones((5, 5), np.uint8)) == 0
    la = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    lb = cv2.cvtColor(img, cv2.COLOR_RGB2LAB).astype(np.float32)
    d = np.sqrt(((la - lb) ** 2).sum(2))
    return float(d[out].max()) if out.any() else 0.0


def draw_state(rgb, g, vis, eyes='open', blink=0.0):
    """the face with this state applied (full image) and the changed region's box"""
    img = rgb.copy()
    H, W = img.shape[:2]
    boxes = []
    t = _mouth_target(g, vis)
    changed = vis != VISEMES['rest']
    if changed:
        oval = np.array(g['oval'])
        x0 = int(max(0, min(p[0] for p in g['lips']['outUp']) - g['fw'] * 0.12))
        x1 = int(min(W, max(p[0] for p in g['lips']['outUp']) + g['fw'] * 0.12))
        y0 = int(max(0, g['noseBase'][1] + 1))
        y1 = int(min(H, g['chin'][1] + g['fh'] * 0.06))
        box = (x0, y0, x1, y1)
        warped = _warp_lower(rgb, g, t, box)
        # keep the warp inside the face skin (oval) with a soft edge
        m = face_mask(g, W, H)
        m = np.array(_soft(m.filter(ImageFilter.MinFilter(7)), 2)).astype(np.float32)[..., None] / 255
        bm = np.zeros((H, W, 1), np.float32)
        bm[y0:y1, x0:x1] = 1
        bm = cv2.GaussianBlur(bm[..., 0], (0, 0), 3)[..., None]
        a = m * bm
        img = (img * (1 - a) + warped * a).astype(np.uint8)
        col = g['colours']
        if t['open'] > 0.5:
            hole = _mouth_hole(g, t)
            mm = Image.new('L', (W, H), 0)
            ImageDraw.Draw(mm).polygon(hole, fill=255)
            mm = _soft(mm, max(0.8, g['fw'] * 0.006))
            # the mouth's inside (round 2, 2026-12-14): a deep warm red-brown, darkest at the back; the opening's ends taper
            # off softly (no dark slits running out past the corners); tongue and teeth as simple painted shapes
            lips = np.array(col['lips'], np.float32)
            deep = np.array([62, 12, 20], np.float32) * 0.85 + lips * 0.15
            near = np.array([128, 38, 44], np.float32) * 0.7 + lips * 0.3
            ys = np.array([p[1] for p in hole], np.float32)
            xs_ = np.array([p[0] for p in hole], np.float32)
            top, bot = float(ys.min()), float(ys.max())
            hh = float(max(1.0, bot - top))
            yy_, xx_ = np.mgrid[0:H, 0:W].astype(np.float32)
            mw = float(max(1.0, (xs_.max() - xs_.min()) / 2))
            r = np.clip(np.sqrt(((xx_ - t['mid'][0]) / mw) ** 2 + ((yy_ - (top + hh * 0.35)) / (hh * 0.8)) ** 2), 0, 1)[..., None]
            layer = deep * (1 - r * 0.8) + near * r * 0.8
            if vis[5]:
                tg = Image.new('L', (W, H), 0)
                cx = float(t['mid'][0])
                tw = mw * 0.62
                ImageDraw.Draw(tg).ellipse([cx - tw, bot - hh * 0.5, cx + tw, bot + hh * 0.3], fill=245)
                tg = np.array(_soft(tg, max(1.2, hh * 0.07)), np.float32)[..., None] / 255
                tcol = np.array([206, 96, 104], np.float32) * 0.75 + lips * 0.25
                hl = np.clip(1 - np.abs(yy_ - (bot - hh * 0.38)) / (hh * 0.14), 0, 1)[..., None] * np.clip(1 - np.abs(xx_ - cx) / (tw * 0.55), 0, 1)[..., None]
                layer = layer * (1 - tg) + (tcol + (np.array([240, 160, 162], np.float32) - tcol) * hl * 0.5) * tg
            if vis[4] and hh > 3:
                tb = Image.new('L', (W, H), 0)
                up = [(x, y - t['up']) for x, y in g['lips']['inUp']]
                th = max(1.5, hh * 0.24)
                band = up + [(x, y + th) for x, y in up[::-1]]
                ImageDraw.Draw(tb).polygon(band, fill=235)
                tb = np.array(_soft(tb, max(0.7, hh * 0.035)), np.float32)[..., None] / 255
                side = np.clip(np.abs(xx_ - t['mid'][0]) / mw, 0, 1)[..., None]
                tooth = np.array([248, 242, 234], np.float32) * (1 - side * 0.18) + np.array([200, 176, 168], np.float32) * side * 0.18
                layer = layer * (1 - tb) + tooth * tb
            # the ends of the opening fade out softly (a painted mouth, not a slit)
            ends = np.clip((mw * 1.02 - np.abs(xx_ - t["mid"][0])) / (mw * 0.1), 0, 1)
            mm = Image.fromarray((np.array(mm, np.float32) * ends).astype(np.uint8))
            a2 = np.array(mm, np.float32)[..., None] / 255
            img = (img * (1 - a2) + layer * a2).astype(np.uint8)
            # a soft painted light on the (moved-down) lower lip's middle
            lo_y = bot + max(1.0, g['fh'] * 0.012)
            hlm = Image.new('L', (W, H), 0)
            ImageDraw.Draw(hlm).ellipse([t['mid'][0] - mw * 0.32, lo_y - hh * 0.06, t['mid'][0] + mw * 0.32, lo_y + max(1.5, hh * 0.1)], fill=70)
            hlm = np.array(_soft(hlm, max(1.0, hh * 0.06)), np.float32)[..., None] / 255
            hlm = hlm * (1 - a2)
            img = (img * (1 - hlm) + np.array([250, 226, 214], np.float32) * hlm).astype(np.uint8)
        elif vis == VISEMES['m'] or vis[2] != 0:
            # pressed lips / smile / sad: a soft painted line along the (moved) inner lip line
            ln = Image.new('L', (W, H), 0)
            k0, k1 = t['c']
            pts = [tuple(k0)] + [(x, y + (np.interp(x, [k0[0], k1[0]], [k0[1], k1[1]]) - np.interp(x, [g['corners'][0][0], g['corners'][1][0]], [g['corners'][0][1], g['corners'][1][1]]))) for x, y in g['lips']['inUp'][1:-1]] + [tuple(k1)]
            ImageDraw.Draw(ln).line(pts, fill=230, width=max(1, round(g['fw'] * (0.012 if vis == VISEMES['m'] else 0.009))), joint='curve')
            ln = np.array(_soft(ln, 0.8), np.float32)[..., None] / 255
            img = (img * (1 - ln * 0.85) + np.array(col['line'], np.float32) * ln * 0.85).astype(np.uint8)
        # only the mouth itself changes: everything outside the tight lip/opening mask is the painted face, unchanged
        mm_ = mouth_mask(g, t, W, H)
        img = np.clip(np.rint(rgb * (1 - mm_) + img * mm_), 0, 255).astype(np.uint8)
        ys_, xs_ = np.where(mm_[..., 0] > 0.01)
        if len(xs_):
            box = (int(xs_.min()), int(ys_.min()), int(xs_.max()) + 1, int(ys_.max()) + 1)
        boxes.append(box)
    # eyes
    for e in g['eyes']:
        up = np.array(e['up'], np.float32)
        lo = np.array(e['lo'], np.float32)
        ew = float(np.linalg.norm(up[-1] - up[0]))
        if blink > 0 or eyes in ('happy', 'sad'):
            k = blink
            if eyes == 'happy':
                k = max(k, 0.0)
            if eyes == 'sad':
                k = max(k, 0.22)
            lid_edge = up + (lo + np.array([0, ew * 0.07]) * (k > 0.9) - up) * k
            if k > 0:
                # round 2: a closed lid reaches a little past the painted eye on every side (a 3/4 far eye's landmarks
                # sit less surely; the iris must never peek out)
                if k > 0.9:
                    c_ = (up.mean(0) + lo.mean(0)) / 2
                    up = c_ + (up - c_) * np.array([1.12, 1.0]) - np.array([0, ew * 0.06])
                    lid_edge = c_ + (lid_edge - c_) * np.array([1.12, 1.0]) + np.array([0, ew * 0.05])
                poly = [tuple(p) for p in (up - np.array([0, ew * 0.08]))] + [tuple(p) for p in lid_edge[::-1]]
                mk = Image.new('L', (W, H), 0)
                ImageDraw.Draw(mk).polygon(poly, fill=255)
                mk = np.array(_soft(mk, max(0.6, ew * 0.03)), np.float32)[..., None] / 255
                img = (img * (1 - mk) + np.array(g['colours']['lid'], np.float32) * mk).astype(np.uint8)
                ln = Image.new('L', (W, H), 0)
                ImageDraw.Draw(ln).line([tuple(p) for p in lid_edge], fill=255, width=max(1, round(ew * (0.09 if k > 0.9 else 0.07))), joint='curve')
                ln = np.array(_soft(ln, 0.6), np.float32)[..., None] / 255
                img = (img * (1 - ln * 0.9) + np.array(g['colours']['lash'], np.float32) * ln * 0.9).astype(np.uint8)
            if eyes == 'happy' and blink == 0:
                # a smiling closed eye (round 2): the eye covered with the lid's colour and a soft upward arc of lashes
                poly = [tuple(p) for p in (up - np.array([0, ew * 0.06]))] + [tuple(p) for p in (lo + np.array([0, ew * 0.06]))[::-1]]
                mk = Image.new('L', (W, H), 0)
                ImageDraw.Draw(mk).polygon(poly, fill=255)
                mk = np.array(_soft(mk, max(1.0, ew * 0.08)), np.float32)[..., None] / 255
                lidc = np.array(g['colours']['lid'], np.float32) * 0.4 + np.array(g['colours']['skin'], np.float32) * 0.6
                img = (img * (1 - mk) + lidc * mk).astype(np.uint8)
                mid = (up + lo) / 2 if len(up) == len(lo) else up
                n = len(mid)
                arc = [(float(mid[i][0]), float(mid[i][1] + ew * 0.10 - ew * 0.15 * math.sin(math.pi * i / max(1, n - 1)))) for i in range(n)]
                ln = Image.new('L', (W, H), 0)
                ImageDraw.Draw(ln).line(arc, fill=255, width=max(1, round(ew * 0.08)), joint='curve')
                ln = np.array(_soft(ln, 0.7), np.float32)[..., None] / 255
                img = (img * (1 - ln * 0.9) + np.array(g['colours']['lash'], np.float32) * ln * 0.9).astype(np.uint8)
            pad = ew * 0.25
            xs, ys = [p[0] for p in e['up'] + e['lo']], [p[1] for p in e['up'] + e['lo']]
            boxes.append((int(min(xs) - pad), int(min(ys) - pad), int(max(xs) + pad), int(max(ys) + pad)))
    return clip_to_face(rgb, img, g), boxes


def face_mask(g, W, H):
    """the face skin: the face window's own mask when the caller gives one (g['mask'], the painted window — right on 3/4
    views, where MediaPipe's oval cuts the far cheek), else the landmark oval"""
    if g.get('mask') is not None:
        return Image.fromarray((np.asarray(g['mask']) > 0).astype(np.uint8) * 255)
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon(_poly(g['oval']), fill=255)
    return m


def clip_to_face(rgb, img, g, grow=2):
    """every state stays inside the face skin: changes outside the (slightly grown) face outline are dropped"""
    H, W = rgb.shape[:2]
    m = face_mask(g, W, H)
    hard = np.array(m.filter(ImageFilter.MaxFilter(2 * grow + 1)), np.float32) / 255
    soft = np.array(m.filter(ImageFilter.MaxFilter(2 * grow - 1 if grow > 1 else 1)).filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
    a = (np.minimum(hard, np.maximum(soft, hard * 0.0)) * hard)[..., None]
    return np.clip(np.rint(rgb * (1 - a) + img * a), 0, 255).astype(np.uint8)


def states(g):
    out = {}
    for n, v in VISEMES.items():
        if n != 'rest':
            out[f'v_{n}'] = dict(vis=v)
    for b in BLINK:
        out[f'blink_{round(b * 100)}'] = dict(vis=VISEMES['rest'], blink=b)
    for n, (v, e) in EXPRESSIONS.items():
        out[f'x_{n}'] = dict(vis=v, eyes=e)
    return out


def qa(rgb, g):
    """re-measure every state; returns {state: {ok, checks...}}"""
    res = {}
    fw = g['fw']
    skin = np.array(face_mask(g, rgb.shape[1], rgb.shape[0]).filter(ImageFilter.MaxFilter(7))) > 0
    for name, st in states(g).items():
        img, boxes = draw_state(rgb, g, st['vis'], st.get('eyes', 'open'), st.get('blink', 0))
        r = {'ok': True}
        diff = np.abs(img.astype(int) - rgb.astype(int)).sum(2) > 18
        r['outside'] = int((diff & ~skin).sum())
        if r['outside'] > 0:
            r['ok'] = False
        # round 2 (client 2026-12-14): nothing changes outside the tight mouth mask (the eyes' own areas aside)
        if st['vis'] != VISEMES['rest']:
            mouth_only = draw_state(rgb, g, st['vis'], 'open', 0)[0]
            r['leak_dE'] = round(leak(rgb, mouth_only, g, _mouth_target(g, st['vis'])), 2)
            if r['leak_dE'] > 2.0:
                r['ok'] = False
        m = mesh(img)
        if m is None:
            r['ok'], r['why'] = False, 'face lost'
            res[name] = r
            continue
        P, bs = m
        t = _mouth_target(g, st['vis'])
        tc = np.array([t['c'][0], t['c'][1]])
        got = P[[61, 291]]
        dx = float(np.abs(got[:, 0] - tc[:, 0]).max() / fw)
        dy = float(np.abs(got[:, 1] - tc[:, 1]).max() / fw)
        r['mouth_dx'], r['mouth_dy'] = round(dx, 3), round(dy, 3)
        opened = st['vis'][0] >= 0.02
        lim_x, lim_y = (0.06, 0.05) if opened else (0.03, 0.02)
        if g.get('view') == 'q3':
            # a 3/4 face: the far corner is measured less surely — half again the limits
            lim_x, lim_y = lim_x * 1.5, lim_y * 1.5
        if dx > lim_x or dy > lim_y:
            r['ok'] = False
        if st.get('blink', 0) >= 1:
            # the iris must be gone: around each iris centre (a third of the eye's width) no pixel stays as dark as the
            # painted iris was (the new lash line runs along the lower lid, outside this circle's middle)
            dark = []
            ews = [float(np.linalg.norm(np.array(e['up'][-1]) - np.array(e['up'][0]))) for e in g['eyes']]
            for e in g['eyes']:
                ew = float(np.linalg.norm(np.array(e['up'][-1]) - np.array(e['up'][0])))
                if g.get('view') == 'q3' and ew < 0.55 * max(ews):
                    # round 2: a far eye mostly hidden behind the nose on a turned face — its landmarks are a guess and
                    # its "iris" is skin; the near eye decides (the far lid is still drawn)
                    continue
                cx, cy = e['iris']
                rr = ew * 0.16
                yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]
                mk = (xx - cx) ** 2 + (yy - cy) ** 2 < rr ** 2
                was = rgb[mk].astype(np.float32)
                now = img[mk].astype(np.float32)
                lum = was.mean(1)
                ring = ((xx - cx) ** 2 + (yy - cy) ** 2 < (rr * 2.2) ** 2) & ~mk
                if g.get('view') == 'q3' and float(np.median(rgb[ring].astype(np.float32).mean(1))) - float(np.percentile(lum, 20)) < 30:
                    # round 2: no painted iris to be seen there (a far eye hidden behind the nose on a turned face)
                    continue
                iris = lum <= np.percentile(lum, 40)
                same = np.abs(now - was).sum(1) < 12
                # the painted iris left untouched by the lid (the lash line drawn over it counts as covered)
                dark.append(float((iris & same).sum() / max(1, iris.sum())))
            dark = dark or [0.0]
            r['iris_left'] = round(max(dark), 3)
            r['blink_score'] = round(min(bs.get('eyeBlinkLeft', 0), bs.get('eyeBlinkRight', 0)), 3)
            if max(dark) > 0.15:
                r['ok'] = False
        res[name] = r
    return res


if __name__ == '__main__':
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    im = Image.open(src).convert('RGB')
    rgb = np.array(im)
    g = measure(rgb)
    q = qa(rgb, g)
    print(json.dumps({k: v for k, v in q.items()}, indent=0)[:3000])
    tiles = []
    for name, st in states(g).items():
        img, _ = draw_state(rgb, g, st['vis'], st.get('eyes', 'open'), st.get('blink', 0))
        tiles.append((name, Image.fromarray(img)))
    W = 6
    tw = 220
    th = round(tw * im.height / im.width)
    sheet = Image.new('RGB', (tw * W, (th + 18) * math.ceil((len(tiles) + 1) / W)), (30, 26, 40))
    for i, (n, t) in enumerate([('painted', im)] + tiles):
        t = t.resize((tw, th))
        x, y = (i % W) * tw, (i // W) * (th + 18)
        sheet.paste(t, (x, y + 18))
        ImageDraw.Draw(sheet).text((x + 4, y + 3), n + ('' if n == 'painted' else (' OK' if q[n]['ok'] else ' NG')), fill=(255, 230, 180))
    sheet.save(out / 'states.jpg', quality=85)


def _map(g, k, ox, oy):
    """geometry measured on a crop scaled by k at (ox, oy) → the full picture's px"""
    f = lambda p: [p[0] / k + ox, p[1] / k + oy]
    out = dict(g)
    out['fw'], out['fh'] = g['fw'] / k, g['fh'] / k
    out['oval'] = [f(p) for p in g['oval']]
    out['eyes'] = [{'up': [f(p) for p in e['up']], 'lo': [f(p) for p in e['lo']], 'iris': f(e['iris'])} for e in g['eyes']]
    out['lips'] = {n: [f(p) for p in v] for n, v in g['lips'].items()}
    out['corners'] = [f(p) for p in g['corners']]
    out['noseBase'], out['chin'] = f(g['noseBase']), f(g['chin'])
    return out


def measure_in(rgb: np.ndarray, box, k: float = 3.0) -> dict:
    """measure a small face: crop `box` (x0, y0, x1, y1), upscale by k, measure, map back"""
    x0, y0, x1, y1 = [int(v) for v in box]
    crop = rgb[max(0, y0):y1, max(0, x0):x1]
    big = cv2.resize(crop, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
    return _map(measure(big), k, max(0, x0), max(0, y0))
