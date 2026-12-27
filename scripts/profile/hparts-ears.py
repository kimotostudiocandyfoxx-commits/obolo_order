#!/usr/bin/env python3
# SUPERSEDED by hparts-ears2.py (round 2, anchored parts): kept for history.
"""E1: cut the 8 animal ears (outer fur + inner = region 4) free from the animal art and place them on the human head anchor.
usage: hparts-ears.py <outdir>   -> <animal>.png (RGBA, trimmed), <animal>.lab.png (region ids, same trim), ears.meta.json
 ear = foreground (flat-background flood fill) inside the hand-set ear boxes, outside the animal head ellipse (soft 14 px root band that fades into the head so the ear grows out of the hair)
 placement: uniform scale K, animal head-top centre -> human crown anchor (+ a small sink).
"""
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as ndi
import os
R = os.environ.get('HP_ROOT', '.') + '/'
S = {'dog':'design/concepts/animal-robe/final-set12/g12-dog3.webp','cat':'design/concepts/animal-robe/final-set12/g12-cat.webp','rabbit':'design/concepts/animal-robe/final-set9/f9-rabbit.webp','sheep':'design/concepts/animal-robe/final-set12/g12-sheep.webp','wolf':'design/concepts/animal-robe/final-set9/f9-wolf-R.webp','deer':'design/concepts/animal-robe/final-set12/g12-deer.webp','hamster':'design/concepts/animal-robe/final-set12/g15-hamster-H1.webp','koala':'design/concepts/animal-robe/final-set12/g12-koala.webp'}
HEAD = {'dog':[525,375,235,160],'cat':[512,360,235,165],'rabbit':[510,375,235,160],'sheep':[515,375,235,160],'wolf':[505,380,230,160],'deer':[510,375,235,160],'hamster':[510,375,245,160],'koala':[510,375,240,165]}
# ear boxes (x0,y0,x1,y1) in animal-image pixels, left and right
BOX = {'dog':[(150,60,470,440),(560,60,880,420)],'cat':[(200,60,470,340),(560,60,820,340)],'rabbit':[(200,40,400,400),(580,100,880,420)],
 'sheep':[(120,40,460,450),(560,40,900,450)],'wolf':[(220,30,470,330),(560,30,800,320)],'deer':[(140,60,430,350),(590,60,900,350)],
 'hamster':[(150,0,440,380),(560,0,880,380)],'koala':[(40,80,360,580),(560,80,980,580)]}
SMALL = {'dog':0.80,'sheep':0.80,'koala':0.78}   # side-ear animals: use a smaller 'head' so the ear that overlaps the head is kept
HUMAN_TOP = (512, 167)   # crown anchor on the human base canvas

# hand-traced ear polygons (animal-image pixels) for the animals whose ears overlap the head (floppy / side ears): the head-ellipse cut does not work there
sh = lambda pts, dx, dy: [(x + dx, y + dy) for x, y in pts]
POLY = {
 'dog': [[(415,160),(380,130),(345,118),(300,130),(255,170),(222,205),(218,250),(240,295),(265,315),(300,300),(330,255),(370,205),(405,175)],
         [(595,160),(630,125),(665,118),(715,140),(770,180),(795,215),(800,250),(780,290),(745,310),(710,295),(680,250),(640,200),(605,175)]],
 'sheep': [[(300,165),(305,125),(340,85),(400,82),(432,118),(420,160),(385,190),(340,195),(310,185)],
           [(595,130),(630,82),(700,80),(725,125),(720,180),(690,200),(640,185),(600,160)],
           [(290,200),(300,160),(350,150),(430,150),(455,185),(430,220),(360,240),(300,240)],
           [(585,205),(595,160),(660,150),(725,170),(740,205),(705,240),(640,245),(590,235)],
           [(190,350),(205,315),(250,295),(325,268),(318,320),(300,365),(250,392),(200,395)],
           [(705,265),(790,308),(826,355),(815,395),(760,400),(722,368),(697,325)]],
 'koala': [sh([(400,200),(385,150),(340,100),(270,75),(205,80),(130,140),(75,240),(72,330),(110,410),(170,460),(205,462),(245,430),(240,380),(275,330),(320,270),(375,235),(395,215)],20,60),
           sh([(580,200),(600,150),(650,100),(720,75),(790,85),(850,130),(900,220),(915,300),(890,390),(830,450),(790,460),(745,430),(745,380),(715,330),(680,270),(620,235),(590,215)],20,60)],
}
K = 0.85; SINK = 28
W, H = 1024, 1536
def main():
    out = sys.argv[1]; meta = {}
    for a, f in S.items():
        im = np.asarray(Image.open(R + f).convert('RGB'), float)
        lab = np.asarray(Image.open(R + f'design/spec/moon-core/profile-default/regions/{a}.region.png').convert('RGB'))[..., 0]
        lab = np.maximum(0, np.rint((lab.astype(float) - 20) / 26)).astype(np.uint8)
        bgc = np.median(np.concatenate([im[:6, :6].reshape(-1, 3), im[:6, -6:].reshape(-1, 3)]), axis=0)
        d = np.sqrt(((im - bgc) ** 2).sum(-1))
        bg = np.zeros(d.shape, bool); q = d < 16
        lb, n = ndi.label(q); border = set(lb[0, :]) | set(lb[-1, :]) | set(lb[:, 0]) | set(lb[:, -1]); border.discard(0)
        bg = np.isin(lb, list(border))
        fg = ~bg
        yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]]
        cx, cy, rx, ry = HEAD[a]
        e = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)   # 1.0 = ellipse edge
        band = np.clip((e - 0.90) / 0.12, 0, 1)                      # fades in across the root band
        box = np.zeros(fg.shape, bool)
        for x0, y0, x1, y1 in BOX[a]: box[y0:y1, x0:x1] = True
        boxf = ndi.gaussian_filter(box.astype(float), 8)
        al = (fg & box).astype(float) * band * np.clip(boxf * 1.4, 0, 1)
        if a in POLY:
            from PIL import ImageDraw
            pm = Image.new('L', (im.shape[1], im.shape[0]), 0); dr = ImageDraw.Draw(pm)
            for pg in POLY[a]: dr.polygon(pg, fill=255)
            al = ndi.gaussian_filter(np.asarray(pm, float) / 255, 2.5) * fg
        al = ndi.gaussian_filter(al, 0.8)
        keep = ndi.binary_opening(al > 0.3, iterations=2)
        l2, n2 = ndi.label(keep); sizes = ndi.sum(keep, l2, range(1, n2 + 1)) if n2 else []
        keep = np.isin(l2, [i + 1 for i, s in enumerate(sizes) if s > 1500])
        al = al * ndi.binary_dilation(keep, iterations=3)
        # colour of edge pixels from the nearest opaque pixel (no cream fringe)
        op = al > 0.95
        ix = ndi.distance_transform_edt(~op, return_distances=False, return_indices=True)
        col = im[ix[0], ix[1]]; col[op] = im[op]
        rgba = np.dstack([col, al * 255]).clip(0, 255).astype(np.uint8)
        ys, xs = np.nonzero(al > 0.02); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        img = Image.fromarray(rgba[y0:y1, x0:x1], 'RGBA'); L = Image.fromarray(np.where(al[y0:y1, x0:x1] > 0.3, lab[y0:y1, x0:x1], 0).astype(np.uint8))
        nw, nh = max(1, round(img.width * K)), max(1, round(img.height * K))
        img = img.resize((nw, nh), Image.LANCZOS); L = L.resize((nw, nh), Image.NEAREST)
        tx = HUMAN_TOP[0] - cx * K; ty = HUMAN_TOP[1] - (cy - ry) * K + SINK
        ox, oy = int(round(x0 * K + tx)), int(round(y0 * K + ty))
        img.save(f'{out}/{a}.png'); L.save(f'{out}/{a}.lab.png')
        img.save(f'{out}/{a}.webp', quality=88, alpha_quality=92, method=6)
        import os
        meta[a] = {'offset': [ox, oy], 'size': [nw, nh], 'webpKB': round(os.path.getsize(f'{out}/{a}.webp') / 1024, 1), 'innerPx': int((np.asarray(L) == 4).sum())}
    json.dump(meta, open(f'{out}/ears.meta.json', 'w'), indent=1); print(json.dumps(meta))
main()
