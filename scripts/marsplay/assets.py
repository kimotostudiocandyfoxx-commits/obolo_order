#!/usr/bin/env python3
"""Build public/mars/* textures from the painted Mars sheets (no paid call).   python3 scripts/marsplay/assets.py   (needs pillow, numpy, scipy, ffmpeg; run from the repo root)
sky / sand / cloth / planks tiles, the sprite atlas (props.webp + lib/marsplay/atlas.json), the lab's 8 still pictures and the 8 short clips that belong to them."""
import json, subprocess, tempfile, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
C = 'design/concepts/moon/profile-art/mars-mars'; O = 'apps/web/public/mars/'; os.makedirs(O, exist_ok=True)
has = lambda n: os.path.exists(f'{C}{n}.webp'); im = lambda n: Image.open(f'{C}{n}.webp').convert('RGB')
# ---- tiles and big pictures of the near-future tent city (marsR4); each step waits for its painting
def save(n, out, size=None, q=86):
    if has(n): i = im(n); (i.resize(size, Image.LANCZOS) if size else i).save(O + out, quality=q)
save('C6', 'sky.webp'); save('C7', 'paving.webp', (1024, 1024), 84); save('C8', 'petals.webp', (1024, 1024), 82); save('C9', 'inside.webp', None, 88); save('C10', 'bands.webp', (1024, 1024), 88)
def key(img, lo=13, hi=34):
    """cut a prop off its flat background: only background that touches the border (or a big enclosed flat patch) goes, so pale petals inside stay; 1 px is trimmed and the colour bled outward so no light rim is left"""
    a = np.asarray(img).astype(float); bg = np.median(np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3)]), 0); d = np.abs(a - bg).max(2); lab, n = nd.label(d < hi)
    size = nd.sum(d < hi, lab, range(1, n + 1)); mean = nd.mean(d, lab, range(1, n + 1)); edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); out = np.isin(lab, edge[edge > 0]) | np.isin(lab, 1 + np.where((size > 130) & (mean < lo * 0.6))[0])
    solid = nd.binary_erosion(~out, iterations=1); lb, m = nd.label(solid); sz = nd.sum(solid, lb, range(1, m + 1)); solid &= np.isin(lb, 1 + np.where(sz > 60)[0]); al = np.clip(nd.gaussian_filter(solid.astype(float), 0.8) * 1.6 - 0.3, 0, 1)
    core = nd.binary_erosion(solid, iterations=3); idx = nd.distance_transform_edt(~core, return_indices=True)[1]; rgb = np.where(core[..., None], a, a[idx[0], idx[1]]); return Image.fromarray(np.dstack([rgb, al * 255]).astype('uint8'), 'RGBA')

def cells(n, names, cols, rows, hi=10):
    """cut a sheet of separate props: connected ink, each piece belongs to the grid cell of its centre"""
    i = key(im(n), 4, hi); al = np.asarray(i)[..., 3] > 100; lab, k = nd.label(nd.binary_dilation(al, iterations=5)); W, H = i.size; out = {}
    mass = nd.sum(al, lab, range(1, k + 1)); cen = nd.center_of_mass(al, lab, range(1, k + 1)); grp = {}
    for q in range(k):
        if mass[q] < 250: continue
        grp.setdefault((min(rows - 1, int(cen[q][0] / H * rows)), min(cols - 1, int(cen[q][1] / W * cols))), []).append(q)
    for j, name in enumerate(names):
        g = grp.get((j // cols, j % cols)); m = np.isin(lab, [q + 1 for q in g]); ys, xs = np.where(m & al); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; a = np.asarray(i).copy(); a[..., 3] = np.where(m, a[..., 3], 0)
        if name in ('bubble', 'pillar', 'lamp', 'planet'): f = nd.binary_fill_holes(a[..., 3] > 128) & (a[..., 3] < 255) & nd.binary_erosion(nd.binary_fill_holes(a[..., 3] > 128), iterations=2); a[f] = [255, 252, 250, 255]   # the white highlight on a glass ball is not background
        out[name] = Image.fromarray(a).crop((int(x0), int(y0), int(x1), int(y1)))
    return out
def pack(sp, size, out):
    at = Image.new('RGBA', size, (246, 196, 208, 0)); rects = {}; x = y = 4; rowh = 0
    for n, s in sorted(sp.items(), key=lambda q: -q[1].height):
        if x + s.width + 8 > size[0]: x, y, rowh = 4, y + rowh + 8, 0
        assert y + s.height <= size[1], (out, n, 'does not fit'); at.paste(s, (x, y)); rects[n] = [round(x / size[0], 5), round(1 - (y + s.height) / size[1], 5), round(s.width / size[0], 5), round(s.height / size[1], 5), round(s.width / s.height, 4)]; x += s.width + 8; rowh = max(rowh, s.height)
    print(out, 'used', y + rowh, 'of', size[1]); at.save(O + out, quality=90, alpha_quality=95, exact=True); return rects
sp = cells('C3', ['tree', 'bushWide', 'bushTall', 'topiary', 'lamp', 'pillar', 'wall', 'banner', 'planter'], 3, 3); sp.update(cells('C4', ['screen', 'bubble', 'islet', 'planet', 'planetRing', 'flowers', 'green', 'cypress', 'branch'], 3, 3))
branch = sp.pop('branch'); branch.save(O + 'branch.webp', quality=90)
# the flat cream area of the picture screen = where the film goes (fractions of the cut-out: x, y from the top, w, h)
a = np.asarray(sp['screen']).astype(int); flat = (np.abs(a[..., :3] - np.array([254, 246, 230])).max(2) < 14) & (a[..., 3] > 200); lb, k = nd.label(nd.binary_opening(flat, iterations=3)); ob = nd.find_objects(lb)[int(np.argmax(nd.sum(flat, lb, range(1, k + 1))))]; h, w = flat.shape; inner = [round(ob[1].start / w, 4), round(ob[0].start / h, 4), round((ob[1].stop - ob[1].start) / w, 4), round((ob[0].stop - ob[0].start) / h, 4)]
p4 = im('P4'); kf = key(p4.crop((0, 0, p4.width // 2, p4.height // 2))); al = np.asarray(kf)[..., 3] > 128; ys, xs = np.where(al); x0, y0, w, h = xs.min(), ys.min(), xs.max() - xs.min(), ys.max() - ys.min(); sp['lantern'] = kf.crop((int(x0), int(y0 + 0.262 * h), int(x0 + 0.375 * w), int(y0 + 0.6 * h)))
q = im('P1'); sp['cart'] = key(q.crop((0, 0, q.width // 2, round(q.height * 0.49)))); cb = sp['cart'].getchannel('A').getbbox(); sp['cart'] = sp['cart'].crop(cb).resize((340, round(340 * (cb[3] - cb[1]) / (cb[2] - cb[0]))), Image.LANCZOS)
lb = sp['lantern'].getchannel('A').getbbox(); sp['lantern'] = sp['lantern'].crop(lb)
q = Image.open('design/concepts/moon/profile-art/mars-plaza-animals.webp').convert('RGBA')   # the small round visitors on the plaza, cut out of marsR4
for i, n in enumerate(['pair', 'bunny', 'bear', 'cub']): c = q.crop((i * 420, 0, i * 420 + 420, 240)); sp[n] = c.crop(c.getchannel('A').getbbox())
rects = pack(sp, (2048, 2048), 'props.webp'); rects['_screen'] = inner + [0]
def ragged(i, left):
    """the outer side of a blossom bank is cut straight in the painting: bite blossom-sized rounds out of it, so that a wide screen shows no edge"""
    a = np.asarray(i).copy(); h, w = a.shape[:2]; n = nd.gaussian_filter(np.random.default_rng(5).standard_normal((h, w)), 13); n = n / np.abs(n).max(); u = np.arange(w) / w; u = u if left else 1 - u; keep = (u[None, :] + n * 0.16) > 0.13; a[..., 3] = (a[..., 3] * np.clip(nd.gaussian_filter(keep.astype(float), 1.2) * 1.6 - 0.3, 0, 1)).astype('uint8'); return Image.fromarray(a)
if has('C11'): bk = cells('C11', ['bankL', 'bankR'], 2, 1); bk = {'bankL': ragged(bk['bankL'], True), 'bankR': ragged(bk['bankR'], False)}; rects.update({k + '@2': v for k, v in pack(bk, (2048, 1024), 'banks.webp').items()})
json.dump(rects, open('apps/web/lib/marsplay/atlas.json', 'w'), indent=1)
if has('C5'):
    c = key(im('C5'), 4, 10); b = c.getchannel('A').getbbox(); c = c.crop((0, b[1], c.width, c.height)); c.resize((2048, round(c.height * 2048 / c.width)), Image.LANCZOS).save(O + 'city.webp', quality=88, alpha_quality=92, exact=True); print('city', c.size)
if os.environ.get("NOCLIPS"): raise SystemExit
# 8 demo films for the lab: simple bright pictures made from the same painted parts (stills) and a slow camera move over each of them (the film that belongs to the still)
R2, R3, sky0 = im('R2').convert('RGB'), im('R3').convert('RGB'), im('C6').convert('RGB'); A = Image.open(O + 'props.webp').convert('RGBA'); W, H = 1200, 800
def part(n):
    u, v, w, h = rects[n][:4]; return A.crop((round(u * A.width), round((1 - v - h) * A.height), round((u + w) * A.width), round((1 - v) * A.height)))
def bg(x, y, w, flip=False):
    c = sky0.crop((x, y, x + w, y + round(w * 2 / 3))).resize((W, H), Image.LANCZOS); return c.transpose(Image.FLIP_LEFT_RIGHT) if flip else c
def put(c, n, cx, foot, h):
    q = part(n); q = q.resize((round(h * q.width / q.height), h), Image.LANCZOS); c.paste(q, (round(cx - q.width / 2), round(foot - h)), q)
def still(s, b):
    w = b[2] - b[0]; h = w * 2 / 3; cy = (b[1] + b[3]) / 2; y0 = max(0, min(s.height - h, cy - h / 2)); return s.crop((b[0], round(y0), b[2], round(y0 + h))).resize((W, H), Image.LANCZOS)
def cityrow(c, x, w, foot):
    q = Image.open(O + 'city.webp').convert('RGBA'); q = q.crop((x, 0, x + w, q.height)); h = round(q.height * W / w); q = q.resize((W, h), Image.LANCZOS); c.paste(q, (0, foot - h), q)
P = [still(R2, (200, 20, 900, 420)), still(R3, (560, 20, 1000, 330))]
c = bg(100, 200, 1000); [put(c, 'bushWide', x, 860, 210) for x in (80, 420, 800, 1130)]; put(c, 'tree', 600, 770, 640); [put(c, 'flowers', x, 830, 130) for x in (250, 620, 960)]; P.append(c)
c = bg(300, 60, 700); put(c, 'planetRing', 640, 610, 480); put(c, 'planet', 210, 320, 170); put(c, 'bubble', 1040, 250, 110); put(c, 'bubble', 960, 690, 80); P.append(c)
c = bg(0, 120, 1100, True); cityrow(c, 1250, 760, 800); P.append(c)
c = bg(420, 150, 900, True); [put(c, 'bushWide', x, 860, 200) for x in (60, 380, 760, 1140)]; put(c, 'green', 420, 780, 560); put(c, 'topiary', 880, 790, 420); put(c, 'bubble', 760, 260, 120); P.append(c)
c = bg(200, 260, 800); put(c, 'islet', 600, 730, 640); put(c, 'bubble', 190, 330, 130); put(c, 'bubble', 1030, 560, 90); P.append(c)
c = bg(500, 30, 760); put(c, 'flowers', 150, 830, 190); put(c, 'flowers', 1060, 830, 190); put(c, 'cart', 600, 770, 600); P.append(c)
for i, c in enumerate(P):
    c.resize((480, 320), Image.LANCZOS).save(O + f'poster-{i}.webp', quality=82)
    mv = [("'1+0.3*on/120'", 'x=(iw-iw/zoom)*0.5:y=(ih-ih/zoom)*0.5'), ('1.3', 'x=(iw-iw/zoom)*on/120:y=(ih-ih/zoom)*0.5')][i % 2]
    with tempfile.TemporaryDirectory() as t:
        c.save(t + '/a.png'); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', t + '/a.png', '-vf', f"scale=2400:-1,zoompan=z={mv[0]}:{mv[1]}:d=120:s=600x400:fps=15,format=yuv420p", '-frames:v', '120', '-c:v', 'libx264', '-crf', '29', '-preset', 'slow', '-movflags', '+faststart', O + f'clip-{i}.mp4'], check=True); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', O + f'clip-{i}.mp4', '-c:v', 'libvpx-vp9', '-crf', '42', '-b:v', '0', O + f'clip-{i}.webm'], check=True)
