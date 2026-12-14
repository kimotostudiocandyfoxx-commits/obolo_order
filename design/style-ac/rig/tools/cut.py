"""The painted rig's parts (client 2026-12-14, 「コードで自由に動かす」).

A view spec (design/style-ac/rig/spec/<char>.json) lists, per view, the painted picture, its cut-out alpha and the parts
as polygons in the picture's own pixels. Each part takes the painting inside its polygon (and inside the figure's alpha).
A part with `under` also gets the area behind the parts in front of it painted in (OpenCV inpaint from its own colours,
then a touch of the canvas grain), so an arm can swing away without leaving a hole. Pictures go to
apps/web/public/rig/<char>/<view>/<part>.webp, the rig file to apps/web/public/rig/<char>/rig.json.

    python3 design/style-ac/rig/tools/cut.py design/style-ac/rig/spec/member-a.json
"""
import json
import os
import sys

import cv2
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))


def poly_mask(shape, pts, feather=0):
    m = np.zeros(shape[:2], np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 255)
    if feather:
        m = cv2.GaussianBlur(m, (0, 0), feather)
    return m


def pushpull(rgb, known):
    """fill every unknown pixel with a blur of the nearest known colours (an image pyramid, down then up)"""
    img = rgb.astype(np.float32) * known[..., None]
    w = known.astype(np.float32)
    levels = []
    while min(w.shape) > 4:
        levels.append((img, w))
        img = cv2.pyrDown(img)
        w = cv2.pyrDown(w)
    acc = img / np.maximum(w, 1e-4)[..., None]
    for im, ww in reversed(levels):
        up = cv2.resize(acc, (ww.shape[1], ww.shape[0]), interpolation=cv2.INTER_LINEAR)
        k = np.clip(ww * 4, 0, 1)[..., None]
        acc = (im / np.maximum(ww, 1e-4)[..., None]) * k + up * (1 - k)
    out = np.where(known[..., None], rgb.astype(np.float32), acc)
    return np.clip(out, 0, 255).astype(np.uint8)


def grain(rgb, mask, seed=7):
    """a little painted-canvas noise inside the filled area, so the inpaint doesn't read as a smooth smear"""
    rng = np.random.default_rng(seed)
    n = rng.normal(0, 6, rgb.shape[:2]).astype(np.float32)
    n = cv2.GaussianBlur(n, (0, 0), 1.2) + cv2.GaussianBlur(rng.normal(0, 10, rgb.shape[:2]).astype(np.float32), (0, 0), 5)
    k = (mask.astype(np.float32) / 255)[..., None]
    return np.clip(rgb.astype(np.float32) + n[..., None] * k, 0, 255).astype(np.uint8)


def main(spec_path):
    spec = json.load(open(spec_path))
    char = spec['id']
    out_dir = os.path.join(ROOT, 'apps/web/public/rig', char)
    rig = {'id': char, 'height': spec['height'], 'views': {}}
    for vid, v in spec['views'].items():
        rgb = cv2.imread(os.path.join(ROOT, v['src']), cv2.IMREAD_COLOR)
        a = cv2.imread(os.path.join(ROOT, v['alpha']), cv2.IMREAD_UNCHANGED)
        if a.ndim == 3:
            a = a[..., 3] if a.shape[2] == 4 else cv2.cvtColor(a, cv2.COLOR_BGR2GRAY)
        if a.shape != rgb.shape[:2]:
            a = cv2.resize(a, (rgb.shape[1], rgb.shape[0]))
        H, W = a.shape
        sc = v.get('scale', 1.0)
        os.makedirs(os.path.join(out_dir, vid), exist_ok=True)
        parts_out = []
        owned = {p['id']: poly_mask(rgb.shape, p['poly']) for p in v['parts']}
        for p in v['parts']:
            m = owned[p['id']]
            for q in p.get('minus', []):
                m = cv2.subtract(m, cv2.erode(owned[q], np.ones((3, 3), np.uint8)))
            pa = cv2.min(a, cv2.GaussianBlur(m, (0, 0), p.get('feather', 1.2)))
            col = rgb.copy()
            if p.get('under'):
                # the area behind the parts in front: inside this part's `under` polygon, outside its own painting
                hole = poly_mask(rgb.shape, p['under'])
                front = np.zeros_like(hole)
                for q in p.get('behind', []):
                    front = cv2.max(front, cv2.min(owned[q], a))
                hole = cv2.min(hole, cv2.dilate(front, np.ones((9, 9), np.uint8)))
                keep = cv2.min(m, cv2.subtract(a, hole))
                # push-pull: spread the part's own colours outward (never the empty backdrop), then a short inpaint
                # inside the hole for texture
                if p.get('under_src'):
                    # a painted hidden layer (the same picture repainted without the parts in front, aligned): its
                    # colours and its own silhouette fill the hole
                    u = cv2.imread(os.path.join(ROOT, p['under_src']), cv2.IMREAD_UNCHANGED)
                    soft = cv2.GaussianBlur(hole, (0, 0), 2).astype(np.float32)[..., None] / 255
                    col = (u[..., :3] * soft + col * (1 - soft)).astype(np.uint8)
                    pa = cv2.max(pa, cv2.min(cv2.GaussianBlur(hole, (0, 0), 1.5), u[..., 3]))
                else:
                    col = pushpull(col, keep >= 128)
                    todo = cv2.bitwise_and(cv2.bitwise_not((keep >= 128).astype(np.uint8) * 255), hole)
                    col = cv2.inpaint(col, todo, 5, cv2.INPAINT_TELEA)
                    col = grain(col, hole, seed=len(p['id']))
                    pa = cv2.max(pa, cv2.min(cv2.GaussianBlur(hole, (0, 0), 1.5), cv2.GaussianBlur(poly_mask(rgb.shape, p['under']), (0, 0), 1.5)))
            ys, xs = np.where(pa > 6)
            if not len(xs):
                print('empty part', vid, p['id'])
                continue
            pad = 4
            x0, x1 = max(0, xs.min() - pad), min(W, xs.max() + pad + 1)
            y0, y1 = max(0, ys.min() - pad), min(H, ys.max() + pad + 1)
            rgba = np.dstack([col[y0:y1, x0:x1], pa[y0:y1, x0:x1]])
            name = f"{vid}/{p['id']}.webp"
            small = cv2.resize(rgba, (max(1, round((x1 - x0) * sc)), max(1, round((y1 - y0) * sc))), interpolation=cv2.INTER_AREA) if sc != 1 else rgba
            cv2.imwrite(os.path.join(out_dir, name), small, [cv2.IMWRITE_WEBP_QUALITY, 92])
            part = {k: p[k] for k in ('id', 'z', 'bones', 'grid', 'sway', 'breathe', 'face') if k in p}
            part.update({'src': name, 'x': int(x0), 'y': int(y0), 'w': int(x1 - x0), 'h': int(y1 - y0)})
            parts_out.append(part)
        view = {'id': vid, 'w': W, 'h': H, 'ground': v['ground'], 'cx': v['cx'], 'bones': v['bones'], 'parts': parts_out}
        for k in ('face', 'hem'):
            if k in v:
                view[k] = v[k]
        rig['views'][vid] = view
    json.dump(rig, open(os.path.join(out_dir, 'rig.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print('rig', out_dir, sum(len(v['parts']) for v in rig['views'].values()), 'parts')


if __name__ == '__main__':
    main(sys.argv[1])
