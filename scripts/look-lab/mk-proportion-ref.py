#!/usr/bin/env python3
"""The 4.5-head proportion reference of the own-look gacha v3 (client 2026-12-08: "the samples look 6–7 heads, not 4.5").

  python3 scripts/look-lab/mk-proportion-ref.py <figure on a flat key .jpg> <out.png> <chin y> <crotch y>

A plain grey SILHOUETTE (no face, clothes or colours, so the painter can copy nothing but the proportion) made from a
v2 sample standing straight: the head kept, the torso and the legs squashed so the whole figure is 4.5 heads tall
(the legs a little more than the torso — stylish SD, not chibi), on white, 3:4 like the looks.
"""
import sys
import numpy as np
from PIL import Image

src, out, chin, crotch = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
HEADS = 4.5
im = np.array(Image.open(src).convert("RGB")).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
bg = ((r - g) > 70) & ((b - g) > 70)  # the magenta key
fg = ~bg
rows = np.where(fg.sum(axis=1) > 3)[0]
top, sole = int(rows[0]), int(rows[-1])
head = chin - top
torso, legs = crotch - chin, sole - crotch
body = HEADS * head - head
# the legs shrink a little more than the torso
kt = body * 0.5 / torso
kl = body * 0.5 / legs
mask = Image.fromarray((fg * 255).astype(np.uint8))
W = mask.size[0]
# the body slimmer too (a compact SD body under a big head, not a stocky adult): 76 % of its width, round the middle
SLIM = 0.76
nw = round(W * SLIM)
parts = [
    (mask.crop((0, top, W, chin)), W),
    (mask.crop((0, chin, W, crotch)).resize((nw, max(1, round(torso * kt))), Image.LANCZOS), nw),
    (mask.crop((0, crotch, W, sole + 1)).resize((nw, max(1, round(legs * kl))), Image.LANCZOS), nw),
]
fig_h = sum(p.size[1] for p, _ in parts)
fig = Image.new("L", (W, fig_h), 0)
y = 0
for p, w in parts:
    fig.paste(p, ((W - w) // 2, y))
    y += p.size[1]
# on a 3:4 canvas, the figure 86 % of the height, centred
H = round(W * 4 / 3)
scale = H * 0.86 / fig_h
fig = fig.resize((round(W * scale), round(fig_h * scale)), Image.LANCZOS)
canvas = Image.new("RGB", (W, H), (255, 255, 255))
grey = Image.new("RGB", fig.size, (150, 150, 158))
canvas.paste(grey, ((W - fig.size[0]) // 2, round(H * 0.07)), fig)
canvas.thumbnail((768, 1024))
canvas.save(out)
print(f"head {head}px, torso ×{kt:.2f}, legs ×{kl:.2f} → {HEADS} heads")
