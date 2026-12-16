"""Head-to-body join (client 2026-12-16 「体とはめ込んだとき不自然」). Post-process of the hood-down heads (they feed the hood-up
faces too) and of the hood-down robes, always from the untouched originals in src/join-orig (idempotent):

  python3 join43.py heads <id> ...   defringe the head outline, clean the neck (no grey strokes), chin shadow + neck shading
  python3 join43.py robes            the hood-down robe's collar top: no flat cut beside the neck
  then:  python3 methodD.py up <id> ...; python3 methodD.py down <id> ...; python3 methodD.py gates <id> ...
"""
import json, shutil, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import methodD  # noqa: E402
from methodD import rgba, save, R43D  # noqa: E402

ORIG = HERE.parent / 'src' / 'join-orig'
VIEWS = ('front', 'q3', 'side', 'back')
NK = {'front': 0.18, 'back': 0.18}   # flat part of the robe's collar top (x half-width); front: no flat cut beside the neck
ROBE_TOP = 169  # the robe part's first painted row (join43.robes keeps it)
CFG = dict(defringe=3, shadow=0.15, neck_dark=0.16, grey_sat=70, feather=26)


def orig(path, name):
    """the untouched original of a file (kept the first time we see it)"""
    o = ORIG / name
    if not o.exists():
        ORIG.mkdir(parents=True, exist_ok=True)
        shutil.copy(path, o)
    return o


def defringe(im, width=3):
    """the outline's colour comes from the painting just inside it, never from the sheet's light grey"""
    a = im[..., 3]
    solid = (a > 235).astype(np.uint8)
    inner = cv2.erode(solid, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * width + 1, 2 * width + 1)))
    if not inner.any():
        return im
    src = np.where(inner > 0, 0, 255).astype(np.uint8)
    dist, lab = cv2.distanceTransformWithLabels(src, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.where(inner > 0)
    idx = np.zeros(lab.max() + 1, np.int64)
    idx[lab[ys, xs]] = np.arange(len(ys))
    near = idx[lab]
    ny, nx = ys[near], xs[near]
    band = (inner == 0) & (a > 0)
    # only a haze is replaced: a band pixel that is paler / greyer than the painting it borders (a thin dark or soft
    # structure — a lock of hair, an eyelash — keeps its own colour)
    cur = im[..., :3].astype(np.float32)
    nxt = im[ny, nx, :3].astype(np.float32)
    lum = lambda c: c @ np.array([0.299, 0.587, 0.114], np.float32)
    mx, mn = cur.max(2), cur.min(2)
    sat = (mx - mn) / np.maximum(mx, 1) * 255
    haze = (lum(cur) - lum(nxt) > 14) & (sat < 110)
    sel = band & haze
    out = im.copy()
    out[sel, :3] = im[ny[sel], nx[sel], :3]
    return out


def smooth_edge(im, sigma=1.7, lo=0.30, hi=0.62):
    """stair-stepped outline (the sheet's cut-out is a binary mask upscaled): the alpha near the edge is blurred and put back through a
    steep ramp, so the outline is a smooth curve with a 1-2 px soft edge; the inside stays solid and the colours are not touched
    (flyaway strands thinner than ~2 px are rounded off with the stairs)"""
    a = im[..., 3].astype(np.float32) / 255
    b = cv2.GaussianBlur(a, (0, 0), sigma)
    t = np.clip((b - lo) / (hi - lo), 0, 1)
    t = t * t * (3 - 2 * t)
    solid = cv2.erode((a > 0.97).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    out = np.where(solid, a, t)
    # never grow past the old edge by more than a pixel (the colours beyond it are the sheet's haze)
    out = np.minimum(out, cv2.dilate(a, np.ones((3, 3), np.uint8)))
    im = im.copy()
    im[..., 3] = np.clip(out * 255, 0, 255).astype(np.uint8)
    return im


def skin_mask(rgb):
    hsv = cv2.cvtColor(np.ascontiguousarray(rgb), cv2.COLOR_RGB2HSV).astype(np.int32)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    return (h >= 3) & (h <= 24) & (s > 35) & (v > 90)


def chin_row(mid, view, h):
    an = json.load(open(methodD.ANCH))[mid]
    ch = [an[v]['chin'][1] for v in ('front', 'q3') if v in an and 'chin' in an[v]]
    base = float(np.mean(ch))
    if view in ('front', 'q3') and view in an:
        return float(an[view]['chin'][1])
    return base


def neck_clean(im, chin, cfg):
    """below the chin: grey strokes / haze (the sheet's outline) are painted over with the neck's own skin, then a soft
    chin shadow and a slow darkening towards the collar (the hood's shade) on the skin only"""
    H, W = im.shape[:2]
    rgb = np.ascontiguousarray(im[..., :3])
    a = im[..., 3]
    rows = np.arange(H)[:, None].repeat(W, 1)
    below = rows > chin + 2
    sk = skin_mask(rgb) & (a > 200)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV).astype(np.int32)
    # grey / pale strokes in the neck zone that are not skin and not hair-dark: sheet haze
    stroke = below & (a > 8) & ~sk & (hsv[..., 1] < cfg['grey_sat']) & (hsv[..., 2] > 120)
    stroke = cv2.dilate(stroke.astype(np.uint8), np.ones((3, 3), np.uint8))
    # only strokes that touch skin (the neck's edge), not light hair beside it
    near_skin = cv2.dilate(sk.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    stroke = (stroke > 0) & near_skin & below
    if stroke.any():
        rgb = cv2.inpaint(rgb, stroke.astype(np.uint8) * 255, 3, cv2.INPAINT_TELEA)
    out = im.copy()
    out[..., :3] = rgb
    # shading on the skin below the chin
    sk2 = (skin_mask(rgb) & (a > 20)).astype(np.float32)
    sk2 = cv2.GaussianBlur(sk2, (0, 0), 1.2)
    k = max(8.0, 0.045 * H)
    d = np.clip(rows - chin, 0, None)
    chin_sh = cfg['shadow'] * np.exp(-d / k)
    chin_sh *= np.clip((rows - (chin - 12)) / 22, 0, 1)
    span = max(1.0, H - chin)
    neck_sh = cfg['neck_dark'] * np.clip((rows - chin) / span, 0, 1) ** 1.3
    f = 1 - (chin_sh + neck_sh) * sk2
    out[..., :3] = np.clip(rgb.astype(np.float32) * f[..., None], 0, 255).astype(np.uint8)
    return out


def heads(mids, cfg=CFG):
    for mid in mids:
        ears = methodD.ears_of(mid)
        for v in VIEWS:
            p = R43D / 'faces' / f'{mid}-head-{ears}-{v}.webp'
            o = orig(p, f'{mid}-head-{ears}-{v}.webp')
            im = rgba(o)
            im = defringe(im, cfg['defringe'])
            im = smooth_edge(im)
            if v != 'back':
                im = neck_clean(im, chin_row(mid, v, im.shape[0]), cfg)
            H_ = im.shape[0]
            # the head dissolves only where the robe's collar is already behind it (never a see-through row)
            jj = json.load(open(R43D / 'faces' / f'{mid}-ears-{ears}.json'))[v]['parts'][0]
            rr = json.load(open(R43D / 'rig.json'))['views'][v]['parts'][0]
            start = float(np.clip(rr['y'] + ROBE_TOP - jj['y'] + 6, 0, H_ - 2))
            fb = np.clip((H_ - 1 - np.arange(H_)) / max(2.0, min(cfg['feather'], H_ - 1 - start)), 0, 1)[:, None]
            fb = np.where(np.arange(H_)[:, None] < start, 1.0, fb)
            im[..., 3] = (im[..., 3] * (fb * fb * (3 - 2 * fb))).astype(np.uint8)
            save(im, p, 92)
        print('head', mid, ears)


# ---------------------------------------------------------------- robes


def robes(cfg=None):
    """the painted hood-down robe ends in a flat cut at the collar top (the shared head used to hide it). The cut is
    rounded: the collar's top falls away from the neck like the shoulder line, with a soft edge; the shared chest skin in the
    collar's V goes into the collar's shade (the member's neck fades into it; no second skin tone)"""
    for v in VIEWS:
        p = R43D / v / 'robe.webp'
        im = rgba(orig(p, f'robe-{v}.webp'))
        a = im[..., 3].astype(np.float32)
        H, W = a.shape
        top = np.argmax(a > 128, axis=0)
        r0 = int(top[top > 0].min())
        plate = np.where((top <= r0 + 3) & (top > 0))[0]
        cx, half = (plate.min() + plate.max()) / 2, (plate.max() - plate.min()) / 2
        X = np.arange(W)[None, :].repeat(H, 0)
        Y = np.arange(H)[:, None].repeat(W, 1)
        nk = NK.get(v, 0.4) * half
        dx = np.clip(np.abs(X - cx) - nk, 0, None)
        drop = 24.0 * np.clip(dx / 90.0, 0, 1) ** 1.5
        keep = np.clip((Y - (r0 + drop)) / 3.0 + 1.0, 0, 1)
        im[..., 3] = np.clip(a * keep, 0, 255).astype(np.uint8)
        # the V's chest skin -> collar shade
        rgb = np.ascontiguousarray(im[..., :3])
        hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV).astype(np.int32)
        sk = ((hsv[..., 0] >= 8) & (hsv[..., 0] <= 22) & (hsv[..., 1] >= 35) & (hsv[..., 1] <= 150) & (hsv[..., 2] > 140)
              & (im[..., 3] > 20) & (np.abs(X - cx) < 1.3 * half) & (Y < r0 + 150)).astype(np.uint8)
        # not the brooch: the gem's top (blue) and a margin above it end the V
        blue = (hsv[..., 0] >= 100) & (hsv[..., 0] <= 125) & (hsv[..., 1] > 140) & (im[..., 3] > 128)
        by = np.where(blue.any(1))[0]
        if len(by):
            sk[Y >= by.min() - 30] = 0
        n_, lb_ = cv2.connectedComponents(sk, connectivity=4)  # only the skin patch the neck stands in
        seed = lb_[int(r0 + 30), int(cx)]
        sk = (lb_ == seed).astype(np.uint8) if seed > 0 else np.zeros_like(sk)
        sk = cv2.morphologyEx(sk, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        m = cv2.GaussianBlur(sk.astype(np.float32), (0, 0), 1.5)[..., None]
        shade = np.array([58, 40, 36], np.float32) * (1.0 + 0.5 * np.clip((Y - r0) / 120.0, 0, 1))[..., None]
        im[..., :3] = np.clip(rgb * (1 - 0.85 * m) + shade * 0.85 * m, 0, 255).astype(np.uint8)
        save(im, p, 92)
        print('robe', v, 'top', r0, 'cx', cx, 'half', half)


if __name__ == '__main__':
    cmd, ids = sys.argv[1], sys.argv[2:]
    if cmd == 'heads':
        heads(ids)
    elif cmd == 'robes':
        robes()
