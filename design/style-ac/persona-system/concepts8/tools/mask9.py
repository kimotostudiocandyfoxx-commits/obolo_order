"""Masks round 2 (client 2026-12-13): the world catalogue + the touch match. Run from the repo root.
  queue  — the edit queue for the new world masks on 2 people x 2 bodies -> design/style-ac-mask9-queue.json
  paste  — each edited crop back into its persona (feathered head ellipse) -> concepts8/final9/<base>-<mask>-raw.jpg
  match  — the touch match on the mask region only -> concepts8/final9/<base>-<mask>.jpg, plus qa9.json
  sheet  — the catalogue sheet (Japanese names + region) -> concepts8/sheets/world.jpg
The touch match (mask/eyewear region = where the edit changed the crop):
 1. tone: the mask's saturation and local contrast pulled toward the hood/hair/skin ring around it
 2. Kuwahara: over-fine detail (glossy lacquer, tiny ornaments) flattened into painted planes, edges kept
 3. strokes: the body's OWN brush high-pass from the ring, spread over the mask (same scale and direction)
 4. edges: the mask outline softened to the body's edge weight (a light blur only on the strongest edges)
 5. grain: the ring's fine noise matched
QA (per picture): outside the mask region nothing changed (mean abs diff outside < limit) and the mask region is
large enough to read (area share), else re-roll."""
import json, sys
from pathlib import Path
import cv2
import numpy as np
sys.path.insert(0, 'design/style-ac/persona-system/concepts6/tools')
from paintmatch import kuwahara  # noqa: E402

C7 = Path('design/style-ac/persona-system/concepts7')
C8 = Path('design/style-ac/persona-system/concepts8')
BASES = ['c03-f-hairless-p3', 'h1-f-p3', 'c04-m-hairless-q3', 'h1-m-q3']  # 2 people x (hood, hoodless)
COMMON = ('Edit this picture, a close crop of a finished painted character. Keep EVERYTHING else exactly as it is: the '
          'same person, face shape, skin tone, hair, hood or no hood, clothing, pose, background and the same bold '
          'painterly brush strokes. Do NOT add a hood, hat or headwear that is not already there. Paint the item ON the '
          'face as part of the same painting, in the SAME painterly brush touch as the hood and clothes: visible bold '
          'brush strokes on the mask surface, painted not glossy, no smooth plastic or 3D-render look, the same light: '
          'it wraps the 3D shape of the face, takes the scene light with a highlight on the lit side, casts a soft '
          'shadow onto the skin, and sits UNDER any hood edge and in front of / behind hair strands naturally. It must '
          'not look pasted on. A stylish, respectful festival / theatre mask, not a sacred object. No text, no logo. ')
# the first world catalogue (Japanese ones: 2). Each: description, Japanese name, region, covers
WORLD = {
    'kitsune': ('The item: a white lacquered fox (kitsune) half-mask covering the forehead, eyes and nose down to the upper '
                'lip, with BOLD, clearly visible vermilion red and gold painted markings: red flame-shaped strokes over '
                'the brows and around the eyes, red-tipped pointed ears, gold lines along the snout; narrow eye slits; '
                'the mouth and chin stay visible. The red and gold must be strong and saturated, not faint.',
                '狐の半面', '日本', 'eyes'),
    'oni': ('The item: a festival oni mask in deep red lacquer with two small horns, golden eyes, carved brows and small '
            'tusks, playful-fierce, covering the whole face.', '鬼の面', '日本', 'full'),
    'venice': ('The item: a Venetian carnival colombina half-mask in gold and ivory with painted swirls, small pearls '
               'and a short spray of dark feathers at one side, covering the eyes and upper cheeks; nose tip, mouth '
               'and chin stay visible.', 'ヴェネツィアの仮面', 'イタリア', 'eyes'),
    'greek': ('The item: an ancient Greek theatre mask inspired by the comedy mask, in pale marble-white with soft gold '
              'trim, wide almond eye holes and an open smiling mouth shape, covering the whole face, elegant and '
              'stylised.', 'ギリシャ劇の仮面', 'ギリシャ', 'full'),
    'opera': ('The item: a mask painted in the style of Peking opera face painting: bold red, black and white symmetrical '
              'patterns with curved brows and gold accents, a thin lacquered mask covering the whole face.',
              '京劇の面', '中国', 'full'),
    'hahoe': ('The item: a wooden Korean mask dance (talchum) inspired festival mask, warm natural wood tone, gently '
              'smiling crescent eyes and a kind carved smile, a separate hinged chin, covering the whole face; an '
              'original design inspired by the style, not a replica.', '韓国の仮面劇の面', '韓国', 'full'),
    'lucha': ('The item: a Mexican lucha libre wrestling mask in deep blue fabric with bold gold and white flame '
              'patterns around the eyes, eye and mouth openings with gold trim, fitting the head; mouth and chin '
              'visible through the opening.', 'ルチャ・リブレのマスク', 'メキシコ', 'mouth-open'),
    'topeng': ('The item: a Balinese topeng dance inspired mask, carved wood painted warm gold with refined features, '
               'arched brows, a serene expression and fine painted details, covering the upper face to the upper lip; '
               'an original design inspired by the dance theatre.', 'トペン（舞踊の面）', 'インドネシア', 'eyes'),
    'kente': ('The item: a contemporary carved wooden art mask decorated with bold geometric patterns inspired by West '
              'African kente textile (gold, green, red and black stripes and blocks), a modern decorative design, not a '
              'ritual object, covering the whole face with eye slits.', '模様の木彫り仮面', '西アフリカ風', 'full'),
    'fasnacht': ('The item: a Swiss Basel Fasnacht carnival larve mask, a playful oversized papier-mache face with '
                 'rosy painted cheeks, a long nose and a mischievous grin, painted in bright colours, covering the '
                 'whole face.', 'ファスナハトの仮面', 'スイス', 'full'),
}
# already painted in round 1 (concepts8/out/edit) and kept in the first catalogue
KEEP = {
    'visor': ('サイバーバイザー', 'モダン', 'full'),
    'veil': ('口元のベール', 'モダン', 'mouth'),
}
OUT = C8 / 'out9/edit'


def queue():
    items = []
    for b in BASES:
        for k, (d, *_ ) in WORLD.items():
            items.append({'id': f'edit/{b}-{k}', 'model': 'bytedance:seedream@5.0-pro', 'w': 1024, 'h': 1024,
                          'size': [1024, 1024], 'always': False, 'refs': [str(C8 / f'crops/{b}.png')], 'prompt': COMMON + d})
    q = {'note': '依頼主 2026-12-13：世界のお面（日本は2つ）＋筆のタッチをそろえる。架空の人だけ',
         'dir': '../../../design/style-ac/persona-system/concepts8/out9', 'always': '', 'maxYen': 330, 'expectYen': 8,
         'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
    Path('design/style-ac-mask9-queue.json').write_text(json.dumps(q, ensure_ascii=False, indent=1))
    print(len(items), 'items')


def head_mask(bx):
    s = bx['s']
    x, y = bx['x'], bx['y']
    fx, fy, fw, fh = bx['face']
    m = np.zeros((s, s), np.float32)
    cx, cy = fx - x + fw / 2, fy - y + fh * 0.5
    cv2.ellipse(m, (int(cx), int(cy)), (int(fw * 0.95), int(fh * 1.15)), 0, 0, 360, 1.0, -1)
    return m, fw


def paste_one(b, bx, src, dst):
    base = cv2.imread(str(C7 / f'final/{b}.jpg'))
    e = cv2.resize(cv2.imread(str(src)), (bx['s'], bx['s']), interpolation=cv2.INTER_AREA)
    x, y, s = bx['x'], bx['y'], bx['s']
    m, fw = head_mask(bx)
    m = cv2.GaussianBlur(m, (0, 0), fw * 0.18)[..., None]
    out = base.copy()
    roi = out[y:y + s, x:x + s].astype(np.float32)
    out[y:y + s, x:x + s] = (roi * (1 - m) + e.astype(np.float32) * m).astype(np.uint8)
    cv2.imwrite(str(dst), out, [cv2.IMWRITE_JPEG_QUALITY, 92])


def paste():
    d = C8 / 'final9'
    d.mkdir(parents=True, exist_ok=True)
    boxes = json.loads((C8 / 'crops/boxes.json').read_text())
    n = 0
    for b in BASES:
        for k in list(WORLD):
            p = OUT / f'{b}-{k}.jpg'
            if p.exists():
                paste_one(b, boxes[b], p, d / f'{b}-{k}-raw.jpg'); n += 1
        for k in KEEP:
            p = C8 / f'out/edit/{b}-{k}.jpg'
            if p.exists():
                paste_one(b, boxes[b], p, d / f'{b}-{k}-raw.jpg'); n += 1
    print(n, 'pasted')


def changed_region(base_box, edit_box):
    """where the edit changed the picture (the mask / eyewear), as a clean soft mask"""
    a = cv2.GaussianBlur(base_box, (0, 0), 2.0)
    b = cv2.GaussianBlur(edit_box, (0, 0), 2.0)
    diff = np.abs(cv2.cvtColor(a, cv2.COLOR_BGR2Lab) - cv2.cvtColor(b, cv2.COLOR_BGR2Lab)).sum(-1)
    m = (diff > 18).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    # keep only big components (the mask), drop speckle
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    keep = np.zeros_like(m)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] > m.size * 0.004:
            keep[lab == i] = 1
    return keep


def touch(base, raw, bx):
    """the touch match on the mask region; returns (out, qa dict)"""
    x, y, s = bx['x'], bx['y'], bx['s']
    H, W = raw.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + s), min(H, y + s)
    rb = raw[y0:y1, x0:x1].astype(np.float32) / 255
    bb = base[y0:y1, x0:x1].astype(np.float32) / 255
    reg = changed_region(bb, rb)
    hm, fw = head_mask(bx)
    hm = hm[: y1 - y0, : x1 - x0]
    reg = (reg * (hm > 0.5)).astype(np.uint8)  # the mask can only be on the head
    share = float(reg.sum()) / max(1.0, float((hm > 0.5).sum()))
    sc = max(1.0, fw / 140)
    ring = (cv2.dilate(reg, np.ones((15, 15), np.uint8), iterations=3) - cv2.dilate(reg, np.ones((5, 5), np.uint8))) > 0
    inside = reg > 0
    out = rb.copy()
    if inside.sum() > 50 and ring.sum() > 50:
        # 1 tone
        hsv = cv2.cvtColor(rb, cv2.COLOR_BGR2HSV)
        s_in, s_r = hsv[..., 1][inside].mean(), hsv[..., 1][ring].mean()
        f = 0.8 + 0.2 * s_r / max(s_in, 1e-3)
        hsv[..., 1] = np.where(inside, np.clip(hsv[..., 1] * f, 0, 1), hsv[..., 1])
        g = cv2.cvtColor(rb, cv2.COLOR_BGR2GRAY)
        c_in, c_r = g[inside].std(), g[ring].std()
        toned = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)
        if c_in > c_r * 1.15:  # an over-contrasty, glossy mask: pull its contrast toward the body's
            mu = toned[inside].mean(0)
            k = 0.85 + 0.15 * (c_r * 1.15) / c_in
            toned = np.where(inside[..., None], mu + (toned - mu) * k, toned)
        # 2 Kuwahara (planes) + 3 the body's own strokes
        r1 = int(round(2 * sc)) | 1
        flat = kuwahara(toned, r1)
        hp = g - cv2.GaussianBlur(g, (0, 0), 1.8 * sc)
        src = np.where(ring, hp, 0).astype(np.float32)
        wts = ring.astype(np.float32)
        hh, ww = src.shape
        tex = np.zeros_like(src); acc = np.zeros_like(src)
        rng = np.random.default_rng(11)
        span = int(fw * 0.8)
        for _ in range(26):
            dy, dx = rng.integers(-span, span + 1, 2)
            M = np.float32([[1, 0, dx], [0, 1, dy]])
            tex += cv2.warpAffine(src, M, (ww, hh), borderMode=cv2.BORDER_REFLECT)
            acc += cv2.warpAffine(wts, M, (ww, hh), borderMode=cv2.BORDER_REFLECT)
        tex = np.clip(np.where(acc > 0.5, tex / np.maximum(acc, 1e-3), 0), -0.1, 0.1)
        painted = np.clip(flat * 0.7 + toned * 0.3 + (tex * 0.5)[..., None], 0, 1)
        # 4 edges: soften only the hardest outline edges of the mask to the body's edge weight
        e_in = cv2.Laplacian(cv2.cvtColor(painted, cv2.COLOR_BGR2GRAY), cv2.CV_32F)
        e_r = np.abs(cv2.Laplacian(g, cv2.CV_32F))[ring]
        lim = np.percentile(e_r, 95) if e_r.size else 0.2
        hard = (np.abs(e_in) > lim * 1.3).astype(np.float32)
        hard = cv2.GaussianBlur(hard, (0, 0), 1.2)[..., None]
        painted = painted * (1 - hard * 0.5) + cv2.GaussianBlur(painted, (0, 0), 0.9) * hard * 0.5
        # 5 grain
        n_r = (g - cv2.GaussianBlur(g, (0, 0), 1.0))[ring].std()
        gp = cv2.cvtColor(painted, cv2.COLOR_BGR2GRAY)
        n_in = (gp - cv2.GaussianBlur(gp, (0, 0), 1.0))[inside].std()
        if n_r > n_in:
            painted = np.clip(painted + np.random.default_rng(5).normal(0, n_r - n_in, gp.shape).astype(np.float32)[..., None] * 0.7, 0, 1)
        soft = np.clip(cv2.GaussianBlur(reg.astype(np.float32), (0, 0), 3 * sc) * 1.2, 0, 1)[..., None]
        out = rb * (1 - soft) + painted * soft
    # QA: outside the head ellipse nothing should have changed vs the original persona
    outside = hm < 0.05
    d_out = float(np.abs(rb - bb).mean(-1)[outside].mean() * 255) if outside.any() else 0.0
    res = raw.copy()
    res[y0:y1, x0:x1] = (np.clip(out, 0, 1) * 255).round().astype(np.uint8)
    return res, {'maskShare': round(share, 3), 'outsideDiff': round(d_out, 2),
                 'pass': bool(share > 0.12 and d_out < 6.0)}


def match():
    d = C8 / 'final9'
    boxes = json.loads((C8 / 'crops/boxes.json').read_text())
    qa = {}
    for p in sorted(d.glob('*-raw.jpg')):
        name = p.name[:-8]
        b = next(x for x in BASES if name.startswith(x + '-'))
        base = cv2.imread(str(C7 / f'final/{b}.jpg'))
        raw = cv2.imread(str(p))
        out, r = touch(base, raw, boxes[b])
        cv2.imwrite(str(d / f'{name}.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 90])
        qa[name] = r
    (C8 / 'qa9.json').write_text(json.dumps(qa, indent=1))
    print(sum(v['pass'] for v in qa.values()), '/', len(qa), 'pass')


def sheet():
    from PIL import Image, ImageDraw, ImageFont
    fp = '/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
    ft, fs = ImageFont.truetype(fp, 24), ImageFont.truetype(fp, 18)
    boxes = json.loads((C8 / 'crops/boxes.json').read_text())
    cat = [(k, v[1], v[2]) for k, v in WORLD.items()] + [(k, v[0], v[1]) for k, v in KEEP.items()]
    tw = 220
    rows = BASES
    labels = {'c03-f-hairless-p3': 'Aさん フードあり', 'h1-f-p3': 'Aさん フードなし',
              'c04-m-hairless-q3': 'Dさん フードあり', 'h1-m-q3': 'Dさん フードなし'}
    sh = Image.new('RGB', (150 + tw * len(cat), 80 + (tw + 8) * len(rows)), (16, 16, 26))
    dr = ImageDraw.Draw(sh)
    for i, (k, ja, reg) in enumerate(cat):
        dr.text((150 + i * tw + 6, 10), ja, fill=(240, 220, 170), font=fs)
        dr.text((150 + i * tw + 6, 38), reg, fill=(170, 170, 200), font=fs)
    for r, b in enumerate(rows):
        bx = boxes[b]
        dr.text((8, 80 + r * (tw + 8) + tw // 2 - 12), labels[b], fill=(220, 220, 230), font=fs)
        for i, (k, _, _) in enumerate(cat):
            p = C8 / f'final9/{b}-{k}.jpg'
            if not p.exists():
                continue
            im = Image.open(p)
            x, y, s = bx['x'], bx['y'], bx['s']
            im = im.crop((x, y, x + s, y + s)).resize((tw, tw), Image.LANCZOS)
            sh.paste(im, (150 + i * tw, 80 + r * (tw + 8)))
    (C8 / 'sheets').mkdir(exist_ok=True)
    sh.save(C8 / 'sheets/world.jpg', quality=86)
    print('sheet', sh.size)


def touchsheet(out):
    """before/after of the touch match on a few pictures (crop of the head)"""
    from PIL import Image, ImageDraw, ImageFont
    fp = '/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
    fs = ImageFont.truetype(fp, 20)
    boxes = json.loads((C8 / 'crops/boxes.json').read_text())
    picks = sys.argv[3].split(',')
    tw = 320
    sh = Image.new('RGB', (tw * 2 + 30, 50 + (tw + 10) * len(picks)), (16, 16, 26))
    dr = ImageDraw.Draw(sh)
    dr.text((10, 12), '描きこんだまま', fill=(240, 220, 170), font=fs)
    dr.text((20 + tw, 12), 'タッチをそろえた後', fill=(240, 220, 170), font=fs)
    for r, name in enumerate(picks):
        b = next(x for x in BASES if name.startswith(x + '-'))
        bx = boxes[b]
        for i, suf in enumerate(['-raw', '']):
            p = C8 / f'final9/{name}{suf}.jpg'
            if not p.exists():
                continue
            im = Image.open(p)
            x, y, s = bx['x'], bx['y'], bx['s']
            # zoom on the face: the middle 60% of the head crop
            c = int(s * 0.2)
            im = im.crop((x + c, y + c, x + s - c, y + s - c)).resize((tw, tw), Image.LANCZOS)
            sh.paste(im, (10 + i * (tw + 10), 50 + r * (tw + 10)))
    sh.save(out, quality=88)
    print('touchsheet', out)


if __name__ == '__main__':
    a = sys.argv[1]
    if a == 'touchsheet':
        touchsheet(sys.argv[2])
    else:
        globals()[a]()
