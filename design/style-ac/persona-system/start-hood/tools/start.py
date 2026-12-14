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


def robe(pose):
    """the hood colour's mask: KIMORIN's whole deep-red robe and hood (the persona prep's accent picks the strongest single
    hue, which on this velvet is a scatter of orange highlights): every warm-red cloth pixel of the figure, its velvet's dark
    pockets filled in, never the face, the hands, the cream trim, the blue brooch or the charcoal inner robe"""
    import prep as P7
    im = cv2.imread(str(API / f'{pose}.jpg'))
    alpha = cv2.imread(str(API / f'{pose}.alpha.png'), cv2.IMREAD_GRAYSCALE)
    base = cv2.imread(str(API / f'{pose}.base.png'), cv2.IMREAD_GRAYSCALE)
    skin = cv2.imread(str(API / f'{pose}.skin.png'), cv2.IMREAD_GRAYSCALE)
    L = P7.lab(im)
    C = np.hypot(L[..., 1], L[..., 2])
    hue = (np.degrees(np.arctan2(L[..., 2], L[..., 1])) + 360) % 360
    sil = alpha > 128
    # the face itself (its skin is a warm hue too): an ellipse a little larger than the template face; the hood around
    # it is the hood colour's most important part, so the head region is NOT left out
    meta = json.load(open(API / f'{pose}.json'))
    fx, fy, fw, fh = meta['face']
    face = np.zeros(alpha.shape, np.uint8)
    cv2.ellipse(face, (int(fx + fw / 2), int(fy + fh * 0.5)), (int(fw * 0.56), int(fh * 0.62)), 0, 0, 360, 1, -1)
    away = face == 0
    sk_lab = np.array(meta['skin'], np.float32)
    sk_h = (np.degrees(np.arctan2(sk_lab[2], sk_lab[1])) + 360) % 360
    # the hands: the prep's skin parts grown over their own skin-coloured neighbours (fingers, a lit palm)
    # (and the neck and jaw under the face: skin-coloured pixels near it; the robe's red collar is a deeper hue)
    jaw = face.copy()
    jaw[: int(fy + fh * 0.6)] = 0
    near_skin = cv2.dilate(((skin > 0) | (jaw > 0)).astype(np.uint8), np.ones((41, 41), np.uint8)).astype(bool)
    skinny = near_skin & (np.abs(((hue - sk_h + 180) % 360) - 180) < 18) & (L[..., 0] > 30)
    noskin = ~(cv2.dilate(((skin > 0) | skinny).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool))
    warm = (hue < 72) | (hue > 345)
    # 1 the robe's envelope: its deep-red body, closed and filled (it never reaches the boots, the trousers or the hands)
    core = sil & away & noskin & (C > 16) & ((hue < 50) | (hue > 345)) & (L[..., 0] > 5)
    env = cv2.morphologyEx(core.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    env = cv2.morphologyEx(env, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
    n, lb, st, _ = cv2.connectedComponentsWithStats((1 - env).astype(np.uint8))
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < 5000:
            env[lb == i] = 1
    n, lb, st, _ = cv2.connectedComponentsWithStats(env)
    big = np.zeros_like(env)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] > 5000:
            big[lb == i] = 1
    env = big.astype(bool) & sil & away & noskin
    # 2 inside it: the velvet (its red, its orange rim light, its dark red folds), never the cream trim, the blue brooch
    # and tassels or the charcoal cloth showing through
    # the cream trim: light and little colour, or light and yellowish (an orange rim light is redder and stronger)
    trim = cv2.dilate((((L[..., 0] > 42) & (C < 30)) | ((L[..., 0] > 50) & (hue > 66) & (hue < 110))).astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    blue = (hue > 200) & (hue < 320) & (C > 10)
    velvet = env & ((warm & (C > 8)) | ((C > 9) & (L[..., 0] < 32) & ((hue < 50) | (hue > 345)))) & ~trim & ~blue
    keep = cv2.morphologyEx(velvet.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lb, st, _ = cv2.connectedComponentsWithStats((1 - keep).astype(np.uint8))
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < 300:
            keep[lb == i] = 1
    keep = keep.astype(bool) & env & ~trim & ~blue
    # the silhouette's soft edge: the warm rim just outside the envelope
    band = cv2.dilate(env.astype(np.uint8), np.ones((15, 15), np.uint8)).astype(bool)
    keep = keep | (band & (alpha > 16) & away & noskin & ~blue & ~trim & warm & (C > 8))
    acc = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 1.1)
    # 90 %: a breath of the painted red stays under the new colour, so a vivid swatch on this much cloth stays painterly
    acc = (np.clip(acc, 0, 1) * 0.9 * 255).astype(np.uint8)
    acc[alpha < 16] = 0
    cv2.imwrite(str(API / f'{pose}.accent.png'), acc)
    if pose == 'stand':
        a4 = np.zeros((768, 512, 4), np.uint8)
        a4[..., :3] = 255
        a4[..., 3] = cv2.resize(acc, (512, 768), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(WEB / f'accent/{B}.png'), a4)
    print('robe', pose, int((acc > 128).sum()), 'px')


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
    for p in POSES:
        robe(p)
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


def queue(poses=POSES):
    """(re)writes the queue for these poses, keeping the other poses' items and boxes already queued"""
    from mask9 import COMMON
    (S / 'crops').mkdir(parents=True, exist_ok=True)
    # one queue file per pose set (two runs side by side never write the same file)
    qf = Path('design/style-ac-starthood-faces-queue.json' if 'stand' in poses else 'design/style-ac-starthood-flyfaces-queue.json')
    bf = S / 'crops/boxes.json'
    boxes = json.loads(bf.read_text()) if bf.exists() else {}
    items = [it for it in (json.loads(qf.read_text())['items'] if qf.exists() else []) if it['id'].split('/')[1].split('-')[0] not in poses]
    for pose in poses:
        bx = box(pose)
        boxes[pose] = bx
        im = base_of(pose)
        crop = im[bx['y']:bx['y'] + bx['s'], bx['x']:bx['x'] + bx['s']]
        cv2.imwrite(str(S / f'crops/{pose}.png'), cv2.resize(crop, (1024, 1024), interpolation=cv2.INTER_CUBIC))
        for f in faces():
            items.append({'id': f'edit/{pose}-{f["id"]}', 'model': 'bytedance:seedream@5.0-pro', 'w': 1024, 'h': 1024,
                          'size': [1024, 1024], 'always': False, 'refs': [str(S / f'crops/{pose}.png')],
                          'prompt': COMMON + 'The item: ' + f['item']})
    bf.write_text(json.dumps(boxes, indent=1))
    q = {'note': '依頼主 2026-12-14：最初の姿（キモリンのフード）のお面・グラサン — 体に一度だけ描いて、みんなに重ねる',
         'dir': '../../../design/style-ac/persona-system/start-hood/out', 'always': '', 'maxYen': 330, 'expectYen': 9,
         'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
    qf.write_text(json.dumps(q, ensure_ascii=False, indent=1))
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
                # the browser's shade: black at (1 − ratio) opacity over the figure (the same as × ratio), transparent
                # elsewhere, so it needs no blend mode and never touches the backdrop
                dark = np.round((1 - np.clip(ratio, 0, 1)) * 255).astype(np.uint8)
                cv2.imwrite(str(WEB / f'face/kh/{f["id"]}.shade.webp'), np.dstack([np.zeros_like(dark)] * 3 + [dark]), [cv2.IMWRITE_WEBP_QUALITY, 90])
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
    elif step == 'queue':
        queue(tuple(sys.argv[2:]) or POSES)
    else:
        globals()[step]()
