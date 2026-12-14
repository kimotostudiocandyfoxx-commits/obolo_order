"""Uranus home as a painted 3D scene (client 2026-12-14, 天王星を3Dで試す): cut the lab's plates into depth layers and write
apps/web/public/lab/uranus3d/ (pictures + layout.json) for /lab/uranus3d.

Inputs: the home painting (public/ac/stage/clean/uranus.webp), its balloon bits and 2D cloud cut-outs, and the lab's
generations in design/style-ac/uranus3d/lab/out (plate-sky, plate-far, plate-mid, clouds-sheet, balloon.glb, depth-*).
Without the generations it writes a provisional scene (the painting as one plate + the bits) so the code can be checked.

Layers, far to near (z: painting widths behind the floor plane; the camera rests 3.2 in front of it):
  sky      plate-sky (no clouds, no balloons; the planet and its rays kept)              z 40
  clouds   the painting's own two cloud cut-outs + the painted cloud sheet's clouds         z 7..22
  far      plate-far, its far part (islands, castles, waterfalls) by depth, with relief   z 4 (±1.6)
  balloons the 8 small balloons (the home's bits) at their own distance                    z 0.9..6
  mid      plate-mid, the shop, the garden and the floor, with relief (the floor comes forward) z 0 (±0.5)
  big balloon (3D model, or its painted cut-out)                                            z 0.8
  near     the painting's near things (left pillar and lamp, right wall, the branch)      z −0.22
"""
import json
import os
import sys

import cv2
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PUB = os.path.join(ROOT, 'apps/web/public')
LAB = os.path.join(ROOT, 'design/style-ac/uranus3d/lab')
OUT = os.path.join(PUB, 'lab/uranus3d')
IW, IH = 1024, 1536


def rd(p, flags=cv2.IMREAD_UNCHANGED):
    im = cv2.imread(p, flags)
    if im is None:
        raise FileNotFoundError(p)
    return im


def fit(im, w=IW, h=IH):
    return im if im.shape[1] == w and im.shape[0] == h else cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)


def wr(name, im, q=88):
    p = os.path.join(OUT, name)
    cv2.imwrite(p, im, [cv2.IMWRITE_WEBP_QUALITY, q])
    return name


def depth_of(name, like=None):
    p = os.path.join(LAB, 'out', f'depth-{name}.png')
    if not os.path.exists(p):
        return None
    d = rd(p, cv2.IMREAD_ANYDEPTH).astype(np.float32)
    d = (d - d.min()) / max(1e-6, d.max() - d.min())
    return fit(d) if like is None else cv2.resize(d, (like.shape[1], like.shape[0]))


def soft(mask, grow=2, feather=3):
    m = (mask > 0).astype(np.uint8) * 255
    if grow > 0:
        m = cv2.dilate(m, np.ones((grow * 2 + 1, grow * 2 + 1), np.uint8))
    if grow < 0:
        m = cv2.erode(m, np.ones((-grow * 2 + 1, -grow * 2 + 1), np.uint8))
    return cv2.GaussianBlur(m, (feather * 2 + 1, feather * 2 + 1), 0) if feather else m


def keep_big(mask, min_frac=0.0005):
    n, lab, st, _ = cv2.connectedComponentsWithStats((mask > 0).astype(np.uint8))
    out = np.zeros_like(mask)
    for k in range(1, n):
        if st[k, 4] >= min_frac * mask.size:
            out[lab == k] = 255
    return out


def rgba(bgr, a):
    return np.dstack([bgr, a])


def depth_png(name, d, side=256):
    """a plate's relief: small, smooth (no stair steps), white = near"""
    h = int(round(side * IH / IW))
    sm = cv2.GaussianBlur(cv2.resize(d, (side, h), interpolation=cv2.INTER_AREA), (0, 0), 2.2)
    cv2.imwrite(os.path.join(OUT, name), (np.clip(sm, 0, 1) * 255).astype(np.uint8))
    return name


def cloud_sprites(sheet_path):
    """the painted cloud sheet (clouds on flat teal) keyed into separate sprites with soft alpha"""
    im = rd(sheet_path, cv2.IMREAD_COLOR)
    lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
    # the ground: the median of the border
    b = np.concatenate([lab[:6].reshape(-1, 3), lab[-6:].reshape(-1, 3), lab[:, :6].reshape(-1, 3), lab[:, -6:].reshape(-1, 3)])
    g = np.median(b, 0)
    dist = np.sqrt(((lab - g) ** 2).sum(2))
    a = np.clip((dist - 10) / 30, 0, 1)
    # unmix the teal from the edges (the cloud's own colour where it is see-through)
    gb = cv2.cvtColor(np.uint8([[g]]), cv2.COLOR_LAB2BGR)[0, 0].astype(np.float32)
    col = im.astype(np.float32)
    aa = np.maximum(a, 0.05)[..., None]
    un = np.clip((col - gb * (1 - aa)) / aa, 0, 255).astype(np.uint8)
    m = keep_big((a > 0.25).astype(np.uint8) * 255, 0.002)
    n, labs, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(m, np.ones((9, 9), np.uint8)))
    out = []
    for k in range(1, n):
        x, y, w, h, area = st[k]
        if area < 0.004 * m.size:
            continue
        pad = 10
        x0, y0 = max(0, x - pad), max(0, y - pad)
        x1, y1 = min(im.shape[1], x + w + pad), min(im.shape[0], y + h + pad)
        reg = (labs[y0:y1, x0:x1] == k)
        alpha = (a[y0:y1, x0:x1] * reg * 255).astype(np.uint8)
        alpha = cv2.GaussianBlur(alpha, (3, 3), 0)
        out.append(rgba(un[y0:y1, x0:x1], alpha))
    return out


def match_colour(sprites, refs):
    """the sheet's clouds in the painting's own cloud colours (LAB mean/spread of the painting's cut clouds)"""
    px = np.concatenate([cv2.cvtColor(r[..., :3], cv2.COLOR_BGR2LAB)[r[..., 3] > 160].astype(np.float32) for r in refs])
    mu, sd = px.mean(0), px.std(0) + 1e-3
    out = []
    for sp in sprites:
        lab = cv2.cvtColor(sp[..., :3], cv2.COLOR_BGR2LAB).astype(np.float32)
        m = sp[..., 3] > 160
        smu, ssd = lab[m].mean(0), lab[m].std(0) + 1e-3
        lab = (lab - smu) / ssd * sd + mu
        bgr = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)
        # a softer edge than the keyed one: the painting's clouds melt into the sky
        a = cv2.GaussianBlur(sp[..., 3], (0, 0), 2.2)
        out.append(rgba(bgr, a))
    return out


def main():
    os.makedirs(os.path.join(OUT, 'blank'), exist_ok=True)
    # the members' overlay reads the planet from its picture's name: a see-through picture called uranus.webp
    cv2.imwrite(os.path.join(OUT, 'blank/uranus.webp'), np.zeros((4, 4, 4), np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 100])
    paint = rd(os.path.join(PUB, 'ac/stage/clean/uranus.webp'), cv2.IMREAD_COLOR)
    have = lambda n: os.path.exists(os.path.join(LAB, 'out', n))
    final = all(have(n) for n in ['plate-sky.png', 'plate-far.png', 'plate-mid.png']) and have('depth-uranus.png')
    layers = []
    if not final:
        layers.append({'id': 'painting', 'kind': 'plate', 'src': wr('painting.webp', paint), 'box': [0, 0, 1, 1], 'z': 0})
    else:
        sky = fit(rd(os.path.join(LAB, 'out/plate-sky.png'), cv2.IMREAD_COLOR))
        far = fit(rd(os.path.join(LAB, 'out/plate-far.png'), cv2.IMREAD_COLOR))
        mid = fit(rd(os.path.join(LAB, 'out/plate-mid.png'), cv2.IMREAD_COLOR))
        d0 = depth_of('uranus')
        dfar = depth_of('plate-far')
        dmid = depth_of('plate-mid')
        cfg = json.load(open(os.path.join(LAB, 'cut.json'))) if os.path.exists(os.path.join(LAB, 'cut.json')) else {}
        yy, xx = np.mgrid[0:IH, 0:IW] / np.array([IH, IW])[:, None, None]
        # the depth model's numbers are crowded at the far end (the floor takes most of the range): spread them
        spread = lambda d, g=0.45: np.clip(d, 0, 1) ** g
        # sky: the whole plate
        # the new sky's light rays are stronger than the painting's: soften them toward the sky's own blur
        sky = cv2.addWeighted(sky, 0.62, cv2.GaussianBlur(sky, (0, 0), 28), 0.38, 0)
        # and in the painting's own warmer sky colours (LAB mean/spread of the painting's upper half)
        ref = cv2.cvtColor(paint[: IH // 2], cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
        lab = cv2.cvtColor(sky, cv2.COLOR_BGR2LAB).astype(np.float32)
        lab = (lab - lab.reshape(-1, 3).mean(0)) / (lab.reshape(-1, 3).std(0) + 1e-3) * (ref.std(0) * 0.85) + ref.mean(0)
        sky = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)
        layers.append({'id': 'sky', 'kind': 'plate', 'src': wr('sky.webp', sky, 84), 'box': [0, 0, 1, 1], 'z': 40})
        # far: everything of the far plate that is not sky (by its own depth); the skyline 12 behind, the sea of clouds 3
        far_m = keep_big((dfar > cfg.get('far', 0.03)).astype(np.uint8) * 255, 0.002)
        far_m = soft(far_m, 0, 2)
        fd = spread(dfar)
        layers.append({'id': 'far', 'kind': 'plate', 'src': wr('far.webp', rgba(far, far_m)), 'box': [0, 0, 1, 1], 'z': 12, 'depth': depth_png('far-d.png', fd), 'relief': 9})
        # mid: the land of the mid plate (shop, garden, hill, floor): the hill 1.4 behind the floor plane, the near floor
        # a little in front of it
        mid_m = keep_big((dmid > cfg.get('mid', 0.045)).astype(np.uint8) * 255, 0.004)
        mid_m = soft(mid_m, 0, 2)
        md = spread(dmid)
        layers.append({'id': 'mid', 'kind': 'plate', 'src': wr('mid.webp', rgba(mid, mid_m)), 'box': [0, 0, 1, 1], 'z': 1.4, 'depth': depth_png('mid-d.png', md), 'relief': 1.8})
        # near: what the mid edit took out of the painting (the pillar and lamp at the left, the wall at the right, the
        # branch at the top) — found as the difference between the painting and the mid plate — minus the big balloon
        o = paint.astype(np.float32)
        diff = cv2.GaussianBlur(np.abs(cv2.GaussianBlur(o, (0, 0), 3) - cv2.GaussianBlur(mid.astype(np.float32), (0, 0), 3)).sum(2), (0, 0), 3)
        near = (diff > cfg.get('near', 60)) & ((xx < 0.3) | (xx > 0.8) | (yy < 0.24))
        # the big balloon (it is a model of its own): its own cut-out mask, a little grown
        bm = np.zeros((IH, IW), np.uint8)
        bsrc = rd(os.path.join(LAB, 'src/balloon-mask.png'), cv2.IMREAD_GRAYSCALE)
        bm[140:140 + bsrc.shape[0], 60:60 + bsrc.shape[1]] = bsrc
        bm = cv2.dilate(bm, np.ones((7, 7), np.uint8))
        near &= bm == 0
        near &= ~((yy < 0.3) & (xx > 0.42) & (xx < 0.8))
        near_m = keep_big(near.astype(np.uint8) * 255, 0.0015)
        # its edge from the painting's own detail (the diff is blurred): tighten where the painting matches the mid plate
        sharp = np.abs(o - mid.astype(np.float32)).sum(2) > 45
        near_m = np.where((near_m > 0) & (sharp | (cv2.erode(near_m, np.ones((9, 9), np.uint8)) > 0)), 255, 0).astype(np.uint8)
        near_m = soft(keep_big(near_m, 0.0015), 0, 2)
        layers.append({'id': 'near', 'kind': 'plate', 'src': wr('near.webp', rgba(paint, near_m)), 'box': [0, 0, 1, 1], 'z': -0.3})
        dbg = np.concatenate([cv2.resize(rgba(sky, np.full(far_m.shape, 255, np.uint8)), (256, 384)), cv2.resize(rgba(far, far_m), (256, 384)), cv2.resize(rgba(mid, mid_m), (256, 384)), cv2.resize(rgba(paint, near_m), (256, 384))], 1)
        if os.environ.get('U3D_DEBUG'):
            cv2.imwrite(os.environ['U3D_DEBUG'], dbg)
    # the 8 small balloons of the home (cut out before for the 2D home): their own distance
    bits = [
        (0, [0.3438, 0.0469, 0.0684, 0.0690], 0.9), (1, [0.4570, 0.0768, 0.0410, 0.0365], 1.0), (2, [0.8965, 0.1120, 0.1035, 0.1107], 0.4),
        (3, [0.4473, 0.1810, 0.0605, 0.0560], 0.8), (4, [0.8418, 0.2005, 0.0527, 0.0534], 0.95), (5, [0.6738, 0.2435, 0.0898, 0.1029], 0.55),
        (6, [0.4551, 0.3125, 0.1113, 0.1159], 0.35), (7, [0.3828, 0.3659, 0.0625, 0.0586], 0.75),
    ]
    for k, box, dep in bits:
        b = rd(os.path.join(PUB, f'ac/stage/bits/uranus-{k}.webp'))
        layers.append({'id': f'balloon-{k}', 'kind': 'balloon', 'src': wr(f'b{k}.webp', b, 90), 'box': box, 'z': round(2.0 + dep * 9.0, 2), 'bob': round(0.003 + 0.004 * (1 - dep), 4), 'period': round(7 + dep * 6, 2), 'phase': round(k * 0.37 % 1, 3)})
    # clouds: the painting's own two (where they were painted) and the painted sheet's, spread over the sky in depth
    sky_cfg = [(0, [0.42285, 0.30599, 0.27344, 0.15755], 9.0), (1, [0.20312, 0.0, 0.32324, 0.13346], 16.0)]
    for k, box, z in sky_cfg:
        c = rd(os.path.join(PUB, f'ac/sky/uranus/c{k}.webp'))
        layers.append({'id': f'cloud-p{k}', 'kind': 'cloud', 'src': wr(f'cp{k}.webp', c, 88), 'box': box, 'z': z, 'drift': round(0.0016 + 0.0008 * k, 5), 'life': 1e9, 'phase': 0.5 if k == 0 else 0.5})
    sheet = os.path.join(LAB, 'out/clouds-sheet.png')
    if os.path.exists(sheet):
        rng = np.random.default_rng(11)
        refs = [rd(os.path.join(PUB, f'ac/sky/uranus/c{k}.webp')) for k in (0, 1)]
        sprites = [sp for sp in match_colour(cloud_sprites(sheet), refs) if sp.shape[1] > 90]
        names = [wr(f'cs{n}.webp', sp, 86) for n, sp in enumerate(sprites)]
        # where the painting has its cloud masses: a band behind and around the islands (big, nearer), and the upper sky
        # (smaller, further); x spread so the wrap never bunches them
        plan = [(0.28, 0.46, 8, 13, 0.32, 0.5, 9), (0.0, 0.24, 14, 24, 0.16, 0.3, 9)]
        n = 0
        for y0, y1, z0, z1, w0, w1, count in plan:
            xs = (np.arange(count) + rng.uniform(0, 1, count)) / count * 1.5 - 0.35
            for x in xs:
                k = n % len(sprites)
                sp = sprites[k]
                z = float(rng.uniform(z0, z1))
                w = float(rng.uniform(w0, w1))
                h = w * sp.shape[0] / sp.shape[1] / (IH / IW)
                y = float(rng.uniform(y0, y1)) - h * 0.5
                layers.append({'id': f'cloud-s{n}', 'kind': 'cloud', 'src': names[k], 'box': [round(float(x), 4), round(y, 4), round(w, 4), round(h, 4)], 'z': round(z, 2), 'drift': round(float(rng.uniform(0.0015, 0.003)) * (12 / z), 5), 'life': round(float(rng.uniform(80, 150)), 1), 'phase': round(float(rng.uniform(0, 1)), 3), 'opacity': round(0.82 if z > 16 else 0.95, 2)})
                n += 1
    lay = {'iw': IW, 'ih': IH, 'layers': layers}
    glb = os.path.join(LAB, 'out/balloon.glb')
    crop = rd(os.path.join(LAB, 'src/balloon-rgba.png')) if os.path.exists(os.path.join(LAB, 'src/balloon-rgba.png')) else None
    if crop is not None:
        # tight to the balloon itself (envelope and basket; the ribbons' thin ends left out of the box)
        ys, xs = np.nonzero(crop[..., 3] > 128)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        crop = crop[y0:y1, x0:x1]
        big_box = [(60 + x0) / IW, (140 + y0) / IH, (x1 - x0) / IW, (y1 - y0) / IH]
        front = wr('balloon-front.webp', crop, 90)
        if os.path.exists(glb) and final:
            import shutil
            small = glb
            shutil.copy(small if os.path.exists(small) else glb, os.path.join(OUT, 'balloon.glb'))
            lay['model'] = {'src': 'balloon.glb', 'front': front, 'box': big_box, 'z': 0.9, 'yaw': 0.3}
        elif final:
            layers.append({'id': 'big-balloon', 'kind': 'balloon', 'src': front, 'box': big_box, 'z': 0.8, 'bob': 0.006, 'period': 11, 'phase': 0.2})
    json.dump(lay, open(os.path.join(OUT, 'layout.json'), 'w'), indent=1)
    print('final' if final else 'provisional', len(layers), 'layers')


if __name__ == '__main__':
    sys.exit(main())
