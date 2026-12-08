"""
The planet homes as stage sets (homeSet.ts), from the paintings in design/cast/home-set (scripts/home-set/mk-queue.py).

  python3 scripts/home-set/export.py prepare   # picks.json → masks + crops, and the clean-plate / cut-out items queued
  python3 scripts/home-set/export.py export    # the clean plates + cut-outs → apps/web/public/planets/home-set + sets.json

scripts/home-set/picks.json: per "<planet>-<layout>" the painting chosen ("v": "a" | "b" …) and each thing's box on it,
measured by eye on a grid (fractions [l, t, r, b], generous: the thing with its painted shadow and glow).

prepare: a mask per painting (white = the three things, padded) for the clean plate — the same painting with the three
taken out (GPT edit, the ground / water / sky painted on behind them); a crop per thing for the background removal.
export: the clean plate is the painting outside the mask and the edit inside it (feathered), so everything around stays
exactly as painted; each thing is its cut-out (the removal's alpha) plus its painted shadow (where the painting is darker
than the clean plate right around it), trimmed — put back on the clean plate it looks as painted.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CAST = os.path.join(ROOT, 'design/cast/home-set')
PUB = os.path.join(ROOT, 'apps/web/public/planets/home-set')
PICKS = os.path.join(ROOT, 'scripts/home-set/picks.json')
QUEUE = os.path.join(ROOT, 'design/home-set-art-queue.json')
KINDS = ('seat', 'ride', 'mine')
PAD = 0.03  # mask padding around a thing (fraction of the picture's short side)

CLEAN_PROMPT = (
    "Edit the FIRST picture ONLY inside the white areas of the mask: there, REMOVE the objects that stand there (a chair or seat, a vehicle, a little "
    "building or booth) together with their shadows, and paint what is behind them so it continues the scene seamlessly - "
    "the same ground, floor, water, clouds, snow or sky, the same perspective, light, colours and painterly anime style. "
    "Put NOTHING new there: no objects, no furniture, no vehicles, no characters, no text. Everything outside the white "
    "areas stays exactly as it is."
)


def painting(key: str, v: str) -> str:
    return os.path.join(CAST, f'{key}-{v}.jpg')


def boxes_px(pk: dict, w: int, h: int, pad: float = 0.0):
    s = min(w, h)
    out = {}
    for k in KINDS:
        l, t, r, b = pk['obj'][k]
        out[k] = (max(0, int(l * w - pad * s)), max(0, int(t * h - pad * s)), min(w, int(r * w + pad * s)), min(h, int(b * h + pad * s)))
    return out


def prepare() -> None:
    picks = json.load(open(PICKS))
    q = json.load(open(QUEUE))
    items = {x['id']: x for x in q['items']}
    for key, pk in picks.items():
        src = painting(key, pk['v'])
        im = Image.open(src).convert('RGB')
        w, h = im.size
        mask = Image.new('L', (w, h), 0)
        m = np.array(mask)
        for k, (l, t, r, b) in boxes_px(pk, w, h, PAD).items():
            # an ellipse-ish blob (rounded box) so the edit has room around the thing but not a hard rectangle
            yy, xx = np.ogrid[:h, :w]
            cx, cy, rx, ry = (l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2
            inside = ((np.abs(xx - cx) / rx) ** 4 + (np.abs(yy - cy) / ry) ** 4) <= 1
            m[inside] = 255
        # the edit's mask: white = paint here (as design/gpt-test-art-queue.json), the same size as the painting
        Image.fromarray(m).convert('RGB').save(os.path.join(CAST, f'{key}-mask.png'))
        cid = f'{key}-clean'
        # a home painted INTO its own old picture (Saturn: the record floor stays exactly where its kororins hop): the old
        # picture is the clean plate already
        if not pk.get('clean'):
          items[cid] = dict(id=cid, ja=f'{key} 3つを抜いた背景', model='openai:gpt-image@2.5-sunburst', w=w, h=h, size=[w, h], quality='high', always=False,
                          refs=[f'design/cast/home-set/{key}-{pk["v"]}.jpg'], mask=f'design/cast/home-set/{key}-mask.png', prompt=CLEAN_PROMPT)
        for k, (l, t, r, b) in boxes_px(pk, w, h, 0.012).items():
            crop = os.path.join(CAST, f'{key}-{k}-crop.jpg')
            im.crop((l, t, r, b)).save(crop, quality=95)
            iid = f'{key}-{k}-cut'
            items[iid] = dict(id=iid, ja=f'{key} {k} の切り抜き', cutFrom=f'design/cast/home-set/{key}-{k}-crop.jpg', w=r - l, h=b - t, size=[r - l, b - t])
    q['items'] = list(items.values())
    json.dump(q, open(QUEUE, 'w'), ensure_ascii=False, indent=2)
    open(QUEUE, 'a').write('\n')
    print('prepared', len(picks))


def export() -> None:
    picks = json.load(open(PICKS))
    os.makedirs(PUB, exist_ok=True)
    sets: dict = {}
    for key, pk in picks.items():
        planet, lay = key.split('-')
        paint = np.asarray(Image.open(painting(key, pk['v'])).convert('RGB')).astype(np.float32)
        h, w, _ = paint.shape
        clean_src = os.path.join(CAST, f'{key}-clean.jpg')
        mbw = Image.open(os.path.join(CAST, f'{key}-mask.png')).convert('L')
        if pk.get('clean'):
            clean = np.asarray(Image.open(os.path.join(CAST, pk['clean'])).convert('RGB').resize((w, h), Image.LANCZOS)).astype(np.float32)
        elif os.path.exists(clean_src):
            edit = np.asarray(Image.open(clean_src).convert('RGB').resize((w, h), Image.LANCZOS)).astype(np.float32)
            soft = np.asarray(mbw.filter(ImageFilter.GaussianBlur(10))).astype(np.float32)[..., None] / 255
            clean = paint * (1 - soft) + edit * soft
        else:
            print('no clean plate yet:', key)
            clean = paint.copy()
        Image.fromarray(clean.clip(0, 255).astype(np.uint8)).save(os.path.join(PUB, f'{key}.webp'), quality=86, method=4)
        obj = {}
        for k, (l, t, r, b) in boxes_px(pk, w, h, 0.012).items():
            cut_src = os.path.join(CAST, f'{key}-{k}-cut.png')
            if not os.path.exists(cut_src):
                print('no cut-out yet:', key, k)
                continue
            a_rb = np.asarray(Image.open(cut_src).convert('RGBA').resize((r - l, b - t), Image.LANCZOS))[..., 3].astype(np.float32) / 255
            P = paint[t:b, l:r]
            C = clean[t:b, l:r]
            # the painted shadow / glow right around it: where the painting differs from the clean plate, near the thing
            lum = lambda x: x @ np.array([0.299, 0.587, 0.114], np.float32)
            dark = np.clip((lum(C) - lum(P) - 6) / 40, 0, 1)
            near = np.asarray(Image.fromarray((a_rb * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(max(3, int(min(r - l, b - t) * 0.06) | 1)))).astype(np.float32) / 255
            near = np.asarray(Image.fromarray((near * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))).astype(np.float32) / 255
            # the removal sometimes keeps a block of the scene round a thing (a tree trunk, the street behind the balloons):
            # keep only what the clean plate does not have — where the painting differs clearly from it (blurred, so
            # texture alone does not count), closed so the thing has no holes — and fade the crop's edges so nothing ends
            # in a hard line
            import cv2
            d = cv2.GaussianBlur(np.abs(P - C).sum(axis=2), (0, 0), 3)
            diff = np.clip((d - 40) / 50, 0, 1)
            ks = max(3, int(min(r - l, b - t) * 0.04) | 1)
            diff = cv2.morphologyEx(diff, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (ks, ks)))
            diff = cv2.GaussianBlur(diff, (0, 0), 1.5)
            hh, ww = a_rb.shape
            e = max(2, int(min(hh, ww) * 0.035))
            yy = np.minimum(np.arange(hh), np.arange(hh)[::-1])[:, None]
            xx = np.minimum(np.arange(ww), np.arange(ww)[::-1])[None, :]
            edge = np.clip(np.minimum(yy, xx) / e, 0, 1)
            obj_a = a_rb * diff if k in pk.get('diff', []) else a_rb  # picks.json "diff": the cut-outs that kept scenery
            alpha = np.maximum(obj_a, dark * near * 0.9) * edge
            rgba = np.dstack([P, alpha * 255]).clip(0, 255).astype(np.uint8)
            ys, xs = np.where(alpha > 0.02)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            Image.fromarray(rgba[y0:y1, x0:x1], 'RGBA').save(os.path.join(PUB, f'{key}-{k}.webp'), quality=90, method=4)
            obj[k] = [round((l + x0) / w, 4), round((t + y0) / h, 4), round((l + x1) / w, 4), round((t + y1) / h, 4)]
        if len(obj) == 3:
            sets.setdefault(planet, {})[lay] = dict(aw=9 if lay == 'p' else 16, ah=16 if lay == 'p' else 9, obj=obj, **({'sc': pk['sc']} if pk.get('sc') else {}))
    json.dump(sets, open(os.path.join(PUB, 'sets.json'), 'w'), indent=1)
    open(os.path.join(PUB, 'sets.json'), 'a').write('\n')
    print('exported', {p: list(v) for p, v in sets.items()})


if __name__ == '__main__':
    {'prepare': prepare, 'export': export}[sys.argv[1]]()
