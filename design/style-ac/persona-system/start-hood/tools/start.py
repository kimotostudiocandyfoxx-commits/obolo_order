"""The start look (client 2026-12-14): everyone's first look on Moon Day 2 is KIMORIN's hood — one shared painted body.
Run from the repo root (FACE_MODELS=<dir with face_detection_yunet_2023mar.onnx>):
  python3 design/style-ac/persona-system/start-hood/tools/start.py <step> [args]
Steps:
  pick <stand-id> <fly-id>  the chosen paintings (start-hood/out/<id>.*) -> start-hood/out/{stand/kh.jpg,png, fly/kh.alpha.png}
  prep                      measure them with the persona v7 prep (p7app/tools/prep.py) -> apps/api/assets/persona7/kh/*,
                            apps/web/public/look/p7/{backdrop,accent,meta}/kh.*, and the making screen's waiting picture
                            apps/web/public/look/p7/start/kh-wait.webp (the body, the face left in the hood's shadow)
  queue                     the face items' edit queue (each item painted ONCE per pose on the body's own head crop,
                            Seedream pro) -> design/style-ac-starthood-faces-queue.json
  layers                    each edited crop pasted back, touch-matched (concepts8 mask9.touch), split into the item
                            (RGBA) and its shadow on the skin (a luminance ratio) -> apps/api/assets/persona7/kh/
                            <pose>.face-<id>.png + <pose>.shade-<id>.png, the web preview copies
                            apps/web/public/look/p7/face/kh/<id>.webp (+ .shade.webp, multiply), qa.json
  sheet <out.jpg>           the layers on the template body (stand), for the notes
The member's own face is painted into the body by the app (P7Pipeline.composeOne); the layers are then laid over in
code (apps/api/src/look/p7/assets.ts p7LayFace) — no painting per member."""
import json
import re
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path('.')
S = ROOT / 'design/style-ac/persona-system/start-hood'
API = ROOT / 'apps/api/assets/persona7/kh'
WEB = ROOT / 'apps/web/public/look/p7'
sys.path.insert(0, str(ROOT / 'design/style-ac/persona-system/p7app/tools'))
sys.path.insert(0, str(ROOT / 'design/style-ac/persona-system/concepts8/tools'))
sys.path.insert(0, str(ROOT / 'design/style-ac/persona-system/concepts6/tools'))
B = 'kh'
POSES = ('stand', 'fly')


def pick(stand_id, fly_id):
    o = S / 'out'
    (o / 'stand').mkdir(parents=True, exist_ok=True)
    (o / 'fly').mkdir(parents=True, exist_ok=True)
    shutil.copy(o / f'{stand_id}.jpg', o / 'stand/kh.jpg')
    shutil.copy(o / f'{stand_id}.png', o / 'stand/kh.png')
    shutil.copy(o / f'{fly_id}.alpha.png', o / 'fly/kh.alpha.png')
    print('picked', stand_id, fly_id)


def prep():
    import prep as P7
    P7.P = S
    P7.API = API.parent
    im = cv2.imread(str(S / 'out/stand/kh.jpg'))
    f = P7.best_face(im, None)
    if f is None:
        raise SystemExit('no face on the stand body')
    P7.GEO = {B: {'face': [float(v) for v in f[:4]]}}
    metas = {p: P7.one(B, p) for p in POSES}
    # the making screen: the body with its face left in the hood's shadow (the member's face is being painted there)
    m = metas['stand']
    alpha = cv2.imread(str(API / 'stand.alpha.png'), cv2.IMREAD_GRAYSCALE)
    x, y, w, h = m['face']
    cx, cy = x + w / 2, y + h * 0.5
    sh = np.zeros(im.shape[:2], np.float32)
    cv2.ellipse(sh, (int(cx), int(cy)), (int(w * 0.62), int(h * 0.68)), 0, 0, 360, 1.0, -1)
    sh = cv2.GaussianBlur(sh, (0, 0), w * 0.12)[..., None]
    shade = cv2.GaussianBlur(im, (0, 0), w * 0.08).astype(np.float32) * 0.22 + np.array([40, 22, 18], np.float32) * 0.2
    wait = (im.astype(np.float32) * (1 - sh) + shade * sh).clip(0, 255).astype(np.uint8)
    rgba = np.dstack([wait, alpha])
    (WEB / 'start').mkdir(parents=True, exist_ok=True)
    small = cv2.resize(rgba, (512, 768), interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(WEB / 'start/kh-wait.webp'), small, [cv2.IMWRITE_WEBP_QUALITY, 82])
    print('wait picture', WEB / 'start/kh-wait.webp')


def faces():
    """the start look's face items from the shared catalogue (packages/shared/src/persona7.ts P7_FACES, minus the veil)"""
    ts = (ROOT / 'packages/shared/src/persona7.ts').read_text()
    out = []
    for m in re.finditer(r"\{ id: '([a-z-]+)', kind: '(\w+)', ja: '([^']+)', from: '([^']*)', region: '(\w+)', colours: \[[^\]]*\], item: '((?:[^'\\]|\\.)*)' \}", ts):
        if m.group(1) != 'veil':
            out.append({'id': m.group(1), 'kind': m.group(2), 'ja': m.group(3), 'region': m.group(5), 'item': m.group(6).replace("\\'", "'")})
    return out


def box(pose):
    """the head crop the face items are painted on: a square around the template face (as concepts8 crops)"""
    m = json.load(open(API / f'{pose}.json'))
    x, y, w, h = m['face']
    s = int(round(w * 3.4))
    cx, cy = x + w / 2, y + h * 0.5
    x0 = int(max(0, min(m['w'] - s, cx - s / 2)))
    y0 = int(max(0, min(m['h'] - s, cy - s * 0.45)))
    return {'x': x0, 'y': y0, 's': s, 'face': [x, y, w, h], 'yaw': m['yaw']}


def base_of(pose):
    """the body as the app paints it (stand: the painting; fly: the figure on mid grey), BGR"""
    return cv2.imread(str(API / f'{pose}.jpg'))


def queue():
    from mask9 import COMMON
    (S / 'crops').mkdir(parents=True, exist_ok=True)
    boxes = {}
    items = []
    for pose in POSES:
        bx = box(pose)
        boxes[pose] = bx
        im = base_of(pose)
        crop = im[bx['y']:bx['y'] + bx['s'], bx['x']:bx['x'] + bx['s']]
        cv2.imwrite(str(S / f'crops/{pose}.png'), cv2.resize(crop, (1024, 1024), interpolation=cv2.INTER_CUBIC))
        for f in faces():
            items.append({'id': f'edit/{pose}-{f["id"]}', 'model': 'bytedance:seedream@5.0-pro', 'w': 1024, 'h': 1024,
                          'size': [1024, 1024], 'always': False, 'refs': [str(S / f'crops/{pose}.png')],
                          'prompt': COMMON + 'The item: ' + f['item']})
    (S / 'crops/boxes.json').write_text(json.dumps(boxes, indent=1))
    q = {'note': '依頼主 2026-12-14：最初の姿（キモリンのフード）のお面・グラサン — 体に一度だけ描いて、みんなに重ねる',
         'dir': '../../../design/style-ac/persona-system/start-hood/out', 'always': '', 'maxYen': 330, 'expectYen': 9,
         'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
    Path('design/style-ac-starthood-faces-queue.json').write_text(json.dumps(q, ensure_ascii=False, indent=1))
    print(len(items), 'items')


def head_mask(bx):
    from mask9 import head_mask as hm
    return hm(bx)


def layers():
    from mask9 import touch
    boxes = json.loads((S / 'crops/boxes.json').read_text())
    qa = {}
    (WEB / 'face/kh').mkdir(parents=True, exist_ok=True)
    skin_lab = None
    for pose in POSES:
        meta = json.load(open(API / f'{pose}.json'))
        skin_lab = np.array(meta['skin'], np.float32)
        base = base_of(pose)
        H, W = base.shape[:2]
        alpha = cv2.imread(str(API / f'{pose}.alpha.png'), cv2.IMREAD_GRAYSCALE)
        bx = boxes[pose]
        x, y, s = bx['x'], bx['y'], bx['s']
        hm, fw = head_mask(bx)
        for f in faces():
            p = S / f'out/edit/{pose}-{f["id"]}.jpg'
            if not p.exists():
                continue
            e = cv2.resize(cv2.imread(str(p)), (s, s), interpolation=cv2.INTER_AREA)
            m = cv2.GaussianBlur(hm, (0, 0), fw * 0.18)[..., None]
            raw = base.copy()
            roi = raw[y:y + s, x:x + s].astype(np.float32)
            raw[y:y + s, x:x + s] = (roi * (1 - m) + e.astype(np.float32) * m).astype(np.uint8)
            out, r = touch(base, raw, bx)
            # the layer: only where the touch-matched picture differs from the body
            b32 = base.astype(np.float32) / 255
            o32 = out.astype(np.float32) / 255
            lb = cv2.cvtColor(b32, cv2.COLOR_BGR2Lab)
            lo = cv2.cvtColor(o32, cv2.COLOR_BGR2Lab)
            dL = lo[..., 0] - lb[..., 0]
            dC = np.hypot(lo[..., 1] - lb[..., 1], lo[..., 2] - lb[..., 2])
            dE = np.sqrt(dL ** 2 + dC ** 2)
            region = np.zeros((H, W), np.float32)
            region[y:y + s, x:x + s] = np.clip((cv2.GaussianBlur(dE, (0, 0), 1.5)[y:y + s, x:x + s] - 3) / 6, 0, 1) * (hm > 0.02)
            region = cv2.GaussianBlur(region, (0, 0), 1.2)
            # the item vs its shadow: a darker version of the body's own skin (same hue, little chroma change) is the shadow
            skinlike = (np.hypot(lb[..., 1] - skin_lab[1], lb[..., 2] - skin_lab[2]) < 10)
            shadowy = skinlike & (dL < -2) & (dC < 7) & (dE < 28)
            item = region * (1 - cv2.GaussianBlur(shadowy.astype(np.float32), (0, 0), 1.0))
            item = np.clip(item * 1.15, 0, 1) * (alpha / 255.0)
            shade_w = np.clip(region - item, 0, 1)
            yb = cv2.cvtColor(base, cv2.COLOR_BGR2GRAY).astype(np.float32) + 1
            yo = cv2.cvtColor(out, cv2.COLOR_BGR2GRAY).astype(np.float32) + 1
            ratio = np.clip(yo / yb, 0.25, 1.15)
            ratio = 1 + (ratio - 1) * shade_w
            enc = np.clip(np.round(ratio * 128), 0, 255).astype(np.uint8)
            rgba = np.dstack([out, np.round(item * 255).astype(np.uint8)])
            rgba[..., :3][item <= 0.002] = 0
            cv2.imwrite(str(API / f'{pose}.face-{f["id"]}.png'), rgba, [cv2.IMWRITE_PNG_COMPRESSION, 9])
            cv2.imwrite(str(API / f'{pose}.shade-{f["id"]}.png'), enc, [cv2.IMWRITE_PNG_COMPRESSION, 9])
            if pose == 'stand':
                cv2.imwrite(str(WEB / f'face/kh/{f["id"]}.webp'), rgba, [cv2.IMWRITE_WEBP_QUALITY, 90])
                mul = np.clip(ratio, 0, 1)
                mul = np.dstack([np.round(mul * 255).astype(np.uint8)] * 3)
                cv2.imwrite(str(WEB / f'face/kh/{f["id"]}.shade.webp'), mul, [cv2.IMWRITE_WEBP_QUALITY, 85])
            qa[f'{pose}-{f["id"]}'] = {**r, 'itemShare': round(float((item > 0.5).sum()) / max(1.0, float((hm > 0.5).sum())), 3)}
    (S / 'qa-layers.json').write_text(json.dumps(qa, indent=1))
    print(len(qa), 'layers')


def lay(px, pose, fid):
    """the very blend the app does (assets.ts p7LayFace), for the sheets: px BGR uint8"""
    rgba = cv2.imread(str(API / f'{pose}.face-{fid}.png'), cv2.IMREAD_UNCHANGED)
    sh = cv2.imread(str(API / f'{pose}.shade-{fid}.png'), cv2.IMREAD_GRAYSCALE)
    out = px.astype(np.float32)
    if sh is not None:
        out = out * (sh.astype(np.float32) / 128)[..., None]
    a = rgba[..., 3:4].astype(np.float32) / 255
    out = out * (1 - a) + rgba[..., :3].astype(np.float32) * a
    return out.clip(0, 255).astype(np.uint8)


def sheet(dst):
    from PIL import Image, ImageDraw, ImageFont
    fp = '/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
    fs = ImageFont.truetype(fp, 18)
    boxes = json.loads((S / 'crops/boxes.json').read_text())
    fl = [f for f in faces() if (API / f'stand.face-{f["id"]}.png').exists()]
    tw = 200
    sh = Image.new('RGB', (tw * len(POSES) + 160, 10 + (tw + 30) * len(fl)), (16, 16, 26))
    dr = ImageDraw.Draw(sh)
    for r, f in enumerate(fl):
        dr.text((8, 10 + r * (tw + 30) + tw // 2), f['ja'], fill=(240, 220, 170), font=fs)
        for c, pose in enumerate(POSES):
            if not (API / f'{pose}.face-{f["id"]}.png').exists():
                continue
            px = lay(base_of(pose), pose, f['id'])
            bx = boxes[pose]
            x, y, s = bx['x'], bx['y'], bx['s']
            im = Image.fromarray(cv2.cvtColor(px[y:y + s, x:x + s], cv2.COLOR_BGR2RGB)).resize((tw, tw), Image.LANCZOS)
            sh.paste(im, (160 + c * tw, 10 + r * (tw + 30)))
    sh.save(dst, quality=85)
    print('sheet', dst, sh.size)


if __name__ == '__main__':
    step = sys.argv[1]
    if step == 'pick':
        pick(sys.argv[2], sys.argv[3])
    elif step == 'sheet':
        sheet(sys.argv[2])
    else:
        globals()[step]()
