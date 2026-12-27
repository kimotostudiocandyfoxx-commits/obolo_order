#!/usr/bin/env python3
"""HUMAN 3D (PROFILE-HUMAN-3D.md section 5): bake the 20 painted 2D ear parts (design/concepts/moon/human-parts/ears/*.webp + .lab.png) into a 3D 'inflated sprite' set.
usage: h3d-ears.py <out dir>      writes ears.atlas.png (RGB, opaque, colours bled into the transparent area), ears.mask.png (R = inner region weight, G = coverage, B = 0; opaque RGB), ears3d.json
Each part: coarse grid mesh over the sprite (~14 cells on the long side, cells touching the shape), per-vertex puff thickness from the distance to the shape edge; the shader discards texels with coverage < 0.5, so the silhouette is the painted one.
Runtime (lib/human3d/ears.ts) drapes the part on the head ellipsoid, the same placement idea as scripts/profile/hparts-compose.mjs earPlacement (root uv on the head ellipse, rootPx, fit table)."""
import sys, json, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
D = 'design/concepts/moon/human-parts/ears'; out = sys.argv[1]; os.makedirs(out, exist_ok=True)
meta = json.load(open(f'{D}/ears.meta.json')); fit = json.load(open(f'{D}/ear-fit.json'))['puffy']
rs = json.load(open('apps/web/lib/profile/regionStats.json'))
SC = 0.6; NCELL = 10
parts = []; 
for an, v in meta.items():
    for pt in v['parts']:
        im = Image.open(f"{D}/{pt['file']}.webp").convert('RGBA'); lab = np.array(Image.open(f"{D}/{pt['file']}.lab.png"))
        if lab.ndim == 3: lab = lab[..., 0]
        parts.append((an, pt, im, lab))
# shelf pack
items = []
for an, pt, im, lab in parts:
    w, h = im.size; items.append((max(8, round(w * SC)), max(8, round(h * SC))))
AW = 1024; x = y = rowh = 0; pos = []
order = sorted(range(len(items)), key=lambda i: -items[i][1])
for i in order:
    w, h = items[i]
    if x + w + 2 > AW: x = 0; y += rowh + 2; rowh = 0
    pos.append((i, x, y)); x += w + 2; rowh = max(rowh, h)
AH = 1; 
while AH < y + rowh + 2: AH *= 2
atlas = np.zeros((AH, AW, 3), np.uint8); mask = np.zeros((AH, AW, 3), np.uint8)
res = {'atlas': [AW, AH], 'scale': SC, 'stats': {a: rs[a]['regions']['ear'] for a in rs}, 'parts': {}}
for i, px, py in pos:
    an, pt, im, lab = parts[i]; w, h = im.size; tw, th = items[i]
    a = np.array(im).astype(np.float32); rgb = a[..., :3]; al = a[..., 3] / 255.0
    # stub trim (the cut-box leftover at the bottom edge): fade the last `trim` px as the 2D compositor does
    f = fit.get(an, {}); star = (f.get('*') or {}).get('all', {}); trim = star.get('trim', 0); ramp = star.get('trimRamp', 12)
    if trim:
        y1 = h - trim
        for yy in range(max(0, y1 - ramp), h):
            k = 0.0 if yy >= y1 else (y1 - yy) / ramp; al[yy, :] *= k
    inner = (lab == 4).astype(np.float32)
    # bleed colours into the transparent area (nearest opaque pixel) so linear filtering never shows a halo
    solid = al > 0.5; idx = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    rgbb = rgb[idx[0], idx[1]]
    big = lambda arr, ch: np.array(Image.fromarray(arr.astype(np.uint8)).resize((tw, th), Image.LANCZOS))
    atlas[py:py + th, px:px + tw] = np.array(Image.fromarray(rgbb.astype(np.uint8)).resize((tw, th), Image.LANCZOS))
    mask[py:py + th, px:px + tw, 0] = np.array(Image.fromarray((inner * al * 255).astype(np.uint8)).resize((tw, th), Image.LANCZOS))
    mask[py:py + th, px:px + tw, 1] = np.array(Image.fromarray((al * 255).astype(np.uint8)).resize((tw, th), Image.LANCZOS))
    # mesh: grid cells touching the shape
    cs = max(w, h) / NCELL; nx = int(np.ceil(w / cs)); ny = int(np.ceil(h / cs))
    dist = ndi.distance_transform_edt(al > 0.5); dmax = dist.max() or 1
    cell = np.zeros((ny, nx), bool)
    for cy in range(ny):
        for cx in range(nx):
            y0, y1 = int(cy * cs), min(h, int((cy + 1) * cs)); x0, x1 = int(cx * cs), min(w, int((cx + 1) * cs))
            cell[cy, cx] = (al[y0:y1, x0:x1] > 0.3).any()
    cell = ndi.binary_dilation(cell, iterations=1)
    vid = {}; verts = []; tris = []
    def V(gx, gy):
        k = (gx, gy)
        if k not in vid:
            X = min(w - 1, gx * cs); Y = min(h - 1, gy * cs)
            d = dist[int(Y), int(X)] / dmax; u = (px + X * SC + 0.5) / AW; vv = (py + Y * SC + 0.5) / AH
            vid[k] = len(verts); verts.append([round(float(gx * cs), 2), round(float(gy * cs), 2), round(float(np.sqrt(max(d, 0))), 3), round(float(u), 5), round(float(vv), 5)])
        return vid[k]
    for cy in range(ny):
        for cx in range(nx):
            if not cell[cy, cx]: continue
            a0, b0, c0, d0 = V(cx, cy), V(cx + 1, cy), V(cx + 1, cy + 1), V(cx, cy + 1)
            tris += [a0, d0, b0, b0, d0, c0]
    # fit (bald situation, puffy head): '*' then 'bald', each 'all' then side then part k
    fv = {'rot': 0, 'scale': 1, 'dx': 0, 'dy': 0, 'sink': 0}
    for key in ['*', 'bald']:
        t = f.get(key) or {}
        for kk in ['all', pt['side'], f"k{pt['k']}"]:
            for n, val in (t.get(kk) or {}).items():
                if n in fv: fv[n] = fv[n] * val if n == 'scale' else fv[n] + val
    res['parts'][pt['file']] = {'animal': an, 'k': pt['k'], 'side': pt['side'], 'mode': pt['mode'], 'uv': pt['uv'], 'rootPx': pt['rootPx'], 'adj': pt['adj'], 'size': [w, h], 'axis': pt['axis'], 'fit': fv, 'verts': verts, 'idx': tris, 'trisPerSide': len(tris) // 3}
    print(pt['file'], 'verts', len(verts), 'tris/side', len(tris) // 3, 'atlas', (px, py, tw, th))
Image.fromarray(atlas).save(f'{out}/ears.atlas.png', optimize=True); Image.fromarray(mask).save(f'{out}/ears.mask.png', optimize=True)
json.dump(res, open(f'{out}/ears3d.json', 'w'), separators=(',', ':'))
print('atlas', AW, AH, os.path.getsize(f'{out}/ears.atlas.png') // 1024, 'KB', os.path.getsize(f'{out}/ears3d.json') // 1024, 'KB json')
