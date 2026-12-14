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
        t_sky = cfg.get('skyFar', 0.18)
        t_mid = cfg.get('mid', 0.42)
        t_near = cfg.get('near', 0.62)
        yy, xx = np.mgrid[0:IH, 0:IW] / np.array([IH, IW])[:, None, None]
        # sky: the whole plate
        layers.append({'id': 'sky', 'kind': 'plate', 'src': wr('sky.webp', sky, 84), 'box': [0, 0, 1, 1], 'z': 40})
        # far: everything of the far plate that is not sky (by its own depth), relief from its depth
        far_m = keep_big(((dfar > t_sky)).astype(np.uint8) * 255, 0.002)
        far_m = soft(far_m, 1, 2)
        layers.append({'id': 'far', 'kind': 'plate', 'src': wr('far.webp', rgba(far, far_m)), 'box': [0, 0, 1, 1], 'z': 4, 'depth': depth_png('far-d.png', np.where(far_m > 0, dfar, t_sky)), 'relief': 1.4})
        # mid: the shop, the garden and the floor (near half of the mid plate), its relief brings the floor forward
        mid_m = keep_big(((dmid > t_mid)).astype(np.uint8) * 255, 0.004)
        mid_m = soft(mid_m, 1, 2)
        layers.append({'id': 'mid', 'kind': 'plate', 'src': wr('mid.webp', rgba(mid, mid_m)), 'box': [0, 0, 1, 1], 'z': 0.15, 'depth': depth_png('mid-d.png', np.where(mid_m > 0, dmid, t_mid)), 'relief': 0.45})
        # near: the painting's own near things at the sides and the branch at the top (not the floor in the middle)
        side = (xx < cfg.get('nearL', 0.24)) | (xx > cfg.get('nearR', 0.86)) | ((yy < cfg.get('branchY', 0.2)) & (xx < cfg.get('branchX', 0.42)))
        not_floor = yy < cfg.get('floorY', 0.86)
        near_m = keep_big(((d0 > t_near) & side & not_floor).astype(np.uint8) * 255, 0.002)
        # the branch at the top left is far by the model (it is against the sky): take it by colour (dark green/brown)
        hsv = cv2.cvtColor(paint, cv2.COLOR_BGR2HSV)
        branch = ((yy < cfg.get('branchY', 0.2)) & (xx < cfg.get('branchX', 0.42)) & (hsv[..., 2] < 150)).astype(np.uint8) * 255
        branch = cv2.morphologyEx(branch, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        near_m = np.maximum(near_m, keep_big(branch, 0.0008))
        near_m = soft(near_m, 1, 2)
        layers.append({'id': 'near', 'kind': 'plate', 'src': wr('near.webp', rgba(paint, near_m)), 'box': [0, 0, 1, 1], 'z': -0.22})
        dbg = np.concatenate([cv2.resize(rgba(sky, np.full(far_m.shape, 255, np.uint8)), (256, 384)), cv2.resize(rgba(far, far_m), (256, 384)), cv2.resize(rgba(mid, mid_m), (256, 384)), cv2.resize(rgba(paint, near_m), (256, 384))], 1)
        cv2.imwrite('/tmp/claude-0/u3d/layers.png', dbg)
    # the 8 small balloons of the home (cut out before for the 2D home): their own distance
    bits = [
        (0, [0.3438, 0.0469, 0.0684, 0.0690], 0.9), (1, [0.4570, 0.0768, 0.0410, 0.0365], 1.0), (2, [0.8965, 0.1120, 0.1035, 0.1107], 0.4),
        (3, [0.4473, 0.1810, 0.0605, 0.0560], 0.8), (4, [0.8418, 0.2005, 0.0527, 0.0534], 0.95), (5, [0.6738, 0.2435, 0.0898, 0.1029], 0.55),
        (6, [0.4551, 0.3125, 0.1113, 0.1159], 0.35), (7, [0.3828, 0.3659, 0.0625, 0.0586], 0.75),
    ]
    for k, box, dep in bits:
        b = rd(os.path.join(PUB, f'ac/stage/bits/uranus-{k}.webp'))
        layers.append({'id': f'balloon-{k}', 'kind': 'balloon', 'src': wr(f'b{k}.webp', b, 90), 'box': box, 'z': round(0.8 + dep * 6.0, 2), 'bob': round(0.003 + 0.004 * (1 - dep), 4), 'period': round(7 + dep * 6, 2), 'phase': round(k * 0.37 % 1, 3)})
    # clouds: the painting's own two (where they were painted) and the painted sheet's, spread over the sky in depth
    sky_cfg = [(0, [0.42285, 0.30599, 0.27344, 0.15755], 9.0), (1, [0.20312, 0.0, 0.32324, 0.13346], 16.0)]
    for k, box, z in sky_cfg:
        c = rd(os.path.join(PUB, f'ac/sky/uranus/c{k}.webp'))
        layers.append({'id': f'cloud-p{k}', 'kind': 'cloud', 'src': wr(f'cp{k}.webp', c, 88), 'box': box, 'z': z, 'drift': round(0.0016 + 0.0008 * k, 5), 'life': 1e9, 'phase': 0.5 if k == 0 else 0.5})
    sheet = os.path.join(LAB, 'out/clouds-sheet.png')
    if os.path.exists(sheet):
        rng = np.random.default_rng(7)
        sprites = cloud_sprites(sheet)
        places = json.load(open(os.path.join(LAB, 'clouds.json'))) if os.path.exists(os.path.join(LAB, 'clouds.json')) else None
        for n, sp in enumerate(sprites):
            name = wr(f'cs{n}.webp', sp, 86)
            for rep in range(2):
                if places and len(places) > n * 2 + rep:
                    pl = places[n * 2 + rep]
                    x, y, w, z = pl['x'], pl['y'], pl['w'], pl['z']
                else:
                    x, y = float(rng.uniform(-0.1, 0.9)), float(rng.uniform(0.0, 0.33))
                    z = float(rng.uniform(7, 22))
                    w = float(rng.uniform(0.16, 0.34)) * (1.0 if z > 12 else 1.2)
                h = w * sp.shape[0] / sp.shape[1] / (IH / IW)
                layers.append({'id': f'cloud-s{n}-{rep}', 'kind': 'cloud', 'src': name, 'box': [round(x, 4), round(y, 4), round(w, 4), round(h, 4)], 'z': round(z, 2), 'drift': round(float(rng.uniform(0.0012, 0.0035)) * (14 / z), 5), 'life': round(float(rng.uniform(70, 140)), 1), 'phase': round(float(rng.uniform(0, 1)), 3), 'opacity': 0.92})
    lay = {'iw': IW, 'ih': IH, 'layers': layers}
    glb = os.path.join(LAB, 'out/balloon.glb')
    big_box = [60 / IW, 140 / IH, 400 / IW, 560 / IH]
    crop = rd('/tmp/claude-0/u3d/src/balloon-rgba.png') if os.path.exists('/tmp/claude-0/u3d/src/balloon-rgba.png') else None
    if crop is not None:
        front = wr('balloon-front.webp', crop, 90)
        if os.path.exists(glb) and final:
            import shutil
            shutil.copy(glb, os.path.join(OUT, 'balloon.glb'))
            lay['model'] = {'src': 'balloon.glb', 'front': front, 'box': big_box, 'z': 0.8, 'yaw': 0.28}
        elif final:
            layers.append({'id': 'big-balloon', 'kind': 'balloon', 'src': front, 'box': big_box, 'z': 0.8, 'bob': 0.006, 'period': 11, 'phase': 0.2})
    json.dump(lay, open(os.path.join(OUT, 'layout.json'), 'w'), indent=1)
    print('final' if final else 'provisional', len(layers), 'layers')


if __name__ == '__main__':
    sys.exit(main())
