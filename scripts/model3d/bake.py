"""Method C: re-project the painted turnaround views onto a generated model's UV texture.

Usage: python bake.py model.glb views_dir out.glb [--tex 1024] [--sharp 2.0] [--base 0.15]
  model.glb  an UNcompressed GLB with one textured mesh (run optimize.mjs with --raw)
  views_dir  front.png left.png back.png right.png (RGBA, from crop.py: the same scale, bottoms aligned)
Which camera yaw each picture belongs to is found automatically: the mesh's silhouette is compared with each
picture's alpha for the four orthographic yaws, so a wrong left/right convention in the turnaround cannot bite.
For every texel: position and normal from the mesh, visibility from a per-view z-buffer, colour from the painted
views weighted by how squarely the surface faces each camera, the tool's own texture only fills what no view sees.
"""
import sys, math
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, '/tmp/claude-0/pylib')
import trimesh

args = sys.argv[1:]
src, vdir, dst = args[0], args[1], args[2]
opt = lambda k, d: type(d)(args[args.index('--' + k) + 1]) if '--' + k in args else d
TEX, BASE, POW = opt('tex', 1024), opt('base', 0.15), opt('pow', 3.0)
ZRES = 1024

sc = trimesh.load(src, force='scene')
geoms = sc.dump()  # node transforms applied (a file may carry a scale or a -90 degree turn about x)
mesh = trimesh.util.concatenate(list(geoms)) if len(geoms) > 1 else geoms[0]
V = np.asarray(mesh.vertices, dtype=np.float64)
F = np.asarray(mesh.faces)
UV = np.asarray(mesh.visual.uv, dtype=np.float64)
base_tex = mesh.visual.material.baseColorTexture
base_arr = np.asarray(base_tex.convert('RGB')) if base_tex is not None else None
N = np.asarray(mesh.vertex_normals, dtype=np.float64)

views = {n: np.asarray(Image.open(f'{vdir}/{n}.png').convert('RGBA')) for n in ['front', 'left', 'back', 'right']}


def proj(P, yaw):
    c, s = math.cos(yaw), math.sin(yaw)
    # camera looks along -z after rotating the model by -yaw about y; x right, y up
    x = P[:, 0] * c - P[:, 2] * s
    z = P[:, 0] * s + P[:, 2] * c
    return x, P[:, 1], z  # z toward the camera


def tri_raster(xy, F, zv, W, H):
    """z-buffer (max z = nearest) of triangles in pixel space; also a coverage mask."""
    zb = np.full((H, W), -1e9, dtype=np.float32)
    for f in F:
        p = xy[f]
        x0, x1 = int(max(0, math.floor(p[:, 0].min()))), int(min(W - 1, math.ceil(p[:, 0].max())))
        y0, y1 = int(max(0, math.floor(p[:, 1].min()))), int(min(H - 1, math.ceil(p[:, 1].max())))
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-9: continue
        a = ((p[1, 1] - p[2, 1]) * (gx - p[2, 0]) + (p[2, 0] - p[1, 0]) * (gy - p[2, 1])) / d
        b = ((p[2, 1] - p[0, 1]) * (gx - p[2, 0]) + (p[0, 0] - p[2, 0]) * (gy - p[2, 1])) / d
        c = 1 - a - b
        m = (a >= -1e-6) & (b >= -1e-6) & (c >= -1e-6)
        if not m.any(): continue
        z = a * zv[f[0]] + b * zv[f[1]] + c * zv[f[2]]
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        upd = m & (z > sub)
        sub[upd] = z[upd]
    return zb


# --- find, for each picture, the yaw whose silhouette matches best, and the image<->mesh fit
yaws = [0, math.pi / 2, math.pi, 3 * math.pi / 2]
bbox = lambda m: (np.where(m.any(0))[0][[0, -1]], np.where(m.any(1))[0][[0, -1]])
fit = {}
used = set()
cand = []
for name, im in views.items():
    al = im[:, :, 3] > 40
    (ax0, ax1), (ay0, ay1) = bbox(al)
    for k, yw in enumerate(yaws):
        x, y, z = proj(V, yw)
        s = (ay1 - ay0 + 1) / (y.max() - y.min())
        px = (x - (x.max() + x.min()) / 2) * s + (ax0 + ax1 + 1) / 2
        py = (ay1 + 1) - (y - y.min()) * s
        # IoU of the filled-triangle silhouette (cheap: rasterise at 256) with the alpha
        sm = 256 / ZRES
        zb = tri_raster(np.stack([px * sm, py * sm], 1), F, z.astype(np.float32), 256, 256)
        sil = zb > -1e8
        al_s = np.asarray(Image.fromarray(al.astype(np.uint8) * 255).resize((256, 256))) > 127
        iou = (sil & al_s).sum() / max(1, (sil | al_s).sum())
        cand.append((iou, name, k, s))
cand.sort(reverse=True)
assign = {}
for iou, name, k, s in cand:
    if name in assign or k in used: continue
    assign[name] = (k, s, iou); used.add(k)
# --swapfb: front and back are near-symmetric silhouettes (a flat starfish, a ball) and can be picked the wrong way round:
# swap them when the face lands on the back (checked by eye / the fidelity gate)
if '--swapfb' in args and 'front' in assign and 'back' in assign: assign['front'], assign['back'] = assign['back'], assign['front']
print({n: (a[0] * 90, round(a[2], 3)) for n, a in assign.items()})

S = np.mean([a[1] for a in assign.values()])
vcams = []
for name, (k, s, iou) in assign.items():
    yw = yaws[k]
    x, y, z = proj(V, yw)
    al = views[name][:, :, 3] > 40
    (ax0, ax1), (ay0, ay1) = bbox(al)
    px = (x - (x.max() + x.min()) / 2) * S + (ax0 + ax1 + 1) / 2
    py = (ay1 + 1) - (y - y.min()) * S
    zb = tri_raster(np.stack([px, py], 1), F, z.astype(np.float32), ZRES, ZRES)
    vcams.append(dict(name=name, yaw=yw, cx=(x.max() + x.min()) / 2, ymin=y.min(), ax=(ax0 + ax1 + 1) / 2, ay1=ay1 + 1, zb=zb, im=views[name].astype(np.float32), iou=iou))

NOBAKE = '--nobake' in args  # only the canonical pose + size (methods A and B keep the tool's own texture)
if not NOBAKE:
    # --- UV-space rasterisation: per texel position + normal
    pos = np.zeros((TEX, TEX, 3), np.float32); nrm = np.zeros((TEX, TEX, 3), np.float32); cov = np.zeros((TEX, TEX), bool)
    tuv = np.stack([UV[:, 0] * (TEX - 1), (1 - UV[:, 1]) * (TEX - 1)], 1) + 0.5
    for f in F:
        p = tuv[f]
        x0, x1 = int(max(0, math.floor(p[:, 0].min()))), int(min(TEX - 1, math.ceil(p[:, 0].max())))
        y0, y1 = int(max(0, math.floor(p[:, 1].min()))), int(min(TEX - 1, math.ceil(p[:, 1].max())))
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-9: continue
        a = ((p[1, 1] - p[2, 1]) * (gx - p[2, 0]) + (p[2, 0] - p[1, 0]) * (gy - p[2, 1])) / d
        b = ((p[2, 1] - p[0, 1]) * (gx - p[2, 0]) + (p[0, 0] - p[2, 0]) * (gy - p[2, 1])) / d
        c = 1 - a - b
        m = (a >= -1e-3) & (b >= -1e-3) & (c >= -1e-3)
        if not m.any(): continue
        P = a[..., None] * V[f[0]] + b[..., None] * V[f[1]] + c[..., None] * V[f[2]]
        Nn = a[..., None] * N[f[0]] + b[..., None] * N[f[1]] + c[..., None] * N[f[2]]
        sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        pos[sl][m] = P[m]; nrm[sl][m] = Nn[m]; cov[sl] |= m
    nrm /= np.maximum(np.linalg.norm(nrm, axis=2, keepdims=True), 1e-9)

    acc = np.zeros((TEX, TEX, 3), np.float32); wsum = np.zeros((TEX, TEX), np.float32)
    Pf = pos.reshape(-1, 3).astype(np.float64); Nf = nrm.reshape(-1, 3).astype(np.float64)
    for vc in vcams:
        c, s_ = math.cos(vc['yaw']), math.sin(vc['yaw'])
        x = Pf[:, 0] * c - Pf[:, 2] * s_; z = Pf[:, 0] * s_ + Pf[:, 2] * c; y = Pf[:, 1]
        px = (x - vc['cx']) * S + vc['ax']; py = vc['ay1'] - (y - vc['ymin']) * S
        nz = Nf[:, 0] * s_ + Nf[:, 2] * c  # normal toward camera
        ix = np.clip(px.astype(int), 0, ZRES - 1); iy = np.clip(py.astype(int), 0, ZRES - 1)
        vis = vc['zb'][iy, ix] <= z + 0.02 * (V[:, 1].max() - V[:, 1].min())  # not hidden behind something nearer
        vis &= vc['zb'][iy, ix] > -1e8
        # bilinear colour sample
        im = vc['im']
        x0 = np.clip(np.floor(px - 0.5).astype(int), 0, ZRES - 2); y0 = np.clip(np.floor(py - 0.5).astype(int), 0, ZRES - 2)
        fx = (px - 0.5 - x0)[:, None]; fy = (py - 0.5 - y0)[:, None]
        col = (im[y0, x0] * (1 - fx) * (1 - fy) + im[y0, x0 + 1] * fx * (1 - fy) + im[y0 + 1, x0] * (1 - fx) * fy + im[y0 + 1, x0 + 1] * fx * fy)
        alpha = col[:, 3] / 255
        w = np.clip(nz, 0, 1) ** POW * vis * (alpha > 0.9)
        w = w.reshape(TEX, TEX) * cov
        acc += col[:, :3].reshape(TEX, TEX, 3) * w[..., None]; wsum += w

    base = np.asarray(Image.fromarray(base_arr).resize((TEX, TEX), Image.LANCZOS)).astype(np.float32) if base_arr is not None else np.full((TEX, TEX, 3), 200, np.float32)
    out = (acc + base * BASE) / (wsum[..., None] + BASE)
    out[~cov] = 0
    # pad the islands outwards so seams and mip-maps never show background
    idx = ndimage.distance_transform_edt(~cov, return_distances=False, return_indices=True)
    out = out[idx[0], idx[1]]
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    # colour grade (the painted turnaround is sunlit and pale; in a scene with fog and toon steps it needs a little more body)
    from PIL import ImageEnhance
    img = ImageEnhance.Color(img).enhance(opt('sat', 1.0))
    img = ImageEnhance.Contrast(img).enhance(opt('contrast', 1.0))
    if '--sharp' in args:
        from PIL import ImageFilter
        img = img.filter(ImageFilter.UnsharpMask(radius=2, percent=int(100 * opt('sharp', 1.0)), threshold=2))
    mesh.visual = trimesh.visual.TextureVisuals(uv=UV, material=trimesh.visual.material.PBRMaterial(baseColorTexture=img, metallicFactor=0, roughnessFactor=1))

# canonical pose for the game: the painted FRONT faces +z, height 1, base at y=0, centred on x/z
th = 0.0 if '--noorient' in args else yaws[assign['front'][0]]  # single-picture models already face +z (they have no side views to find it from)
mesh.apply_transform(trimesh.transformations.rotation_matrix(-th, [0, 1, 0]))
b = mesh.bounds
mesh.apply_translation([-(b[0][0] + b[1][0]) / 2, -b[0][1], -(b[0][2] + b[1][2]) / 2])
mesh.apply_scale(1.0 / (b[1][1] - b[0][1]))
mesh.export(dst)

print('wrote', dst, 'yaw of the painted front', round(math.degrees(th)), 'bake' if not NOBAKE else 'no bake')
