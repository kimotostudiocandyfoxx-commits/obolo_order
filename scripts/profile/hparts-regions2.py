#!/usr/bin/env python3
"""E1 round 2: complete region map of the frozen human base.  usage: hparts-regions2.py <base.webp> <out region png> [dbg jpg]
ids (stored as id*16 in an 8-bit grey png): 1 robe, 3 boot cuff, 7 blush, 8 omega mouth ink, 9 skin (face, neck, hands), 10 skin-line
(the dark brown outline / shadow pixels that touch skin: recoloured as a darker version of the skin so no brown rim or pale ring remains),
12 hood shading, 11 lining (cream / yellow hood + sleeve trim that is NOT robe cloth: recoloured with the robe's trim tint), 0 = fixed (glasses, tunic, trousers, tassels).
"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
W, H = 1024, 1536
im = Image.open(sys.argv[1]).convert('RGBA'); a = np.asarray(im, float)
rgb = a[..., :3] / 255; al = a[..., 3] > 127
def lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
R, G, B = [lin(rgb[..., i]) for i in range(3)]
l_ = np.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B); m_ = np.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B); s_ = np.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_; A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_; Bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
C = np.hypot(A, Bb); hh = (np.degrees(np.arctan2(Bb, A)) + 360) % 360
yy, xx = np.mgrid[0:H, 0:W]
inHead = ((xx - 512) / 226) ** 2 + ((yy - 362) / 216) ** 2 <= 1          # head ellipse, a little wider than the v1 one so the whole outline ring is inside
def box(b): return (xx >= b[0]) & (xx < b[2]) & (yy >= b[1]) & (yy < b[3])
HANDS = box((190, 860, 330, 1030)) | box((680, 860, 830, 1030))
NECK = box((430, 540, 596, 634)) & ~(((xx - 509) / 46) ** 2 + ((yy - 677) / 46) ** 2 <= 1)
zone = inHead | NECK | HANDS
lab = np.zeros((H, W), np.uint8)
# glasses (lens + rim + bridge + arms) and mouth: protected from the skin-line rule
import json, os
gdir = os.path.dirname(os.path.abspath(sys.argv[1]))
gm = json.load(open(gdir + '/glasses.meta.json')); ga = np.asarray(Image.open(gdir + '/glasses.webp').convert('RGBA'))[..., 3] > 0
gl = np.zeros((H, W), bool); gl[gm['offset'][1]:gm['offset'][1] + ga.shape[0], gm['offset'][0]:gm['offset'][0] + ga.shape[1]] = ga
gl0 = gl.copy()
gl = ndi.binary_dilation(gl, iterations=2)      # everything the glasses sprite covers (+2 px): the sprite is drawn on top, nothing to recolour there
mouth_box = box((474, 450, 552, 488))
skin = al & zone & (hh > 18) & (hh < np.where(inHead, 90, 73)) & (C > 0.012) & (L > 0.74)
cheeks = (((xx - 388) / 80) ** 2 + ((yy - 462) / 56) ** 2 <= 1) | (((xx - 638) / 80) ** 2 + ((yy - 462) / 56) ** 2 <= 1)
blush = skin & cheeks & (C > 0.042) & (hh < 58) & (L > 0.80)
# hands: exclude the cream sleeve trim (low chroma, hue ~85, bright): it sits above y~930 next to the hand
yel = al & (hh > 72) & (hh < 118) & (C > 0.05)
skin &= ~(yel & ~(inHead & (yy < 565)))
# hands: keep only the connected hand blobs (the cream cuff trim has skin-like pixels that must not be recoloured as skin)
hs_ = skin & HANDS & ~inHead
op = ndi.binary_opening(hs_, iterations=2); cl, ncl = ndi.label(op)
seeds = [cl[985, 245], cl[975, 765]]
keep = np.isin(cl, [v for v in seeds if v > 0])
keep = ndi.binary_dilation(keep, iterations=3) & hs_
holes = ndi.binary_fill_holes(ndi.binary_closing(keep, iterations=2)) & al & HANDS & (L > 0.86)
skin = (skin & ~(HANDS & ~inHead)) | keep | holes
# neck: only what is connected to the head skin (cuts off speckles on the trim lattice near the brooch)
nk = skin & (inHead | NECK) & ~HANDS
nk_op = ndi.binary_opening(nk, iterations=1); nl, nn = ndi.label(nk_op)
head_ids = set(np.unique(nl[(yy < 480) & inHead & nk_op])) - {0}
nk_keep = ndi.binary_dilation(np.isin(nl, list(head_ids)), iterations=2) & nk
skin = (skin & ~(inHead | NECK) | skin & HANDS) | nk_keep
# near-white bleed pixels inside / at the edge of the skin (matte residue): they join the skin
white = al & (L > 0.93) & (C < 0.04) & (yy < 600) & ~skin
dsk = ndi.distance_transform_edt(~skin)
skin |= white & (dsk <= 3) & (zone)
lab[skin] = 9; lab[blush] = 7
# omega mouth ink + its anti-aliased fringe (everything in the mouth box that is not skin and not too bright)
lab[al & mouth_box & (lab == 0) & (L < 0.74)] = 8
# robe cloth / boots (as v1)
rb = al & (yy >= 520) & yel
lab[rb & (lab == 0)] = np.where(yy[rb & (lab == 0)] > 1255, 3, 1)
# skin-line: dark / mid pixels within 7 px of skin and nearer to skin than to robe cloth, brownish hue, not glasses, not mouth ink
sk = lab == 9
ds, ind = ndi.distance_transform_edt(~sk, return_indices=True)
dr = ndi.distance_transform_edt(~((lab == 1) | (lab == 3)))
cand = al & (lab == 0) & ~mouth_box & (ds <= 8) & (ds <= dr + 1) & zone
# the tunic/shirt below the neck stays fixed: skin-line only in the head ellipse, hands (outer outline) and the neck window above y 620
hand_sk = ndi.binary_dilation(skin & HANDS & ~inHead, iterations=1)
dsh = ndi.distance_transform_edt(~(skin & HANDS & ~inHead))
cand &= (inHead | (NECK & (yy < 630)) | (HANDS & ~inHead & (dsh <= 6) & ~((L > 0.80) & (hh > 62))))
lab[cand] = 10
# soft clean-up: single skin pixels inside the line ring etc.
# lining: cream / pale-yellow trim and hood lining (bright, low-ish chroma, hue 70-110) away from the head ellipse
lin_ = al & (yy >= 520) & ~inHead & (lab == 0) & (L > 0.80) & (hh > 62) & (hh < 118) & (C > 0.018)
lab[lin_] = 11
lab[al & (yy >= 520) & (yy < 700) & (lab == 0) & (L > 0.93) & (C < 0.035)] = 11     # near-white bleed pixels between chin and hood
# 13 = temple stubs of the original glasses that the cleaned glasses sprite no longer covers (flat skin tone, no outline ink)
armbox = box((330, 368, 368, 398)) | box((658, 368, 696, 398))
lab[al & armbox & ~ndi.binary_dilation(gl0, iterations=1) & (lab != 8) & ~((L < 0.3))] = 13
# 12 = hood-inside shading: darker golden pixels of the hood lining next to the neck (not outline, not skin): recoloured with the robe tint keeping their relative darkness
lab[al & (lab == 0) & box((380, 520, 650, 700)) & (L >= 0.5) & (L < 0.82) & (C > 0.06) & (hh > 55) & (hh < 120)] = 12
Image.fromarray((lab * 16).astype(np.uint8), 'L').save(sys.argv[2])
cnt = {int(k): int((lab == k).sum()) for k in np.unique(lab)}; print(cnt)
if len(sys.argv) > 3:
    COL = {0: (30, 30, 30), 8: (255, 255, 255), 1: (60, 60, 255), 3: (255, 200, 0), 7: (255, 0, 255), 9: (0, 220, 0), 10: (0, 120, 60), 11: (255, 140, 40), 12: (255, 255, 0), 13: (0, 255, 255)}
    d = np.zeros((H, W, 3), np.uint8)
    for k, c in COL.items(): d[lab == k] = c
    Image.fromarray(d).resize((1024, 1536)).save(sys.argv[3], quality=85)
