#!/usr/bin/env python3
"""Days 1–2 after the client's playtest (2026-11-28; design/refs/2026-11-28-playtest/README.md) — the stills composed
from pictures we already have (nothing repainted), written to apps/web/public/onboarding/s at 720×1280:

  d2-gate-open.jpg            the open gate, MONBAN stepped aside (the last frame of motion 11): the push toward the
                              Earth temple during which KIMORIN calls 「待ちなさい。」
  d2-kimorin-mouth-only.jpg   「なんですか、この怪しい建物は。」: black, only KIMORIN's mouth and cheeks in a soft pool of
  (+ -mouth.webp)             light (his eyes are not seen) — cropped from s/d2-pinpon-end and its open-mouth patch, so
                              the mouth still moves with the voice (media.ts STILL_MOUTH)

  obolon-back.webp            OBOLON seen from behind, for the foreground of the Moon-temple cut-in: the client's own
                              picture (onboarding/obolon.webp) with its two eyes covered by the orb's own black (the back of
                              the orb has no face) — nothing repainted, the orb and its corona are his

Usage: python3 scripts/playtest/build.py
"""
import os
import subprocess
import tempfile

import numpy as np
from PIL import Image, ImageFilter

OUT = 'apps/web/public/onboarding/s'
W, H = 720, 1280


def gate_open():
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'last.png')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-sseof', '-0.5', '-i', 'apps/web/public/onboarding/m11.mp4', '-update', '1', f], check=True)
        Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS).save(f'{OUT}/d2-gate-open.jpg', quality=88, optimize=True, progressive=True)


# the part of s/d2-pinpon-end under his eyes: the cheeks' blue swirls, the mouth, the chin (x0, y0, x1, y1)
CROP = (246, 550, 534, 680)
SCALE = 2.05
CENTRE_Y = 0.47  # the pool of light a little above the middle (the speech bubble sits low)


def mask(w, h):
    """a soft oval pool: full in the middle, fading to black well inside the crop's edges (no hard border)"""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (x - w / 2) / (w / 2)
    ny = (y - h * 0.46) / (h / 2)
    r = np.sqrt(nx ** 2 + ny ** 2)
    m = np.clip((1.0 - r) / 0.6, 0, 1)
    m = m * m * (3 - 2 * m)  # smoothstep
    # the top edge (where the eyes would be) falls off sooner: a shadow from above
    top = np.clip((y / h + 0.05) / 0.4, 0, 1)
    return m * (top * top * (3 - 2 * top))


def mouth_only():
    src = Image.open(f'{OUT}/d2-pinpon-end.jpg').convert('RGB').crop(CROP)
    pat = Image.open(f'{OUT}/d2-pinpon-end-mouth.webp').convert('RGBA').crop(CROP)
    w, h = round(src.width * SCALE), round(src.height * SCALE)
    src = src.resize((w, h), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
    pat = pat.resize((w, h), Image.LANCZOS)
    m = mask(w, h)
    # night tone: a touch darker and warmer, the light falling on him from the gate's lanterns
    a = np.asarray(src).astype(np.float32) / 255
    a = a ** 1.12 * np.array([1.02, 0.96, 0.88]) * 0.97
    ox, oy = (W - w) // 2, round(H * CENTRE_Y - h / 2)
    canvas = np.zeros((H, W, 3), np.float32)
    canvas[oy:oy + h, ox:ox + w] = a * m[..., None]
    # a faint film grain so the black is not a dead flat (the other stills have their own)
    rng = np.random.default_rng(7)
    canvas = np.clip(canvas + rng.normal(0, 0.006, canvas.shape), 0, 1)
    Image.fromarray((canvas * 255 + 0.5).astype(np.uint8), 'RGB').save(f'{OUT}/d2-kimorin-mouth-only.jpg', quality=90, optimize=True, progressive=True)
    # the open-mouth patch: the same crop, scale and place; toned and faded like the picture under it
    p = np.asarray(pat).astype(np.float32) / 255
    rgb = (p[..., :3] ** 1.12 * np.array([1.02, 0.96, 0.88]) * 0.97) * m[..., None]
    out = np.zeros((H, W, 4), np.float32)
    out[oy:oy + h, ox:ox + w, :3] = rgb
    out[oy:oy + h, ox:ox + w, 3] = p[..., 3]
    Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{OUT}/d2-kimorin-mouth-only-mouth.webp', 'WEBP', quality=90, method=6, exact=True)


def obolon_back():
    im = Image.open('apps/web/public/onboarding/obolon.webp').convert('RGBA')
    a = np.asarray(im).astype(np.float32)
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot(x - w / 2, y - h / 2) / (w / 2)
    lum = a[..., :3].mean(-1)
    # the eyes: bright pixels well inside the orb (the corona is outside 0.5 of the width)
    eyes = ((r < 0.42) & (lum > 6)).astype(np.uint8) * 255
    eyes = np.asarray(Image.fromarray(eyes).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255
    black = np.median(a[(r < 0.4) & (lum <= 6)][:, :3], axis=0)
    a[..., :3] = a[..., :3] * (1 - eyes[..., None]) + black * eyes[..., None]
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').save('apps/web/public/onboarding/obolon-back.webp', 'WEBP', quality=90, method=6, exact=True)


def hall_no_orb(cx=360, cy=730, r=66, pad=6):
    """s/d2-hall without the black orb painted in its pillar of light (client 2026-11-30: in the Earth temple's
    over-the-shoulder shot 'tr-obolon' the client's OBOLON is laid over that painted orb and floats — the painted
    corona peeked out above / below his and read as two OBOLONs overlapping). Each column of the orb's disc (centre
    (360, 730), ring radius 46, glow to ~66 at 720×1280) is filled from the hall just above to just below it, so the
    vertical beam and the pillars' lines run on through; feathered, a faint grain"""
    a = np.asarray(Image.open(f'{OUT}/d2-hall.jpg').convert('RGB')).astype(np.float32)
    out = a.copy()
    h, w = a.shape[:2]
    for x in range(cx - r - pad, cx + r + pad + 1):
        half = int(np.sqrt(max((r + pad) ** 2 - (x - cx) ** 2, 0)))
        y0, y1 = cy - half - 1, cy + half + 1
        top, bot = a[y0 - 4:y0 + 1, x].mean(0), a[y1:y1 + 5, x].mean(0)
        t = np.linspace(0, 1, y1 - y0 + 1)[:, None]
        out[y0:y1 + 1, x] = top * (1 - t) + bot * t
    y, x = np.mgrid[0:h, 0:w]
    m = np.clip((r + pad - np.hypot(x - cx, y - cy)) / pad, 0, 1)[..., None]
    out = out + np.random.default_rng(3).normal(0, 3.0, out.shape) * m
    res = a * (1 - m) + out * m
    Image.fromarray(np.clip(res, 0, 255).astype(np.uint8)).save(f'{OUT}/d2-hall-noorb.jpg', quality=88, optimize=True, progressive=True)


SRC = 'design/cast/playtest'
# the painted pictures shown as they are (design/playtest-art-queue.json)
PLATES = ['pp-hand', 'pp-head', 'pp-moon-kimorin', 'hatch-pinpon-earth', 'hatch-pinpon-sun', 'kimorin-holds-pinpon',
          # the eggs over the Moon temple's water bowl (the same terrace as s/moon-bowl)
          'egg-bowl-stir', 'egg-bowl-rise', 'egg-bowl-float', 'egg-bowl-gem-moon', 'egg-bowl-crack-moon', 'egg-bowl-gem-sun', 'egg-bowl-crack-sun',
          # the member's egg burst open at the bowl, an empty ball of light where {bati} comes out (HatchStep, 2026-11-30)
          'egg-bowl-hatch-moon', 'egg-bowl-hatch-sun',
          # KIMORIN in the lab coat where d2-kimorin-after-nowing stands: the first frame of the robe change (2026-11-30)
          'd2-kimorin-labcoat-before',
          # the robe without the dragon wing (e3904ed4) and the run back with the goggles up (playtest 2026-11-30)
          'kimorin-sun-nowing', 'd2-kimorin-after-nowing', 'd2-moon-bed-nowing', 'd2-hall-run-goggles-up',
          # the over-the-shoulder shots painted whole, KIMORIN's back in the picture (client 2026-11-30: the cut-out over the
          # plate looked roughly cut): the gate (goggles over his eyes), the Earth temple (no orb: the client's OBOLON is laid
          # over it), the rocket plaza (goggles up)
          'd2-gate-near-ots', 'd2-hall-noorb-kb', 'gh-ots-base-kb',
          # the egg's pinpon cut-ins in the red robe, the device held in his paws (client 2026-12-01)
          'pp-hand-robe', 'pp-head-robe',
          # the day-2 countdown's skip: the two in the Moon bed wide awake, eyes glowing (M-R383)
          'd2-moon-bed-awake', 'd2-moon-bed-sleep', 'd2-moon-bed-awake2', 'd1-wait-moon']
# KIMORIN facing us, painted twice (the second an edit with the mouth open): the box around his mouth in the painting
# (x0, y0, x1, y1 at 1080×1920) where the open mouth is cut out as the still's mouth patch (media.ts STILL_MOUTH)
# client 2026-11-30: the found box missed the mouth on four (the edit changed more than the mouth) — set by eye
MOUTHS = {'rv-kimorin': None, 'tk-kimorin': None, 'tk-kimorin-shock': (480, 866, 590, 934), 'tk-kimorin-sky': None,
          'bw-kimorin': None, 'bw-kimorin-robe': (406, 876, 518, 948), 'd2-gate-kimorin-face-goggles-up': (462, 993, 628, 1077),
          'd2-hall-run-goggles-up': (489, 1402, 601, 1474), 'd2-kimorin-after-nowing': (480, 832, 592, 904),
          # the money talk's faces (client 2026-11-30), boxes set by eye
          'tk-kimorin-sly': (404, 838, 516, 910), 'tk-kimorin-surprised': (360, 888, 480, 990), 'tk-kimorin-wary': (434, 858, 546, 950),
          # repainted facing the camera, natural (client 2026-12-01), boxes set by eye
          'tk-kimorin-sky2': (362, 832, 512, 916), 'tk-kimorin-surprised2': (396, 830, 500, 936)}
# KIMORIN's back views painted on chroma green → cut-outs in apps/web/public/onboarding (as scripts/rocket/build.py)
CUTOUTS = ['kb-ots-robe', 'kb-back-straight', 'kb-back-straight-2', 'kb-back-plaza', 'kb-ots-up']


def moon_bowl():
    """the Moon temple's water-bowl terrace as the Bati chat shows it (talk/moon/temple-bati.webp, lib/talk/zones.ts): the
    story's conversations by the bowl are set there too (client playtest 2026-11-28)"""
    Image.open('apps/web/public/talk/moon/temple-bati.webp').convert('RGB').resize((W, H), Image.LANCZOS).save(f'{OUT}/moon-bowl.jpg', quality=88, optimize=True, progressive=True)


def plates():
    moon_bowl()
    done = []
    for i in PLATES:
        if os.path.exists(f'{SRC}/{i}.jpg'):
            Image.open(f'{SRC}/{i}.jpg').convert('RGB').resize((W, H), Image.LANCZOS).save(f'{OUT}/{i}.jpg', quality=88, optimize=True, progressive=True)
            done.append(i)
    return done


def mouth_box(closed, opened):
    """where the two paintings differ most in the face's lower middle: the mouth (when no box is given)"""
    d = np.abs(closed - opened).sum(-1)
    h, w = d.shape
    sub = d[int(h * 0.3):int(h * 0.7), int(w * 0.25):int(w * 0.8)]
    ys, xs = np.nonzero(sub > 120)
    if not len(ys):
        return None
    cy, cx = int(np.median(ys)) + int(h * 0.3), int(np.median(xs)) + int(w * 0.25)
    return (cx - 56, cy - 36, cx + 56, cy + 36)


def talking(i):
    """the closed-mouth painting as the still, the open mouth (feathered, from the edit) as its -mouth.webp"""
    if not (os.path.exists(f'{SRC}/{i}.jpg') and os.path.exists(f'{SRC}/{i}-open.jpg')):
        return False
    closed = np.asarray(Image.open(f'{SRC}/{i}.jpg').convert('RGB')).astype(np.float32)
    opened = np.asarray(Image.open(f'{SRC}/{i}-open.jpg').convert('RGB').resize((closed.shape[1], closed.shape[0]))).astype(np.float32)
    box = MOUTHS.get(i) or mouth_box(closed, opened)
    x0, y0, x1, y1 = box
    h, w = closed.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    # a soft oval over the box: the open mouth fully inside, fading out at the edge (no seam on the fur)
    nx = (x - (x0 + x1) / 2) / ((x1 - x0) / 2)
    ny = (y - (y0 + y1) / 2) / ((y1 - y0) / 2)
    r = np.sqrt(nx ** 2 + ny ** 2)
    a = np.clip((1.15 - r) / 0.35, 0, 1)
    out = np.dstack([opened, a * 255]).astype(np.uint8)
    Image.fromarray(closed.astype(np.uint8), 'RGB').resize((W, H), Image.LANCZOS).save(f'{OUT}/{i}.jpg', quality=88, optimize=True, progressive=True)
    Image.fromarray(out, 'RGBA').resize((W, H), Image.LANCZOS).save(f'{OUT}/{i}-mouth.webp', 'WEBP', quality=90, method=6, exact=True)
    return True


def cutouts():
    import importlib.util
    # scripts/rocket/build.py (the shared matte and the green taken out of the feathers), loaded under its own name:
    # it imports scripts/cast/build.py as `build`
    spec = importlib.util.spec_from_file_location('rocket_build', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'rocket', 'build.py'))
    rocket = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(rocket)
    rocket.SRC = SRC
    done = []
    for i in CUTOUTS:
        if os.path.exists(f'{SRC}/{i}.jpg'):
            im, a, n = rocket.cutout(i)
            done.append((i, im.size, n))
    return done


if __name__ == '__main__':
    gate_open()
    mouth_only()
    obolon_back()
    hall_no_orb()
    print('wrote', f'{OUT}/d2-hall-noorb.jpg', f'{OUT}/d2-gate-open.jpg', f'{OUT}/d2-kimorin-mouth-only.jpg', f'{OUT}/d2-kimorin-mouth-only-mouth.webp')
    print('plates', plates())
    print('talking', [i for i in MOUTHS if talking(i)])
    print('cutouts', cutouts())
