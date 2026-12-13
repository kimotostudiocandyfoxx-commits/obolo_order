"""Masks painted IN (client 2026-12-13: the overlay masks look pasted on). Run from the repo root.
  crop   — a square crop around each test persona's head (from concepts7/final), scaled to 1024 → concepts8/crops/
  queue  — the edit queue (one Seedream edit per base × variant) → design/style-ac-mask8-queue.json
  paste  — each edited crop back into its persona through a feathered head ellipse → concepts8/final/
  old    — the old overlay (kitsune / round shades) for comparison
  sheet  — the comparison sheet
Variants: A = fox half-mask painted in; B1 = bold wrap shades painted in; B2 = cloth face mask painted in;
C = shades + cloth mask together (full anonymity), painted in."""
import json, sys
from pathlib import Path
import cv2
import numpy as np
sys.path.insert(0, 'design/style-ac/persona-system/concepts7/tools')
from geom import best_face, yaw  # noqa: E402

C7 = Path('design/style-ac/persona-system/concepts7')
C8 = Path('design/style-ac/persona-system/concepts8')
BASES = ['c03-f-hairless-p3', 'h1-f-p3', 'c04-m-hairless-p2', 'h1-m-p2', 'c09-f-hairless-q4', 'h1-f-q4', 'c04-m-hairless-q3', 'h1-m-q3']
COMMON = ('Edit this picture, a close crop of a finished painted character. Keep EVERYTHING else exactly as it is: the '
          'same person, face shape, skin tone, hair, hood, clothing, pose, background and the same bold painterly brush '
          'strokes. Paint the item ON the face as part of the same painting, in the same brush touch and the same light: '
          'it wraps the 3D shape of the face, takes the scene light with a highlight on the lit side, casts a soft shadow '
          'onto the skin, and sits UNDER any hood edge and in front of / behind hair strands naturally. It must not look '
          'pasted on. No text, no logo. ')
V = {
    'A': 'The item: an elegant white lacquered fox (kitsune) half-mask covering the forehead, eyes and nose down to the '
         'upper lip, with thin crimson and gold painted markings and narrow eye slits; the mouth and chin stay visible. '
         'Its cord goes back around the head under the hair or hood.',
    'B1': 'The item: bold dark wrap-around sunglasses, a single curved smoky lens with a cool violet-gold reflection, '
          'wide enough to hide the eyes and brows completely, thin metal arms going back under the hair or hood.',
    'B2': 'The item: a sleek matte black techwear cloth face mask covering the nose, mouth and chin, softly folded fabric '
          'with a small faint silver rune stitched on one side; the eyes stay visible.',
    'C': 'The items: bold dark wrap-around sunglasses with a single curved smoky lens hiding the eyes and brows, AND a '
         'sleek matte black cloth face mask covering the nose, mouth and chin, so the face is hidden but the head shape, '
         'hair and skin tone stay; a mysterious secret-society look.',
}


def face_box(im):
    f = best_face(im, top=0.5)
    if f is None:
        return None
    x, y, w, h = f[:4]
    cx, cy = x + w / 2, y + h * 0.45
    s = max(w, h) * 2.6
    return int(cx - s / 2), int(cy - s / 2), int(s), f


def crop():
    (C8 / 'crops').mkdir(parents=True, exist_ok=True)
    boxes = {}
    for b in BASES:
        im = cv2.imread(str(C7 / f'final/{b}.jpg'))
        r = face_box(im)
        if r is None:
            print('no face', b); continue
        x, y, s, f = r
        H, W = im.shape[:2]
        x, y = max(0, min(x, W - s)), max(0, min(y, H - s))
        c = im[y:y + s, x:x + s]
        cv2.imwrite(str(C8 / f'crops/{b}.png'), cv2.resize(c, (1024, 1024), interpolation=cv2.INTER_LANCZOS4))
        boxes[b] = dict(x=x, y=y, s=s, yaw=float(yaw(f)), face=[float(v) for v in f[:4]])
    (C8 / 'crops/boxes.json').write_text(json.dumps(boxes, indent=1))
    print(len(boxes), 'crops')


# the wider catalogue (coordinator 2026-12-13: many members will perform masked): each mask on one hood and one hoodless body
CAT = {
    'kfull': 'The item: a full white lacquered fox (kitsune) mask covering the whole face, with crimson and gold painted markings, pointed ears and narrow eye slits.',
    'masq': 'The item: an ornate masquerade eye mask in black lace and gold filigree with a few small jewels, covering the eyes and upper cheeks; nose, mouth and chin stay visible.',
    'plague': 'The item: a mystic plague-doctor-inspired mask in dark aged leather with brass rims, a short elegant curved beak and round smoky glass eye lenses with faint rune engravings, covering the whole face.',
    'visor': 'The item: a sleek cyber visor-mask, a single curved dark glass band across the eyes with a thin glowing cyan line, joined to a smooth matte black lower-face plate; the whole face is hidden, high-tech and clean.',
    'oni': 'The item: a traditional red oni mask with small horns, golden eyes, carved brows and tusks, lacquered, covering the whole face.',
    'hannya': 'The item: a hannya-inspired noh mask in ivory lacquer with sharp horns, gold eyes and a fierce carved mouth, covering the whole face.',
    'porcelain': 'The item: a cracked white porcelain half mask with fine gold kintsugi lines, covering the upper half of the face to the nose; the mouth and chin stay visible.',
    'veil': 'The item: a sheer dark violet mouth veil of fine silk hanging from just below the eyes, covering the nose, mouth and chin, with tiny gold beads on its lower edge; the eyes stay visible.',
}
CAT_BASES = ['c03-f-hairless-p3', 'h1-m-q3']


def queue():
    items = []
    for b in CAT_BASES:
        for k, d in CAT.items():
            items.append({'id': f'edit/{b}-{k}', 'model': 'bytedance:seedream@5.0-pro', 'w': 1024, 'h': 1024,
                          'size': [1024, 1024], 'always': False, 'refs': [str(C8 / f'crops/{b}.png')], 'prompt': COMMON + d})
    for b in BASES:
        for k, d in V.items():
            items.append({'id': f'edit/{b}-{k}', 'model': 'bytedance:seedream@5.0-pro', 'w': 1024, 'h': 1024,
                          'size': [1024, 1024], 'always': False, 'refs': [str(C8 / f'crops/{b}.png')], 'prompt': COMMON + d})
    q = {'note': '依頼主 2026-12-13：お面が貼った感じに見える→顔に描きこむ（A狐面／B1グラサン／B2布マスク／Cグラサン＋マスク）。架空の人だけ',
         'dir': '../../../design/style-ac/persona-system/concepts8/out', 'always': '', 'maxYen': 450, 'expectYen': 10,
         'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
    Path('design/style-ac-mask8-queue.json').write_text(json.dumps(q, ensure_ascii=False, indent=1))
    print(len(items), 'items')


def paste():
    (C8 / 'final').mkdir(parents=True, exist_ok=True)
    boxes = json.loads((C8 / 'crops/boxes.json').read_text())
    for b, bx in boxes.items():
        base = cv2.imread(str(C7 / f'final/{b}.jpg'))
        for k in list(V) + list(CAT):
            p = C8 / f'out/edit/{b}-{k}.jpg'
            if not p.exists():
                continue
            e = cv2.resize(cv2.imread(str(p)), (bx['s'], bx['s']), interpolation=cv2.INTER_AREA)
            x, y, s = bx['x'], bx['y'], bx['s']
            fx, fy, fw, fh = bx['face']
            m = np.zeros((s, s), np.float32)
            cx, cy = fx - x + fw / 2, fy - y + fh * 0.5
            cv2.ellipse(m, (int(cx), int(cy)), (int(fw * 0.95), int(fh * 1.15)), 0, 0, 360, 1.0, -1)
            m = cv2.GaussianBlur(m, (0, 0), fw * 0.18)[..., None]
            out = base.copy()
            roi = out[y:y + s, x:x + s].astype(np.float32)
            out[y:y + s, x:x + s] = (roi * (1 - m) + e.astype(np.float32) * m).astype(np.uint8)
            cv2.imwrite(str(C8 / f'final/{b}-{k}.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 90])
    print('pasted')


def old():
    sys.path.insert(0, str(C7 / 'tools'))
    import access
    (C8 / 'final').mkdir(parents=True, exist_ok=True)
    for b in BASES:
        access.wear(str(C7 / f'final/{b}.jpg'), 'kitsune', str(C8 / f'final/{b}-old.jpg'))


def sheet(names, out):
    from PIL import Image, ImageDraw, ImageFont
    fp = '/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
    ft = ImageFont.truetype(fp, 26)
    cols = [('old', '今（重ねる狐面）'), ('A', 'A 狐面を描きこむ'), ('B1', 'B1 グラサン'), ('B2', 'B2 布マスク'), ('C', 'C グラサン＋マスク')]
    boxes = json.loads((C8 / 'crops/boxes.json').read_text())
    tw, th = 300, 300
    rows = [b for b in names if b in boxes]
    sh = Image.new('RGB', (tw * len(cols) + 20, (th + 10) * len(rows) + 60), (16, 16, 26))
    d = ImageDraw.Draw(sh)
    for i, (k, lab) in enumerate(cols):
        d.text((10 + i * tw, 14), lab, fill=(240, 220, 170), font=ft)
    for r, b in enumerate(rows):
        bx = boxes[b]
        for i, (k, _) in enumerate(cols):
            p = C8 / f'final/{b}-{k}.jpg'
            if not p.exists():
                continue
            im = Image.open(p)
            x, y, s = bx['x'], bx['y'], bx['s']
            im = im.crop((x, y, x + s, y + s)).resize((tw, th), Image.LANCZOS)
            sh.paste(im, (10 + i * tw, 50 + r * (th + 10)))
    sh.save(out, quality=88)
    print('sheet', out)


if __name__ == '__main__':
    a = sys.argv[1]
    if a == 'sheet':
        sheet(sys.argv[3].split(',') if len(sys.argv) > 3 else BASES, sys.argv[2])
    else:
        globals()[a]()
