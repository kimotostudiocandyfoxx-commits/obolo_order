#!/usr/bin/env python3
"""The template experiment's accent recolour in CODE, no model (client 2026-12-08): a master look is painted with a BLUE
key accent (on a warm sand/cream base, the round-2 palette rule), so the accent is the only strongly blue thing; its
pixels are found by hue and turned to the member's colour, keeping each pixel's shading.

  python3 scripts/look-lab/v2-recolour.py <master.jpg|png> <out.png> <hex> [mask_out.png]

Blue = hue 190–265°, saturation ≥ 0.22, value ≥ 0.12. The new colour takes the target's hue; saturation and value are
rescaled from the cloth's own range to the target's, so the shading stays and a light target stays light.
"""
import colorsys, sys
from PIL import Image

src, out, hexc = sys.argv[1], sys.argv[2], sys.argv[3].lstrip("#")
mask_out = sys.argv[4] if len(sys.argv) > 4 else None
tr, tg, tb = (int(hexc[i : i + 2], 16) / 255 for i in (0, 2, 4))
th, ts, tv = colorsys.rgb_to_hsv(tr, tg, tb)
im = Image.open(src).convert("RGBA")
px = list(im.getdata())
hsv = [colorsys.rgb_to_hsv(r / 255, g / 255, b / 255) + (a,) for r, g, b, a in px]
sel = [a > 0 and 190 / 360 <= h <= 265 / 360 and s >= 0.22 and v >= 0.12 for h, s, v, a in hsv]
# the cloth's own light and saturation range (its 95th percentile maps to the target's), so a light target
# (yellow, pink) comes out light, not olive or mauve
vs = sorted(v for (h, s, v, a), k in zip(hsv, sel) if k) or [1.0]
ss = sorted(s for (h, s, v, a), k in zip(hsv, sel) if k) or [1.0]
v95, s95 = vs[int(len(vs) * 0.95)], ss[int(len(ss) * 0.95)]
res, mask = [], []
for (r, g, b, a0), (h, s, v, a), k in zip(px, hsv, sel):
    if k:
        nv = min(1.0, v / v95 * tv)
        ns = min(1.0, s / s95 * ts)
        nr, ng, nb = colorsys.hsv_to_rgb(th, ns, nv)
        res.append((int(nr * 255), int(ng * 255), int(nb * 255), a0))
        mask.append(255)
    else:
        res.append((r, g, b, a0))
        mask.append(0)
im.putdata(res)
im.save(out)
if mask_out:
    m = Image.new("L", im.size)
    m.putdata(mask)
    m.save(mask_out)
print(out, f"{sum(1 for x in mask if x) / len(mask):.1%} of the picture recoloured")
