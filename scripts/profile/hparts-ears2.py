#!/usr/bin/env python3
"""E1 round 2: ears as ANCHORED PARTS.  usage: HP_ROOT=. hparts-ears2.py <outdir>
Each animal's ears are cut free from the animal art (same hand boxes / polygons as round 1, but the root bite is smaller: the root is meant to be hidden behind the head / hair),
split into connected parts (left / right ear, sheep: ear + horn tuft), and every part gets
  root   = the point of the part nearest the animal's head centre (elliptic metric) - where the ear grows out of the head,
  uv     = that root in the animal's own normalised head coordinates ((x-cx)/rx, (y-cy)/ry): the compositor puts the root at the SAME normalised spot of the human head
           (or of the hair / cover silhouette), so the ear sits where it sits on the animal,
  mode   = z-order: behind (under the head + hair: upright ears, round ears), mid (over the head, under hair / cover: floppy ears), front (over everything: horn tufts).
No rotation at compose time: the part keeps the animal's own tilt.  Output: <animal>.<k>.webp + .lab.png (region 4 = inner ear) + ears.meta.json
"""
import os, sys, json, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
R = os.environ.get('HP_ROOT', '.') + '/'
S = {'dog':'design/concepts/animal-robe/final-set12/g12-dog3.webp','cat':'design/concepts/animal-robe/final-set12/g12-cat.webp','rabbit':'design/concepts/animal-robe/final-set9/f9-rabbit.webp','sheep':'design/concepts/animal-robe/final-set12/g12-sheep.webp','wolf':'design/concepts/animal-robe/final-set9/f9-wolf-R.webp','deer':'design/concepts/animal-robe/final-set12/g12-deer.webp','hamster':'design/concepts/animal-robe/final-set12/g15-hamster-H1.webp','koala':'design/concepts/animal-robe/final-set12/g12-koala.webp'}
HEAD = {'dog':[525,375,235,160],'cat':[512,360,235,165],'rabbit':[510,375,235,160],'sheep':[515,375,235,160],'wolf':[505,380,230,160],'deer':[510,375,235,160],'hamster':[510,375,245,160],'koala':[510,375,240,165]}
BOX = {'dog':[(150,60,470,440),(560,60,880,420)],'cat':[(200,60,470,340),(560,60,820,340)],'rabbit':[(200,40,400,400),(580,100,880,420)],
 'sheep':[(120,40,460,450),(560,40,900,450)],'wolf':[(220,30,470,330),(560,30,800,320)],'deer':[(140,60,430,350),(590,60,900,350)],
 'hamster':[(150,0,440,430),(560,0,880,430)],'koala':[(40,80,360,580),(560,80,980,580)]}
SMALL = {'dog':0.80,'sheep':0.80,'koala':0.78}
sh = lambda pts, dx, dy: [(x + dx, y + dy) for x, y in pts]
POLY = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hparts-ear-polys.json')))
MODE = {'dog': 'mid', 'sheep': 'mid', 'cat': 'behind', 'rabbit': 'behind', 'wolf': 'behind', 'deer': 'behind', 'hamster': 'behind', 'koala': 'behind'}
HUMAN = [511, 366, 202, 201]   # the human base head ellipse (canvas px): animals and the human base share the canvas / face position, so an ear keeps its canvas position
BAND = (0.90, 0.97)   # alpha ramps in across this normalised head-ellipse radius: the part keeps most of its root (hidden behind the human head when drawn 'behind')
# nudge [out, down, sink] (px on the human canvas; x positive = outwards, y positive = down, sink = further along the ray into the head) per animal / mode: the animals' wool and fur crowns are not on the bald human head
ADJ = {('dog', 'mid'): (-8, 26), ('sheep', 'behind'): (0, 14, 46)}   # round 3: sheep flaps (behind) get their offset from ears/ear-fit.json
def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); meta = {}
    for a, f in S.items():
        im = np.asarray(Image.open(R + f).convert('RGB'), float)
        lab = np.asarray(Image.open(R + f'design/spec/moon-core/profile-default/regions/{a}.region.png').convert('RGB'))[..., 0]
        lab = np.maximum(0, np.rint((lab.astype(float) - 20) / 26)).astype(np.uint8)
        bgc = np.median(np.concatenate([im[:6, :6].reshape(-1, 3), im[:6, -6:].reshape(-1, 3)]), axis=0)
        d = np.sqrt(((im - bgc) ** 2).sum(-1)); lb, n = ndi.label(d < 16)
        border = set(lb[0, :]) | set(lb[-1, :]) | set(lb[:, 0]) | set(lb[:, -1]); border.discard(0)
        fg = ~np.isin(lb, list(border))
        yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]]
        cx, cy, rx, ry = HUMAN
        e = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
        band = np.clip((e - BAND[0]) / (BAND[1] - BAND[0]), 0, 1)
        box = np.zeros(fg.shape, bool); boxf = np.zeros(fg.shape)
        for x0, y0, x1, y1 in BOX[a]:
            box[y0:y1, x0:x1] = True; ramp = np.clip((y1 - np.arange(y0, y1)) / 34.0, 0, 1)[:, None]    # the lower box edge fades out (no straight cut line)
            boxf[y0:y1, x0:x1] = np.maximum(boxf[y0:y1, x0:x1], ramp)
        al = (fg & box).astype(float) * band * boxf
        if a in POLY:
            pm = Image.new('L', (im.shape[1], im.shape[0]), 0); dr = ImageDraw.Draw(pm)
            for pg in POLY[a]: dr.polygon([tuple(p) for p in pg], fill=255)
            al = ndi.gaussian_filter(np.asarray(pm, float) / 255, 2.0) * fg
        al = ndi.gaussian_filter(al, 0.8)
        keep = ndi.binary_opening(al > 0.3, iterations=2)
        l2, n2 = ndi.label(keep); sizes = ndi.sum(keep, l2, range(1, n2 + 1)) if n2 else []
        ids = [i + 1 for i, s in enumerate(sizes) if s > 1500]; keep = np.isin(l2, ids)
        al = al * ndi.binary_dilation(keep, iterations=3)
        op = al > 0.95
        ix = ndi.distance_transform_edt(~op, return_distances=False, return_indices=True)
        col = im[ix[0], ix[1]]; col[op] = im[op]
        rgba = np.dstack([col, al * 255]).clip(0, 255).astype(np.uint8)
        comp, nc = ndi.label(ndi.binary_dilation(al > 0.3, iterations=2) & (al > 0.02))
        parts = []
        for k in range(1, nc + 1):
            m = comp == k
            if (al[m] > 0.3).sum() < 1500: continue
            ys, xs = np.nonzero(m & (al > 0.02)); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
            sub = np.where(m[..., None], rgba, 0).astype(np.uint8)[y0:y1, x0:x1]
            L = np.where((al * m)[y0:y1, x0:x1] > 0.3, lab[y0:y1, x0:x1], 0).astype(np.uint8)
            solid = m & (al > 0.5); sy, sx = np.nonzero(solid)
            dn = ((sx - cx) / rx) ** 2 + ((sy - cy) / ry) ** 2
            idx = np.argsort(dn)[:60]; rxp, ryp = sx[idx].mean(), sy[idx].mean()        # root (animal px)
            far = np.argsort(-((sx - rxp) ** 2 + (sy - ryp) ** 2))[:max(40, len(sx) // 15)]; fx, fy = sx[far].mean(), sy[far].mean()
            axis = float(np.degrees(np.arctan2(fx - rxp, -(fy - ryp))))                   # tilt from vertical, clockwise positive
            side = 'L' if sx.mean() < cx else 'R'
            mode = MODE[a]
            if a == 'sheep': mode = 'behind'                                              # round 3: horns AND flaps go behind the head (the flap's inner edge is the cut edge of the wool: the head hides it); fit table does the rest
            parts.append({'adj': list(ADJ.get((a, mode), (0, 0))) if not (a == 'sheep' and sy.mean() >= 215) else [0, 0], 'k': len(parts), 'side': side, 'mode': mode, 'uv': [round((rxp - cx) / rx, 3), round((ryp - cy) / ry, 3)], 'axis': round(axis, 1),
                          'rootPx': [round(rxp - x0, 1), round(ryp - y0, 1)], 'size': [int(x1 - x0), int(y1 - y0)], 'cut': [int(x0), int(y0)]})
            fn = f'{a}.{parts[-1]["k"]}'
            Image.fromarray(sub, 'RGBA').save(f'{out}/{fn}.webp', quality=88, alpha_quality=92, method=6); Image.fromarray(L).save(f'{out}/{fn}.lab.png')
            Image.fromarray(sub, 'RGBA').save(f'{out}/{fn}.png')
            parts[-1]['file'] = fn
        if a == 'deer':   # the separate antler nub (top, one side only) is mirrored so both sides have one
            nub = [p for p in parts if abs(p['uv'][0]) < 0.6]; parts = [p for p in parts if abs(p['uv'][0]) >= 0.6]
            for p in nub:
                src = Image.open(f'{out}/{p["file"]}.png'); lb = Image.open(f'{out}/{p["file"]}.lab.png')
                for mir in (False, True):
                    k = len(parts); fn = f'deer.{k}'; im2 = src.transpose(Image.FLIP_LEFT_RIGHT) if mir else src; l2_ = lb.transpose(Image.FLIP_LEFT_RIGHT) if mir else lb
                    im2.save(f'{out}/{fn}.webp', quality=88, alpha_quality=92, method=6); l2_.save(f'{out}/{fn}.lab.png'); im2.save(f'{out}/{fn}.png')
                    q = dict(p); q['k'] = k; q['file'] = fn
                    if mir: q['uv'] = [-p['uv'][0], p['uv'][1]]; q['rootPx'] = [p['size'][0] - p['rootPx'][0], p['rootPx'][1]]; q['side'] = 'L' if p['side'] == 'R' else 'R'; q['axis'] = -p['axis']
                    parts.append(q)
        meta[a] = {'head': HUMAN, 'scale': 1.0, 'parts': parts}
    json.dump(meta, open(f'{out}/ears.meta.json', 'w'), indent=1); print(json.dumps({a: [(p['side'], p['mode'], p['uv'], p['axis']) for p in m['parts']] for a, m in meta.items()}))
main()
