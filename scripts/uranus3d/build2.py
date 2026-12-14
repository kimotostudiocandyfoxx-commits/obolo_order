"""Uranus 3D lab v2 (client 2026-12-14, "ぜんぶ3D＋カメラは控えめ"): write apps/web/public/lab/uranus3d/layout2.json and the
v2 pictures/models for /lab/uranus3d (components/lab/uranus3d/scene2.ts).

v1's depth layers stay (sky, clouds, far islands, the mid plate, the near things); on top of them, real 3D models:
  shop          the round shop (the mid plate without it: plate-midnoshop)          its painted front projected on it
  lamp          the lamp pillar at the left (cut out of the near plate in the shader)
  big balloon   v1's model
  8 balloons    one small-balloon model, each with its own painted balloon as the front
  islands A, B  two painted floating islands (new, painted in the home's touch) floating in the far air
and three members standing on the floor (the rig figures, painted live into an atlas by the lab).

Models are packed small: the texture to a 1024 px JPEG (design/style-ac/paint3d/tools/glbtex.py), and, if the mesh is
heavy, simplified with gltf-transform (npx) to about TRIS triangles.
"""
import json
import os
import shutil
import subprocess
import sys

import cv2
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PUB = os.path.join(ROOT, 'apps/web/public/lab/uranus3d')
LAB = os.path.join(ROOT, 'design/style-ac/uranus3d/lab')
OUT = os.path.join(LAB, 'out')
GLBTEX = os.path.join(ROOT, 'design/style-ac/paint3d/tools/glbtex.py')
IW, IH = 1024, 1536
TRIS = int(os.environ.get('TRIS', '24000'))


def rd(p, flags=cv2.IMREAD_UNCHANGED):
    im = cv2.imread(p, flags)
    if im is None:
        raise FileNotFoundError(p)
    return im


def wr(name, im, q=86):
    cv2.imwrite(os.path.join(PUB, name), im, [cv2.IMWRITE_WEBP_QUALITY, q])
    return name


def key_white(bgr):
    """a painted object on (near) white: alpha from the distance to white, the largest piece kept, soft edge"""
    d = 255 - bgr.astype(np.int16).min(axis=2)
    m = (d > 22).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    if n > 1:
        big = 1 + int(np.argmax(st[1:, 4]))
        m = (lab == big).astype(np.uint8) * 255
    cnt, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    full = np.zeros_like(m)
    cv2.drawContours(full, cnt, -1, 255, -1)
    a = cv2.GaussianBlur(full, (5, 5), 0)
    x, y, w, h = cv2.boundingRect(full)
    return np.dstack([bgr, a])[y:y + h, x:x + w]


def pack(src, name, ratio=0.3, repack=True):
    """the model, small: texture to 1024 px JPEG; simplified if it is heavy"""
    dst = os.path.join(PUB, name)
    tmp = dst + '.tmp.glb'
    tex = dst + '.tex.png'
    jpg = dst + '.tex.jpg'
    if repack:
        subprocess.run([sys.executable, GLBTEX, 'extract', src, tex], check=True)
        cv2.imwrite(jpg, rd(tex, cv2.IMREAD_COLOR), [cv2.IMWRITE_JPEG_QUALITY, 84])
        subprocess.run([sys.executable, GLBTEX, 'pack', src, jpg, tmp, '1024'], check=True)
    else:
        shutil.copy(src, tmp)
    try:
        subprocess.run(['npx', '--yes', '@gltf-transform/cli@4', 'simplify', tmp, dst, '--ratio', str(ratio), '--error', '0.02'], check=True, capture_output=True, timeout=600)
    except Exception as e:  # no simplifier: the packed model as it is
        print('simplify skipped:', str(e)[:160])
        shutil.copy(tmp, dst)
    for p in (tmp, tex, jpg):
        if os.path.exists(p):
            os.remove(p)
    return name


def main():
    lay = json.load(open(os.path.join(PUB, 'layout.json')))
    aspect = IH / IW
    layers = [l for l in lay['layers'] if l['kind'] != 'balloon']
    # the mid plate without the shop (its alpha and relief kept from v1: the shop model stands in its place)
    ns = os.path.join(OUT, 'plate-midnoshop.png')
    if os.path.exists(ns):
        mid = rd(os.path.join(PUB, 'mid.webp'))
        plate = cv2.resize(rd(ns, cv2.IMREAD_COLOR), (IW, IH), interpolation=cv2.INTER_AREA)
        # only the shop's area takes the new painting (elsewhere v1's mid as it was)
        reg = np.zeros((IH, IW), np.float32)
        reg[470:960, 470:1024] = 1
        reg = cv2.GaussianBlur(reg, (61, 61), 0)[:, :, None]
        mid[:, :, :3] = (mid[:, :, :3] * (1 - reg) + plate * reg).astype(np.uint8)
        wr('mid2.webp', mid)
        if os.environ.get('NOSHOP') == '1':
            for l in layers:
                if l['id'] == 'mid':
                    l['src'] = 'mid2.webp'

    models = []
    # the shop: its painted front = the mid plate's shop (the sky around it already transparent), the floor faded out
    if os.path.exists(os.path.join(OUT, 'shop.glb')):
        m = rd(os.path.join(PUB, 'mid.webp'))[480:1110, 480:1024].copy()
        h = m.shape[0]
        ramp = np.clip((h - np.arange(h)) / 60.0, 0, 1)[:, None]
        m[:, :, 3] = (m[:, :, 3] * ramp).astype(np.uint8)
        wr('shop-front.webp', m)
        models.append({'id': 'shop', 'src': pack(os.path.join(OUT, 'shop.glb'), 'shop.glb', 0.32), 'front': 'shop-front.webp', 'box': [480 / IW, 480 / IH, 544 / IW, 630 / IH], 'z': 1.0, 'cut': 0.2, 'project': 'mid.webp'})
    if os.path.exists(os.path.join(OUT, 'lamp.glb')):
        n = rd(os.path.join(PUB, 'near.webp'))[600:1195, 0:310].copy()
        wr('lamp-front.webp', n)
        models.append({'id': 'lamp', 'src': pack(os.path.join(OUT, 'lamp.glb'), 'lamp.glb', 0.3), 'front': 'lamp-front.webp', 'box': [0, 600 / IH, 310 / IW, 595 / IH], 'z': -0.3, 'project': 'near.webp'})
    # the big balloon (v1's model)
    if lay.get('model'):
        bm = lay['model']
        models.append({'id': 'balloon', 'src': pack(os.path.join(PUB, bm['src']), 'balloon2.glb', 0.32, repack=False), 'front': bm['front'], 'box': bm['box'], 'z': bm['z'], 'yaw': bm.get('yaw', 0.3), 'bob': 0.008, 'period': 11.4, **({'flip': True} if bm.get('flip') else {})})
    # the small balloons: one model, each with its own painted balloon as the front
    if os.path.exists(os.path.join(OUT, 'smallballoon.glb')):
        src = pack(os.path.join(OUT, 'smallballoon.glb'), 'smallballoon.glb', 0.06)
        for l in lay['layers']:
            if l['kind'] != 'balloon':
                continue
            models.append({'id': l['id'], 'src': src, 'front': l['src'], 'box': l['box'], 'z': l['z'], 'bob': l.get('bob', 0.004), 'period': l.get('period', 10), 'phase': l.get('phase', 0), 'yaw': 0.35})
    # two painted floating islands in the far air
    for iid, box, z, ph in (('islandA', [0.60, 0.33, 0.13, 0.085], 6.5, 0.3), ('islandB', [0.2, 0.25, 0.1, 0.07], 8.0, 0.7)):
        if not os.path.exists(os.path.join(OUT, f'{iid}.glb')):
            continue
        cut = key_white(rd(os.path.join(OUT, f'{iid}.png'), cv2.IMREAD_COLOR))
        cut = cv2.resize(cut, (max(1, cut.shape[1] // 2), max(1, cut.shape[0] // 2)), interpolation=cv2.INTER_AREA)
        wr(f'{iid}-front.webp', cut)
        # the box keeps the cut-out's own proportions (width from the height)
        bh = box[3]
        bw = bh * aspect * cut.shape[1] / cut.shape[0]
        models.append({'id': iid, 'src': pack(os.path.join(OUT, f'{iid}.glb'), f'{iid}.glb', 0.22), 'front': f'{iid}-front.webp', 'box': [box[0], box[1], bw, bh], 'z': z, 'bob': 0.006, 'period': 14 + 3 * ph, 'phase': ph, 'yaw': 0.22})

    # three members on the floor (feet on the painting, distance, height in painting widths, robe colour)
    members = [
        {'id': 'm1', 'at': [0.30, 0.875], 'z': -0.12, 'height': 0.2, 'seed': 3, 'robe': None},
        {'id': 'm2', 'at': [0.55, 0.805], 'z': 0.32, 'height': 0.165, 'seed': 7, 'robe': {'hue': 0.49, 'sat': 0.9, 'val': 0.85}},
        {'id': 'm3', 'at': [0.63, 0.93], 'z': -0.25, 'height': 0.215, 'seed': 11, 'robe': {'hue': 0.6, 'sat': 0.95, 'val': 0.95}},
    ]
    for m in members:
        if m['robe'] is None:
            del m['robe']
    out = {'iw': IW, 'ih': IH, 'layers': layers, 'models': models, 'members': members}
    json.dump(out, open(os.path.join(PUB, 'layout2.json'), 'w'), indent=1)
    print('layout2:', len(layers), 'layers,', len(models), 'models,', len(members), 'members')


if __name__ == '__main__':
    main()
