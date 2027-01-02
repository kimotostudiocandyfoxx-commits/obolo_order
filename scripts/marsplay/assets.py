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
sp['cushion'] = Image.open('design/concepts/moon/profile-art/mars-cushion.webp').convert('RGBA')   # the striped cushion one sits on for Showtime, cut out of marsC12
rects = pack(sp, (2048, 2048), 'props.webp'); rects['_screen'] = inner + [0]
def ragged(i, left):
    """the outer side of a blossom bank is cut straight in the painting: bite blossom-sized rounds out of it, so that a wide screen shows no edge"""
    a = np.asarray(i).copy(); h, w = a.shape[:2]; n = nd.gaussian_filter(np.random.default_rng(5).standard_normal((h, w)), 13); n = n / np.abs(n).max(); u = np.arange(w) / w; u = u if left else 1 - u; keep = (u[None, :] + n * 0.16) > 0.13; a[..., 3] = (a[..., 3] * np.clip(nd.gaussian_filter(keep.astype(float), 1.2) * 1.6 - 0.3, 0, 1)).astype('uint8'); return Image.fromarray(a)
if has('C11'): bk = cells('C11', ['bankL', 'bankR'], 2, 1); bk = {'bankL': ragged(bk['bankL'], True), 'bankR': ragged(bk['bankR'], False)}; rects.update({k + '@2': v for k, v in pack(bk, (2048, 1024), 'banks.webp').items()})
json.dump(rects, open('apps/web/lib/marsplay/atlas.json', 'w'), indent=1)
if has('C5'):
    c = key(im('C5'), 4, 10); b = c.getchannel('A').getbbox(); c = c.crop((0, b[1], c.width, c.height)); c.resize((2048, round(c.height * 2048 / c.width)), Image.LANCZOS).save(O + 'city.webp', quality=88, alpha_quality=92, exact=True); print('city', c.size)
# ---- the insides: marsC12 (one room for the 8 oshi theatres, its pink cloth re-coloured per genre) and marsC13 (a prop group per genre, the curtain)
GENRES = {'anime': '#c3aee0', 'film': '#d9a3c2', 'travel': '#f0d6b2', 'dance': '#a3d6d0', 'mv': '#cf8fb0', 'daily': '#a9bfe6', 'food': '#f4b8a8', 'comedy': '#b2d4b8'}   # = MARS_GENRES in lib/marsplay/config.ts
def recolour(img, hexc, skip=None):
    """only the PINK cloth takes the genre's colour; brush strokes and folds stay (wood, gold, cream, leaves and the window are not touched)"""
    a = np.asarray(img.convert('RGB')).astype(float) / 255; mx, mn = a.max(2), a.min(2); sat = (mx - mn) / np.maximum(mx, 0.01); r, g, b = a[..., 0], a[..., 1], a[..., 2]; d = np.maximum(mx - mn, 1e-4); blueish = (b - g) / d   # hue from orange (-1) over red (0) to magenta (+1)
    k = np.clip((sat - 0.12) / 0.1, 0, 1) * np.clip((blueish + 0.34) / 0.2, 0, 1) * (r >= mx - 1e-6)
    if skip is not None: k = k * (1 - skip)
    k = nd.gaussian_filter(k, 0.8)[..., None]; l = (a @ np.array([0.35, 0.5, 0.15]))[..., None] / 0.7; t = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)]) / 255; t = t * 0.97 + (t - t.mean()) * 0.08; return Image.fromarray((np.clip(a * (1 - k) + np.clip(t * l, 0, 1) * k, 0, 1) * 255).astype('uint8'))
if has('C12') and has('C13'):
    rm = im('C12'); yy, xx = np.mgrid[0:rm.height, 0:rm.width]; win = np.clip((1.02 - ((xx - 775) / 219.) ** 2 - ((yy - 40) / 141.) ** 2) * 18, 0, 1); ar = np.asarray(rm).astype(int)
    def hole(x, y):
        """the corners of the empty cream picture area round (x, y)"""
        q = ar[y, x]; lab = nd.label(nd.binary_opening(np.abs(ar - q).max(2) < 16, iterations=2))[0]; ys, xs = np.where(lab == lab[y, x]); P = np.stack([xs, ys], 1); return [P[np.argmin(xs + ys)].tolist(), P[np.argmax(xs - ys)].tolist(), P[np.argmax(xs + ys)].tolist(), P[np.argmin(xs - ys)].tolist()]
    print('oshi room: screen', hole(770, 430), 'frames', [hole(*p) for p in ((1226, 335), (1226, 480), (310, 335), (310, 480))])
    rm.crop((518, 295, 1018, 571)).save(O + 'frame.webp', quality=90); idle = im('C9').crop((560, 315, 929, 527))
    names = list(GENRES); pr = cells('C13', names + ['tiedL', 'tiedR', 'cans', 'reel'], 4, 3)
    def furnish(c, g):
        """the big screen shows a calm picture, the genre's props stand on the right table, film cans on the left one (the four frames stay empty: films hang there)"""
        c.paste(idle.resize((473, 272), Image.LANCZOS).crop((0, 15, 473, 257)), (532, 309))
        for n, x, foot, h in ((g, 1346, 712, 138), ('cans', 190, 712, 104)): q = pr[n]; q = q.resize((round(h * q.width / q.height), h), Image.LANCZOS); c.paste(q, (x - q.width // 2, foot - h), q)
        return c
    # the closed curtain: the untied top of the painted curtain, its folds drawn down, with its own gold fringe straightened; one half of it, 2 px per room px
    sh = im('C13'); top = np.asarray(sh.crop((96, 658, 258, 690))).astype(float).mean(0); top = np.concatenate([top, top[::-1]]); fr = np.asarray(sh).astype(float); cols = []
    for x in range(92, 184):
        c = fr[900:1012, x]; gold = (c[:, 0] - c[:, 2] > 55) & (c[:, 1] - c[:, 2] > 25); y0 = int(np.argmax(nd.uniform_filter1d(gold.astype(float), 5) > 0.7)); cols.append(fr[900 + y0 - 1:900 + y0 + 37, x])
    fringe = np.stack(cols, 1); pale = fringe.min(2) > 205; fringe[pale] = np.median(fringe[~pale], 0) * 0.86; fringe = np.concatenate([fringe, fringe[:, ::-1]], 1); grain = np.asarray(im('C10')).astype(float); gb = grain[round(0.6 * grain.shape[0]):round(0.72 * grain.shape[0])]; gb = (gb - np.stack([nd.gaussian_filter(gb[..., i], 9) for i in range(3)], 2)).mean(2)
    def cloth(w, h, fold, hem):
        x = (np.arange(w) * (len(top) / fold)) % len(top); i = x.astype(int); f = (x - i)[:, None]; row = top[i] * (1 - f) + top[(i + 1) % len(top)] * f; a = np.repeat(row[None], h, 0); yy = np.linspace(0, 1, h)[:, None, None]; a = a * (1.04 - 0.1 * yy); gg = np.tile(gb, (h // gb.shape[0] + 1, w // gb.shape[1] + 1))[:h, :w]; a = a + np.clip(gg, -14, 14)[..., None] * 0.9
        z = Image.fromarray(np.clip(fringe, 0, 255).astype('uint8')); z = z.resize((round(z.width * hem / z.height), hem), Image.LANCZOS); z = np.tile(np.asarray(z), (1, w // z.width + 2, 1))[:, :w]; a[h - hem:] = z; return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
    half = cloth(480, 490, 320, 46); wall = Image.new('RGB', (720, 1024)); wall.paste(cloth(720, 772, 360, 44), (0, 0)); fl = im('C12').crop((588, 900, 948, 1024)).resize((360, 252), Image.LANCZOS); wall.paste(fl, (0, 772)); wall.paste(fl.transpose(Image.FLIP_LEFT_RIGHT), (360, 772)); wa = np.asarray(wall).astype(float); wa[772:800] *= np.linspace(0.8, 1, 28)[:, None, None]; wa[:26] *= np.linspace(0.82, 1, 26)[:, None, None]; wall = Image.fromarray(wa.astype('uint8'))
    half.save(O + 'curtain-my.webp', quality=86); wall.save(O + 'wall-my.webp', quality=84)
    for g, c in GENRES.items(): furnish(recolour(rm, c, win), g).save(O + f'room-{g}.webp', quality=86); recolour(half, c).save(O + f'curtain-{g}.webp', quality=86); recolour(wall, c).save(O + f'wall-{g}.webp', quality=84)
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
