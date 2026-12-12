#!/usr/bin/env python3
"""The AC character paintings (client 2026-12-11: every story character in the new painterly touch) → the files the
story stage shows, in apps/web/public/onboarding, under the names it already uses — nothing else in the app changes.

Sources (transparent GPT Image paintings, <id>.alpha.png; scripts/kimorin/make-queue-ac.py, scripts/cast/make-queue-ac.py):
  design/style-ac/chars/kimorin/  kimorin-sun (standing), kimorin-xs-<pose>, each with -o (mouth open) and -notail
                                  (no tail feathers); kimorin-sun-q3 / -side / -back
  design/style-ac/chars/cast/     <id>-x-<pose> (+ -o), <id>-q3 / -side, single pictures, monban-close, obolon-back
  design/style-ac/charref/<dir>/  front / back of the approved AC sheets (standing pictures and backs)

Every picture of a character is placed like its standing picture: the standing picture keeps the OLD picture's canvas
height, figure height and foot line (so components/story/Stage.tsx CHAR heights and faces stay right); every pose and
angle is scaled to the same figure height, on the same foot line, centred on the same middle (as scripts/views/views.py
place() does). A pose's edits (-o, -notail) get exactly the pose's own transform, so the layers line up:
  <stem>-mouth.webp   the open-mouth pixels only (the edit aligned with ECC; the changed spot in the head)
  <stem>-body.webp    the figure without the tail (KIMORIN)   <stem>-tail.webp  the tail alone (sways behind)
Writes apps/web/lib/story/sprite-layers.json, sprite-mouths.json and the views of apps/web/lib/story/views.json.
Usage: python3 scripts/cast/build-ac.py [id …]   (ids: kimorin-sun, takoyaki-brother, …; default every one with pictures)
"""
import io
import json
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'apps/web/public/onboarding')
LAYERS = os.path.join(ROOT, 'apps/web/lib/story/sprite-layers.json')
MOUTHS = os.path.join(ROOT, 'apps/web/lib/story/sprite-mouths.json')
VIEWS = os.path.join(ROOT, 'apps/web/lib/story/views.json')
# RS_CHARS: the AC restyle pass (design/style-ac/rs/chars with kimorin/, cast/, charref/; scripts/style-ac/restyle.py)
_RS = os.environ.get('RS_CHARS')
KIM = os.path.join(ROOT, _RS + '/kimorin' if _RS else 'design/style-ac/chars/kimorin')
CAST = os.path.join(ROOT, _RS + '/cast' if _RS else 'design/style-ac/chars/cast')
SHEET = os.path.join(ROOT, _RS + '/charref' if _RS else 'design/style-ac/charref')

# id → the sheet folder its standing picture and back come from (None: the standing picture is painted, <id>.alpha.png)
CHARS = {
    'kimorin-sun': None,
    'takoyaki-brother': 'takoyaki-brother', 'takoyaki-sister': 'takoyaki-sister', 'unchi-pinpon': 'unchi',
    'hipokin': 'hipokin', 'freezy': 'freezy', 'kaiser1': 'kaiser', 'bossg': 'bossg', 'mikie': 'mikie', 'misako': 'misako',
    'monban': 'monban', 'obolon': 'obolon',
    'crocopatra': None, 'onimonk': None, 'hatg': None, 'longg': None, 'mii': None,
    'sushi-sapon': None, 'sushi-gari': None, 'sushi-ebi': None, 'sushi-uni': None, 'sushi-shari': None, 'sushi-kani': None, 'sushi-ika': None,
}
# the head's share of the figure's height (the views' head box), as scripts/views/views.py has it
HEAD = {'kimorin-sun': 0.40, 'takoyaki-brother': 0.17, 'takoyaki-sister': 0.15, 'unchi-pinpon': 1.0, 'kaiser1': 0.35,
        'freezy': 0.45, 'hipokin': 0.20, 'bossg': 0.20, 'mikie': 0.30, 'monban': 0.17, 'obolon': 1.0}


def rgba(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)


def old_png(rel):
    """the picture the app shows now, from git (the working tree may not hold it): RGBA array or None"""
    try:
        b = subprocess.run(['git', 'show', f'HEAD:apps/web/public/onboarding/{rel}'], cwd=ROOT, capture_output=True, check=True).stdout
        return np.asarray(Image.open(io.BytesIO(b)).convert('RGBA')).astype(np.float32)
    except subprocess.CalledProcessError:
        return None


def box(al, thr=40):
    ys, xs = np.where(al > thr)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def clean(a):
    """specks gone (small loose parts), faint haze cleared"""
    al = a[..., 3].copy()
    solid = (al > 40).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(solid, 8)
    if n > 2:
        big = stats[1:, cv2.CC_STAT_AREA].max()
        keep = np.zeros_like(solid)
        for i in range(1, n):
            if stats[i, cv2.CC_STAT_AREA] >= max(300, big * 0.004):
                keep[lab == i] = 1
        al = al * cv2.dilate(keep, np.ones((7, 7), np.uint8))
    al[al < 8] = 0
    a = a.copy()
    a[..., 3] = al
    return a


class Frame:
    """the standing picture's canvas: size, figure height, foot line and middle"""

    def __init__(self, w, h, fig_h, foot, cx):
        self.w, self.h, self.fig_h, self.foot, self.cx = w, h, fig_h, foot, cx

    def transform(self, src):
        """the scale and offset that put `src`'s figure on this frame (same height, foot, middle), and the side padding"""
        x0, y0, x1, y1 = box(src[..., 3])
        s = self.fig_h / (y1 - y0)
        left = self.cx - (x0 + x1) / 2 * s
        top = self.foot - y1 * s
        pad = int(max(0, -(left + x0 * s), (left + x1 * s) - self.w)) + 1
        return s, left + pad, top, pad

    def apply(self, img, t):
        s, left, top, pad = t
        m = np.float32([[s, 0, left], [0, s, top]])
        return cv2.warpAffine(img, m, (self.w + 2 * pad, self.h), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))


def frame_for(cid, front):
    """the old standing picture's frame where there is one (its canvas height, figure height, foot), else a fresh one"""
    old = old_png(f'{cid}.webp')
    x0, y0, x1, y1 = box(front[..., 3])
    if old is not None:
        ox0, oy0, ox1, oy1 = box(old[..., 3])
        fig_h = oy1 - oy0
        w = int(round((x1 - x0) * fig_h / (y1 - y0))) + 2 * max(10, min(ox0, 40))
        return Frame(w, old.shape[0], fig_h, oy1, w / 2)
    fig_h = 1000
    w = int(round((x1 - x0) * fig_h / (y1 - y0))) + 40
    return Frame(w, fig_h + 40, fig_h, fig_h + 20, w / 2)


def save(a, name):
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.webp', 'WEBP', quality=88, method=6)


def mouth_patch(base, opened):
    """the open mouth: `opened` aligned onto `base` (ECC on the figure), the biggest changed spot in the head"""
    gray = lambda x: cv2.cvtColor(np.clip(x[..., :3], 0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    mask = (base[..., 3] > 128).astype(np.uint8)
    warp = np.eye(2, 3, dtype=np.float32)
    try:
        _, warp = cv2.findTransformECC(gray(base), gray(opened), warp, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), mask, 5)
    except cv2.error:
        pass
    h, w = base.shape[:2]
    al = cv2.warpAffine(opened, warp, (w, h), flags=cv2.INTER_LINEAR + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_CONSTANT)
    diff = np.abs(al[..., :3] - base[..., :3]).max(axis=2) * (base[..., 3] > 128) * (al[..., 3] > 128)
    ys = np.where(base[..., 3] > 128)[0]
    top, fh = ys.min(), ys.max() - ys.min()
    region = np.zeros((h, w), np.float32)
    region[top:top + int(fh * 0.6)] = 1
    ch = ((diff > 40) * region).astype(np.uint8)
    ch = cv2.morphologyEx(ch, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(ch, 8)
    if n < 2:
        return None, None
    i = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    x, y, bw, bh = (int(v) for v in stats[i, :4])
    if bw * bh > w * h * 0.03 or stats[i, cv2.CC_STAT_AREA] < 30:  # too big (the edit moved more than the mouth) or nothing
        return None, None
    m = np.zeros((h, w), np.float32)
    cv2.rectangle(m, (int(x - bw * 0.3), int(y - bh * 0.3)), (int(x + bw * 1.3), int(y + bh * 1.3)), 1, -1)
    m = cv2.GaussianBlur(m, (0, 0), 2.0)
    out = al.copy()
    out[..., 3] = np.minimum(al[..., 3], 255 * np.clip(m, 0, 1))
    return out, (x - bw * 0.3, y - bh * 0.3, bw * 1.6, bh * 1.6)


def align(base, other):
    """`other` (an edit of `base`, maybe nudged a few pixels) warped onto `base` (ECC, affine, on the alpha)"""
    warp = np.eye(2, 3, dtype=np.float32)
    try:
        _, warp = cv2.findTransformECC(base[..., 3] / 255, other[..., 3] / 255, warp, cv2.MOTION_AFFINE,
                                       (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
    except cv2.error:
        return other
    h, w = base.shape[:2]
    return cv2.warpAffine(other, warp, (w, h), flags=cv2.INTER_LINEAR + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_CONSTANT)


def tail_split(base, notail):
    """body = the figure without the tail (the edit, aligned), tail = what only the pose has (thin slivers dropped)"""
    notail = align(base, notail)
    t = base.copy()
    a = np.clip(base[..., 3] - notail[..., 3] * 1.2, 0, 255)
    solid = cv2.morphologyEx((a > 60).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(solid, 8)
    keep = np.zeros_like(solid)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 1500:
            keep[lab == i] = 1
    keep = cv2.dilate(keep, np.ones((5, 5), np.uint8))
    t[..., 3] = a * keep
    return notail, t


def metrics(al, head_frac):
    x0, y0, x1, y1 = box(al)
    hb = y0 + max(1, round((y1 - y0) * head_frac))
    xs = np.where((al[y0:hb] > 40).any(axis=0))[0]
    return {'box': [x0, y0, x1 - x0, y1 - y0], 'foot': y1, 'head': [int(xs.min()), y0, int(xs.max() + 1 - xs.min()), hb - y0]}


def main():
    ids = sys.argv[1:] or list(CHARS)
    layers = json.load(open(LAYERS))
    mouths = json.load(open(MOUTHS))
    views = json.load(open(VIEWS))
    made = []
    for cid in ids:
        src = KIM if cid == 'kimorin-sun' else CAST
        sheet = CHARS.get(cid)
        front_p = f'{SHEET}/{sheet}/front.alpha.png' if sheet else f'{src}/{cid}.alpha.png'
        if not os.path.exists(front_p):
            continue
        front = clean(rgba(front_p))
        fr = frame_for(cid, front)
        t = fr.transform(front)
        f_img = fr.apply(front, t)
        save(f_img, cid)
        made.append(cid)
        if cid == 'obolon':  # the launch pit's OBOLON is the same picture, shown smaller (Stage CHAR['obolon-pit'])
            save(f_img, 'obolon-pit')
        # every painting of this character: poses (<cid>-x-<pose> / kimorin-xs-<pose>), angles (-q3, -side, -back)
        pre = 'kimorin-' if cid == 'kimorin-sun' else f'{cid}-'
        stems = sorted({f[:-len('.alpha.png')] for f in (os.listdir(src) if os.path.isdir(src) else [])
                        if f.endswith('.alpha.png') and f.startswith(pre) and not f.endswith(('-o.alpha.png', '-notail.alpha.png'))})
        stems = [cid] + [s for s in stems if s != cid]
        backs = {}
        if sheet and os.path.exists(f'{SHEET}/{sheet}/back.alpha.png') and f'{cid}-back' not in stems:
            backs[f'{cid}-back'] = f'{SHEET}/{sheet}/back.alpha.png'
        for stem in stems + list(backs):
            if stem == 'monban-close':  # the cinema close-up keeps its own framing
                a = clean(rgba(f'{src}/{stem}.alpha.png'))
                x0, y0, x1, y1 = box(a[..., 3], 8)
                save(a[y0:y1, x0:x1], stem)
                made.append(stem)
                continue
            if stem == cid:
                img, tt = f_img, t
            else:
                pic = clean(rgba(backs.get(stem) or f'{src}/{stem}.alpha.png'))
                tt = fr.transform(pic)
                img = fr.apply(pic, tt)
                save(img, stem)
                made.append(stem)
            got = []
            nt = f'{src}/{stem}-notail.alpha.png'
            if os.path.exists(nt):
                body, tail = tail_split(img, fr.apply(clean(rgba(nt)), tt))
                save(body, f'{stem}-body')
                save(tail, f'{stem}-tail')
                got += ['body', 'tail']
            o = f'{src}/{stem}-o.alpha.png'
            if os.path.exists(o):
                patch, mb = mouth_patch(img, fr.apply(rgba(o), tt))
                if patch is not None:
                    # a small patch cut to its box; the stage lays it there (Stage.tsx mouthBox, fractions of the picture)
                    h, w = img.shape[:2]
                    x0, y0 = max(0, int(mb[0])), max(0, int(mb[1]))
                    x1, y1 = min(w, int(np.ceil(mb[0] + mb[2]))), min(h, int(np.ceil(mb[1] + mb[3])))
                    save(patch[y0:y1, x0:x1], f'{stem}-mouth')
                    got.append('mouth')
                    mouths[stem] = {'x': round(x0 / w, 4), 'y': round(y0 / h, 4), 'w': round((x1 - x0) / w, 4), 'h': round((y1 - y0) / h, 4)}
                else:
                    print(f'  {stem}: no clean mouth change — no mouth layer')
            if got:
                layers[stem] = sorted(got)
            elif stem in layers:
                del layers[stem]
                mouths.pop(stem, None)
        # the angle views the camera turns to
        entry = views['characters'].get(cid)
        if entry:
            hf = HEAD.get(cid, 0.3)
            # the front the views follow is the file the entry names (kaiser1's is its talk pose, kaiser1-x-talk)
            fsrc = f"{OUT}/{os.path.basename(entry['front']['src'])}"
            fa = np.asarray(Image.open(fsrc).convert('RGBA')).astype(np.float32) if os.path.exists(fsrc) else f_img
            entry['front'].update({'w': int(fa.shape[1]), 'h': int(fa.shape[0]), **metrics(fa[..., 3], hf)})
            f_img = fa
            for v in ('q3', 'side', 'back'):
                if v in entry['views'] and entry['views'][v].get('same') != 'front' and f'{cid}-{v}' in made:
                    im = np.asarray(Image.open(f'{OUT}/{cid}-{v}.webp').convert('RGBA')).astype(np.float32)
                    entry['views'][v] = {'src': f'/onboarding/{cid}-{v}.webp', 'w': im.shape[1], 'h': im.shape[0],
                                         'padX': (im.shape[1] - f_img.shape[1]) // 2, **metrics(im[..., 3], hf),
                                         'by': 'scripts/cast/build-ac.py'}
    json.dump(layers, open(LAYERS, 'w'), ensure_ascii=False, indent=1)
    json.dump(mouths, open(MOUTHS, 'w'), ensure_ascii=False, indent=1)
    with open(VIEWS, 'w') as f:
        json.dump(views, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(len(made), 'pictures:', ' '.join(made))


if __name__ == '__main__':
    main()
