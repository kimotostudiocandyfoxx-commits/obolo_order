"""Uranus 3D lab v3 (client 2026-12-14: "the 3D looks darker and denser than the painting"): grade each painted plate
toward the original home painting where that plate is what the rest view shows, so the 3D at rest reads as the painting.

A low-frequency colour gain (normalised blur of painting ÷ plate over the plate's visible region, clipped) is applied
to the whole plate; the plate keeps its own brushwork (the high frequencies), only its light and colour move to the
painting's. The big repainted sky also gets the painting's sky back where the painting is plain sky (its strong light
rays were the main colour difference). Writes the plates in place (apps/web/public/lab/uranus3d).

usage: python3 scripts/uranus3d/grade3.py [--report]
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, binary_dilation

PUB = 'apps/web/public'
LAB = f'{PUB}/lab/uranus3d'
ORIG = f'{PUB}/ac/stage/clean/uranus.webp'


def load(p):
    return np.asarray(Image.open(p).convert('RGBA')).astype(np.float64) / 255.0


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def nblur(img, m, s):
    """normalised blur: the mean of img over mask m near each pixel (img h×w×3, m h×w)"""
    num = np.stack([gaussian_filter(img[..., k] * m, s) for k in range(3)], -1)
    den = gaussian_filter(m, s)[..., None]
    return num / np.maximum(den, 1e-4), den[..., 0]


def grade(plate, orig, vis, s=10.0, lo=0.6, hi=1.6):
    """gain toward orig over vis (linear light), filled outward with a wider blur where the plate isn't visible"""
    pl = lin(plate[..., :3])
    og = lin(orig[..., :3])
    a, d1 = nblur(og, vis, s)
    b, _ = nblur(pl, vis, s)
    g = a / np.maximum(b, 1e-3)
    # where the plate is never seen at rest, carry the nearby gain outward (wider blur), then 1 far away
    g2, d2 = nblur(g, (d1 > 0.05).astype(float), s * 4)
    w = np.clip(d1 / 0.3, 0, 1)[..., None]
    w2 = np.clip(d2 / 0.05, 0, 1)[..., None]
    gain = g * w + (g2 * w2 + (1 - w2)) * (1 - w)
    gain = np.clip(gain, lo, hi)
    out = plate.copy()
    out[..., :3] = srgb(pl * gain)
    return out


def de(a, b, m):
    # rough ΔE in sRGB*100 (good enough to rank)
    d = np.sqrt((((a[..., :3] - b[..., :3]) * 100) ** 2).sum(-1))
    return float((d * m).sum() / max(m.sum(), 1))


def main():
    orig = load(ORIG)
    sky, far, mid, near = (load(f'{LAB}/{n}.webp') for n in ('sky', 'far', 'mid', 'near'))
    an, am, af = near[..., 3], mid[..., 3], far[..., 3]
    v_near = an
    v_mid = am * (1 - an)
    v_far = af * (1 - am) * (1 - an)
    v_sky = (1 - af) * (1 - am) * (1 - an)
    rep = '--report' in sys.argv
    for name, pl, vis in (('sky', sky, v_sky), ('far', far, v_far), ('mid', mid, v_mid), ('near', near, v_near)):
        before = de(pl, orig, vis)
        g = grade(pl, orig, vis)
        if name == 'sky':
            # the painting's own sky where it is plain sky (no balloon/cloud/object in the way): its exact light. The big
            # balloon's box and its surroundings keep the graded repaint (the 3D balloon stands there).
            bal = np.zeros(vis.shape, bool)
            H, W = vis.shape
            x, y, w, h = 0.079, 0.104, 0.351, 0.343
            bal[int(y * W):int((y + h) * W) + 1, int(x * W):int((x + w) * W) + 1] = True
            bal = binary_dilation(bal, iterations=18)
            keep = gaussian_filter((~bal).astype(float) * vis, 6)
            keep = np.clip(keep, 0, 1)[..., None]
            g[..., :3] = g[..., :3] * (1 - keep) + orig[..., :3] * keep
            # the two clouds cut from the painting drift as their own cards (cp0/cp1): under them the clean sky the
            # 2D home already uses (ac/sky/uranus/plate.webp, the top of the painting), so they never show twice
            pl = load(f'{PUB}/ac/sky/uranus/plate.webp')
            h = pl.shape[0]
            a = pl[..., 3:4]
            g[:h, :, :3] = g[:h, :, :3] * (1 - a) + pl[..., :3] * a
        after = de(g, orig, vis)
        print(f'{name}: visible {vis.mean() * 100:.0f}% of the frame, ΔE~ {before:.1f} → {after:.1f}')
        if not rep:
            Image.fromarray((np.clip(g, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{LAB}/{name}.webp', quality=92, method=6)


if __name__ == '__main__' and '--clouds' not in sys.argv:
    main()


def clouds():
    """the painted cloud cards (cs0..7): the painting's own cloud colour (warm cream, soft contrast) instead of their
    cooler, harder sheet colours — so a drifting card reads as one of the painting's clouds"""
    o = np.asarray(Image.open(ORIG).convert('RGB')).astype(np.float64)
    top = o[: int(o.shape[0] * 0.45)]
    bright = top[top.mean(-1) > 200]
    tgt_m, tgt_s = bright.mean(0), bright.std(0)
    for i in range(8):
        p = f'{LAB}/cs{i}.webp'
        c = np.asarray(Image.open(p).convert('RGBA')).astype(np.float64)
        w = c[..., 3] > 127
        m, sd = c[..., :3][w].mean(0), c[..., :3][w].std(0)
        k = np.clip(tgt_s / np.maximum(sd, 1) * 1.25, 0.4, 1.0)
        c[..., :3] = np.clip((c[..., :3] - m) * k + tgt_m * 0.97, 0, 255)
        Image.fromarray(c.astype(np.uint8)).save(p, quality=92, method=6)
        print(f'cs{i}: mean {m.round(0)} → {(tgt_m * 0.97).round(0)}, contrast ×{k.round(2)}')


if __name__ == '__main__' and '--clouds' in sys.argv:
    clouds()
