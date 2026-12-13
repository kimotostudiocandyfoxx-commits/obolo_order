"""Client 2026-12-13 (ホームは動画をやめる / 川の揺らめきが川以外にもかかって歪む): one RGBA flow mask per home, drawn by hand
per painting so the motion stays exactly on the element it belongs to (round 2: the first masks came from the old
cinemagraph masks and leaked onto planets, rails, rocks and buildings).

  R = slow drift (open sky, clouds, aurora; never a planet, ring, moon, spire, balloon or building)
  G = falling water (only the painted fall streaks: bright, pale pixels inside each fall's box)
  B = breathe (light shafts, sun and door glows: brightness only, NO displacement)
  A = ripple, stored as (1 - ripple) so a plain viewer shows the RGB (wet floor, sea, ice: a small sideways ripple)

Shapes are in a 600x900 frame over the painting. Usage:
  python3 scripts/home-flow/masks.py   (reads apps/web/public/ac/stage/<planet>.webp, writes apps/web/public/ac/flow/<planet>.png)
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PUB = 'apps/web/public/ac'
W, H = 540, 810
K = W / 600


def poly(pts):
    im = Image.new('L', (W, H), 0)
    ImageDraw.Draw(im).polygon([(x * K, y * K) for x, y in pts], fill=255)
    return np.asarray(im, float) / 255


def ell(cx, cy, rx, ry=None):
    ry = rx if ry is None else ry
    im = Image.new('L', (W, H), 0)
    ImageDraw.Draw(im).ellipse([(cx - rx) * K, (cy - ry) * K, (cx + rx) * K, (cy + ry) * K], fill=255)
    return np.asarray(im, float) / 255


def box(x0, x1, y0, y1):
    return poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


def union(*ms):
    out = np.zeros((H, W))
    for m in ms:
        out = np.maximum(out, m)
    return out


def _f(m, f):
    return np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype('uint8')).filter(f), float) / 255


def blur(m, r):
    return _f(m, ImageFilter.GaussianBlur(r))


def grow(m, px):
    return _f(m, ImageFilter.MaxFilter(px * 2 + 1))


def shrink(m, px):
    return _f(m, ImageFilter.MinFilter(px * 2 + 1))


def pix(p):
    a = np.asarray(Image.open(f'{PUB}/stage/{p}.webp').convert('RGB').resize((W, H), Image.LANCZOS), float) / 255
    lum = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    mx, mn = a.max(-1), a.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    return a, lum, sat


def keep_in(region, cut):
    """a region minus the cut shapes, the cut grown a little and feathered so nothing near an object moves"""
    return np.clip(region - blur(grow(cut, 5), 4) * 1.8, 0, 1)


def falls(p, boxes):
    """the painted water only: pale bright pixels (white-blue streaks) inside each fall's box"""
    _, lum, sat = pix(p)
    pale = np.clip((lum - 0.42) / 0.18, 0, 1) * np.clip((0.5 - sat) / 0.25, 0, 1)
    region = union(*[box(*b) for b in boxes])
    return grow(pale * region, 1) * region


def spec(p):
    Z = np.zeros((H, W))
    a, lum, sat = pix(p)
    if p == 'moon':
        r, b = a[..., 0], a[..., 2]
        night = np.clip((0.34 - lum) / 0.1, 0, 1) * np.clip((b - r - 0.04) / 0.06, 0, 1) * box(0, 600, 0, 520)
        R = keep_in(shrink(night, 2), ell(415, 160, 108))
        shafts = poly([(55, 70), (245, 60), (335, 610), (240, 640), (60, 330)]) * np.clip((lum - 0.55) / 0.15, 0, 1)
        door = ell(390, 560, 45, 85) * np.clip((lum - 0.6) / 0.15, 0, 1)
        window = poly([(95, 115), (136, 125), (98, 323), (48, 290)])  # the stained-glass member window: nothing moves under it
        return keep_in(R, window), Z, keep_in(union(shafts, door), window), box(0, 600, 680, 900)
    if p == 'mars':
        sky = poly([(120, 0), (600, 0), (600, 275), (562, 275), (552, 335), (150, 335), (125, 205)])  # down to just above the far spires
        cut = union(
            ell(140, 192, 138),
            poly([(0, 118), (120, 130), (235, 175), (330, 232), (398, 288), (372, 326), (300, 312), (190, 268), (80, 228), (0, 214)]),
            poly([(0, 60), (60, 55), (85, 200), (115, 330), (135, 455), (0, 455)]),
            poly([(548, 455), (568, 265), (600, 262), (600, 455)]),
        )
        G = falls(p, [(58, 98, 395, 515), (162, 192, 438, 548), (292, 338, 498, 578), (352, 390, 502, 578), (552, 592, 440, 540)])
        leaves = grow(np.clip((a[..., 0] - a[..., 1] - 0.18) / 0.1, 0, 1) * np.clip((sat - 0.45) / 0.15, 0, 1) * box(0, 200, 680, 900), 4)  # the red leaves, bottom left
        rail_lamps = union(box(0, 600, 530, 618), box(438, 497, 750, 900), poly([(400, 745), (520, 655), (600, 640), (600, 700), (510, 720), (470, 760)]), leaves)
        return keep_in(sky, cut), G, Z, keep_in(poly([(0, 620), (600, 605), (600, 900), (0, 900)]), rail_lamps)
    if p == 'saturn':
        sky = poly([(160, 0), (600, 0), (600, 300), (470, 305), (420, 370), (330, 345), (160, 330)])
        cut = union(
            ell(190, 110, 145, 128),
            poly([(0, 150), (150, 115), (330, 60), (470, 20), (520, 45), (470, 90), (330, 150), (200, 215), (80, 260), (0, 265)]),
            ell(510, 165, 80), ell(305, 40, 14), ell(578, 295, 22),
            poly([(0, 150), (165, 150), (175, 460), (0, 460)]),
            poly([(80, 285), (440, 385), (440, 465), (320, 440), (60, 335)]),
            box(430, 600, 290, 470),
        )
        G = falls(p, [(122, 152, 238, 322), (212, 242, 282, 348), (482, 508, 328, 432), (556, 588, 388, 452)])
        # the record floor does not ripple: its grooves turn the sideways shift into a moiré (round 2)
        return keep_in(sky, cut), G, Z, Z
    if p == 'jupiter':
        sky = poly([(245, 0), (560, 0), (560, 150), (600, 150), (600, 230), (450, 215), (330, 230), (250, 120)])
        G = falls(p, [(308, 338, 318, 412), (268, 302, 438, 532), (333, 368, 578, 672), (492, 528, 518, 612), (548, 582, 258, 352), (543, 572, 392, 472), (448, 478, 662, 722)])
        B = poly([(40, 20), (240, 20), (300, 330), (180, 360), (40, 200)]) * np.clip((lum - 0.6) / 0.15, 0, 1)
        return keep_in(sky, union(ell(485, 330, 128), box(0, 250, 0, 900))), G, B, box(0, 600, 748, 900)
    if p == 'mercury':
        sky = poly([(0, 0), (600, 0), (600, 240), (480, 250), (470, 330), (300, 345), (240, 300), (0, 300)])
        cut = union(ell(420, 128, 56), poly([(0, 190), (300, 230), (310, 385), (0, 385)]), poly([(470, 240), (600, 230), (600, 385), (460, 385)]))
        return keep_in(sky, cut), Z, Z, box(0, 600, 392, 900)
    if p == 'venus':
        sky = box(120, 548, 0, 700)
        cut = union(poly([(355, 190), (440, 190), (500, 380), (510, 600), (340, 600)]), box(120, 545, 480, 610), box(130, 290, 395, 505), box(515, 580, 375, 505), ell(320, 392, 62))
        B = ell(320, 392, 70) * np.clip((lum - 0.6) / 0.15, 0, 1)
        return keep_in(sky, cut), Z, B, box(0, 600, 722, 900)
    if p == 'uranus':
        sky = poly([(130, 0), (600, 0), (600, 190), (520, 250), (420, 330), (300, 400), (130, 430), (0, 420), (0, 120), (130, 120)])
        cut = union(
            ell(425, 140, 155), poly([(150, 240), (330, 150), (560, 40), (600, 20), (600, 70), (420, 160), (260, 250), (150, 275)]),
            ell(150, 190, 118), ell(225, 62, 28), ell(285, 185, 22), ell(305, 322, 34), ell(432, 252, 28), ell(572, 138, 40), ell(250, 352, 18), ell(520, 200, 22),
            box(480, 600, 180, 430),
        )
        return keep_in(sky, cut), Z, Z, box(0, 600, 728, 900)
    if p == 'neptune':
        B = poly([(140, 0), (470, 0), (430, 330), (200, 330)]) * np.clip((lum - 0.55) / 0.15, 0, 1)
        B = keep_in(B, union(ell(285, 150, 98), box(60, 250, 200, 290)))
        G = falls(p, [(198, 252, 598, 712), (338, 422, 648, 722), (406, 442, 556, 622), (382, 418, 328, 422)])
        return Z, G, B, box(0, 600, 735, 900)
    if p == 'pluto':
        sky = poly([(0, 0), (600, 0), (600, 420), (430, 440), (300, 335), (180, 380), (0, 380)])
        books = np.clip((lum - 0.62) / 0.12, 0, 1) * np.clip((a[..., 0] - a[..., 2] - 0.02) / 0.08, 0, 1)
        cut = union(poly([(30, 210), (110, 95), (335, 108), (415, 325), (200, 305)]), ell(540, 100, 64), grow(books, 6), box(0, 600, 330, 900))
        return keep_in(sky, cut), falls(p, [(462, 482, 450, 515)]), Z, box(0, 600, 782, 900)
    raise KeyError(p)


def build(p):
    R, G, B, A = spec(p)
    R, G, B, A = blur(R, 2.5), blur(G, 1), blur(B, 4), blur(A, 3)
    out = np.stack([R, G, B, 1 - 0.96 * A], -1)  # never fully transparent (some decoders drop the RGB under alpha 0)
    os.makedirs(f'{PUB}/flow', exist_ok=True)
    Image.fromarray((np.clip(out, 0, 1) * 255).astype('uint8'), 'RGBA').save(f'{PUB}/flow/{p}.png', optimize=True)
    print(p, [round(float(c.mean()), 3) for c in (R, G, B, A)], os.path.getsize(f'{PUB}/flow/{p}.png'))


if __name__ == '__main__':
    for p in ['moon', 'mars', 'saturn', 'jupiter', 'mercury', 'venus', 'uranus', 'neptune', 'pluto']:
        build(p)
