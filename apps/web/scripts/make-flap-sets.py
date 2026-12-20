#!/usr/bin/env python3
"""Offline, no paid calls: the open-mouth pictures for the lab's mouth-flap experiment (/lab/moon-chat-flap, ?flap=raw|head).
From design/concepts/moon/stickers/run2/key (closed <id>-<slot>-c.webp and open <id>-<slot>-o.webp, 512x768 RGBA):
  raw  = the open picture as the model made it (the whole figure may shift a little)
  head = the closed picture with ONLY the head region of the open one pasted over it (top 37 %, centre 18-82 % wide, 10 px feather),
         so the body cannot shimmer (the same rule as the sticker pipeline's head-zone composite, STICKERS-DESIGN.md section 3)
Writes public/lab/moonchat/stickers/<id>/<slot>.open.webp and <slot>.head.webp (q72). Run: python3 scripts/make-flap-sets.py"""
import os
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, '../../design/concepts/moon/stickers/run2/key')
OUT = os.path.join(ROOT, 'public/lab/moonchat/stickers')
W, H = 512, 768
def head_mask():
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).rectangle([int(W * 0.18), 0, int(W * 0.82), int(H * 0.37)], fill=255)
    return m.filter(ImageFilter.GaussianBlur(5))
mask = head_mask()
have = {}
for f in sorted(os.listdir(SRC)):
    if not f.endswith('-o.webp'): continue
    k, slot = f[:-7].split('-')[0], f[:-7].split('-')[1]
    c, o = os.path.join(SRC, f'{k}-{slot}-c.webp'), os.path.join(SRC, f)
    if not os.path.exists(c): continue
    ci, oi = Image.open(c).convert('RGBA'), Image.open(o).convert('RGBA')
    d = os.path.join(OUT, k); os.makedirs(d, exist_ok=True)
    oi.save(os.path.join(d, f'{slot}.open.webp'), quality=72, method=6)
    Image.composite(oi, ci, mask).save(os.path.join(d, f'{slot}.head.webp'), quality=72, method=6)
    have.setdefault(k, []).append(slot)
print(have)
