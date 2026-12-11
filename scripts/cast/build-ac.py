#!/usr/bin/env python3
"""The AC cast pictures (design/style-ac/chars/cast/<stem>.alpha.png, scripts/cast/make-queue-ac.py; client 2026-12-11)
→ the files the story stage shows, in apps/web/public/onboarding (the same names as before, so nothing else changes):

  <stem>.webp        the figure, trimmed and laid on a canvas whose figure height and foot line are the same for every
                     picture of one character (the stage and lib/story/views.json expect that)
  <stem>-mouth.webp  (when <stem>-o.alpha.png exists) only the pixels of the open mouth, on the same canvas — laid over
                     while the voice is loud (components/story/Stage.tsx; a pose without a mouth box gets the whole canvas)
  <id>.webp / <id>-back.webp   the standing picture and the back, straight from the AC sheet (design/style-ac/charref)

and records apps/web/lib/story/sprite-layers.json (stem → ['mouth']).
The paintings come with their own transparency (GPT Image), so nothing is keyed; the edges get a light despill only.
Usage: python3 scripts/cast/build-ac.py [id …]   (default: every id of scripts/cast/make-queue-ac.py that has pictures)
"""
import importlib.util
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

RAW = 'design/style-ac/chars/cast'
OUT = 'apps/web/public/onboarding'
LAYERS = 'apps/web/lib/story/sprite-layers.json'
FIG_H = 1000   # the figure's height on every canvas of a character (the stage scales it; MAX_H was 1100 with margins)
PAD = 24
spec = importlib.util.spec_from_file_location('q', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-queue-ac.py'))


def cast_table():
    """the CAST table of make-queue-ac.py, read without running it (it writes the queue file)"""
    src = open(spec.origin).read()
    ns = {}
    start = src.index('CAST = {')
    end = src.index('\n}\n', start) + 3
    exec("OLD = 'apps/web/public/onboarding'\n" + src[start:end], ns)
    return ns['CAST']


def load_rgba(p):
    return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)


def trim(a, thr=10):
    ys, xs = np.where(a[..., 3] > thr)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)


def clean(a):
    """specks gone (only the biggest solid parts kept), faint haze cleared"""
    al = a[..., 3]
    solid = (al > 40).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(solid, 8)
    if n > 2:
        big = stats[1:, cv2.CC_STAT_AREA].max()
        keep = np.zeros_like(solid)
        for i in range(1, n):
            if stats[i, cv2.CC_STAT_AREA] >= max(400, big * 0.01):
                keep[lab == i] = 1
        keep = cv2.dilate(keep, np.ones((5, 5), np.uint8))
        al = al * keep
    al[al < 8] = 0
    a = a.copy()
    a[..., 3] = al
    return a


def on_canvas(a, fig_h=FIG_H):
    """the figure scaled to fig_h tall, centred, its feet PAD above the bottom"""
    a, _ = trim(clean(a))
    s = fig_h / a.shape[0]
    a = cv2.resize(a, (max(1, round(a.shape[1] * s)), fig_h), interpolation=cv2.INTER_AREA)
    w = a.shape[1] + PAD * 2
    c = np.zeros((fig_h + PAD * 2, w, 4), np.float32)
    c[PAD:PAD + fig_h, PAD:PAD + a.shape[1]] = a
    return c


def save(a, name):
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.webp', 'WEBP', quality=88, method=6)


def mouth_patch(base, opened):
    """the open-mouth pixels: the edit aligned onto the pose (ECC), the changed pixels in the upper part of the figure"""
    g = lambda x: cv2.cvtColor(x[..., :3].astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    if opened.shape != base.shape:
        opened = cv2.resize(opened, (base.shape[1], base.shape[0]), interpolation=cv2.INTER_AREA)
    warp = np.eye(2, 3, dtype=np.float32)
    mask = (base[..., 3] > 128).astype(np.uint8)
    try:
        _, warp = cv2.findTransformECC(g(base), g(opened), warp, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), mask, 5)
    except cv2.error:
        pass
    h, w = base.shape[:2]
    al = cv2.warpAffine(opened, warp, (w, h), flags=cv2.INTER_LINEAR + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_CONSTANT)
    diff = np.abs(al[..., :3] - base[..., :3]).max(axis=2) * (base[..., 3] > 128)
    ys = np.where(base[..., 3] > 128)[0]
    top, fh = ys.min(), ys.max() - ys.min()
    region = np.zeros((h, w), np.float32)
    region[top:top + int(fh * 0.55)] = 1
    ch = ((diff > 38) * region).astype(np.uint8)
    ch = cv2.morphologyEx(ch, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(ch, 8)
    if n < 2:
        return None
    i = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    x, y, bw, bh = stats[i, :4]
    if bw * bh > w * h * 0.08:  # the whole picture changed: not a mouth edit
        return None
    m = np.zeros((h, w), np.float32)
    cv2.rectangle(m, (int(x - bw * 0.25), int(y - bh * 0.25)), (int(x + bw * 1.25), int(y + bh * 1.25)), 1, -1)
    m = cv2.GaussianBlur(m * (diff > 14), (0, 0), 2.5)
    out = al.copy()
    out[..., 3] = np.minimum(al[..., 3], 255 * np.clip(m * 1.6, 0, 1))
    return out


def main():
    cast = cast_table()
    ids = sys.argv[1:] or list(cast)
    layers = json.load(open(LAYERS))
    done = []
    for cid in ids:
        sheet = cast[cid][0] if cid in cast else None
        # the standing picture and the back from the AC sheet
        if sheet:
            for part, name in (('front', cid), ('back', f'{cid}-back')):
                p = f'design/style-ac/charref/{sheet}/{part}.alpha.png'
                if os.path.exists(p):
                    save(on_canvas(load_rgba(p)), name)
                    done.append(name)
        for f in sorted(os.listdir(RAW)) if os.path.isdir(RAW) else []:
            if not f.endswith('.alpha.png') or f.endswith('-o.alpha.png'):
                continue
            stem = f[:-len('.alpha.png')]
            if not (stem == cid or stem.startswith(cid + '-')):
                continue
            if cid == 'monban' and stem == 'monban-close':
                a = clean(load_rgba(f'{RAW}/{f}'))
                save(trim(a)[0], stem)
                done.append(stem)
                continue
            base = on_canvas(load_rgba(f'{RAW}/{f}'))
            save(base, stem)
            done.append(stem)
            o = f'{RAW}/{stem}-o.alpha.png'
            if os.path.exists(o):
                patch = mouth_patch(base, on_canvas(load_rgba(o)))
                if patch is not None:
                    save(patch, f'{stem}-mouth')
                    layers[stem] = sorted(set(layers.get(stem, [])) | {'mouth'})
                else:
                    print(f'  {stem}: no clean mouth change found — no mouth layer')
                    layers.pop(stem, None) if layers.get(stem) == ['mouth'] else None
    json.dump(layers, open(LAYERS, 'w'), ensure_ascii=False, indent=1)
    print(len(done), 'pictures:', ' '.join(done))


if __name__ == '__main__':
    main()
