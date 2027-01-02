#!/usr/bin/env python3
"""Build public/mars/* textures from the painted Mars sheets (no paid call).   python3 scripts/marsplay/assets.py   (needs pillow, numpy, scipy, ffmpeg; run from the repo root)
sky / sand / cloth / planks tiles, the sprite atlas (props.webp + lib/marsplay/atlas.json), the lab's 8 still pictures and 3 short clips (pans over our own paintings)."""
import json, subprocess, tempfile, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
C = 'design/concepts/moon/profile-art/mars-mars'; O = 'apps/web/public/mars/'; os.makedirs(O, exist_ok=True)
im = lambda n: Image.open(f'{C}{n}.webp').convert('RGB')
im('S1').save(O + 'sky.webp', quality=86)
im('N1').resize((1024, 1024), Image.LANCZOS).save(O + 'sand.webp', quality=82)
im('I3').resize((1024, 1024), Image.LANCZOS).save(O + 'planks.webp', quality=82)
c = im('I2'); a = np.asarray(c).astype(int); pink = (a[..., 0] - a[..., 1]).mean(0) > 60; e = [x for x in range(1, len(pink)) if pink[x] != pink[x - 1]]; e = [x for i, x in enumerate(e) if i == 0 or x - e[i - 1] > 20]
c.crop((0, 0, e[5], c.height)).resize((1024, 512), Image.LANCZOS).save(O + 'cloth.webp', quality=84)   # six stripes: pink starts, cream ends, so x repeats
def key(img, lo=16, hi=46):
    """flat background -> alpha (flood from the border plus enclosed flat areas), colour fringe removed"""
    a = np.asarray(img).astype(float); bg = np.median(np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3)]), 0); d = np.abs(a - bg).max(2); al = np.clip((d - lo) / (hi - lo), 0, 1)
    lab, n = nd.label(al > 0.5); s = nd.sum(al > 0.5, lab, range(1, n + 1)); al *= np.isin(nd.grey_dilation(lab, size=3), 1 + np.where(s > 60)[0])
    solid = al > 0.97; idx = nd.distance_transform_edt(~nd.binary_erosion(solid, iterations=2), return_indices=True)[1]; rgb = np.where(solid[..., None], a, a[idx[0], idx[1]])
    return Image.fromarray(np.dstack([rgb, al * 255]).astype('uint8'), 'RGBA')
k1 = im('K1'); W, H = k1.size; f = W / 1536
cells = dict(shrubWide=(20, 70, 530, 330), shrubTall=(580, 10, 1010, 350), shrubSmall=(1110, 100, 1460, 340), rocks=(70, 390, 470, 630), rockBush=(580, 390, 980, 650), crate=(1095, 355, 1450, 655), reel=(90, 680, 450, 935), picnic=(515, 705, 1040, 975), grass=(1100, 665, 1470, 955))
sp = {n: key(k1.crop([round(v * f) for v in b])) for n, b in cells.items()}
p4 = im('P4'); w4, h4 = p4.size; g = np.asarray(p4).astype(int); front = p4.crop((0, 0, w4 // 2, h4 // 2)); kf = key(front); al = np.asarray(kf)[..., 3] > 128; ys, xs = np.where(al); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); w, h = x1 - x0, y1 - y0
sp['lantern'] = kf.crop((int(x0), int(y0 + 0.262 * h), int(x0 + 0.375 * w), int(y0 + 0.6 * h)))   # the lantern hangs at the left of the front view
S = 4; pt = Image.new('RGBA', (64 * S, 64 * S), (246, 170, 190, 0)); dr = ImageDraw.Draw(pt); pts = []
for i in range(61): t = i / 60 * np.pi; pts.append((32 - 15 * np.sin(t) * (0.55 + 0.45 * np.sin(t)), 58 - 52 * i / 60))
L = [(x * S, y * S) for x, y in pts]; R = [((64 - x) * S, y * S) for x, y in reversed(pts)]; dr.polygon(L + [(32 * S, 13 * S)] + R, fill=(248, 178, 196, 255)); dr.polygon([(x + 18, y) if x < 32 * S else (x, y) for x, y in L] + R, fill=(252, 200, 212, 255)); sp['petal'] = pt.resize((64, 64), Image.LANCZOS)
fr = Image.new('RGBA', (256, 190), (0, 0, 0, 0)); d = ImageDraw.Draw(fr); d.rounded_rectangle((2, 2, 253, 187), 16, fill=(122, 92, 92, 255)); d.rounded_rectangle((5, 5, 250, 184), 14, fill=(250, 236, 220, 255))
for i in range(11): d.rounded_rectangle((14 + i * 21.2, 11, 26 + i * 21.2, 22), 3, fill=(150, 112, 112, 255)); d.rounded_rectangle((14 + i * 21.2, 167, 26 + i * 21.2, 178), 3, fill=(150, 112, 112, 255))
sp['frame'] = fr
A = 1024; at = Image.new('RGBA', (A, A), (240, 190, 196, 0)); rects = {}; x = y = 4; rowh = 0
for n, s in sorted(sp.items(), key=lambda q: -q[1].height):
    b = s.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox(); s = s.crop(b); k = {'petal': 1, 'frame': 1, 'lantern': 0.9}.get(n, 0.66 / f * f); s = s.resize((max(1, round(s.width * k)), max(1, round(s.height * k))), Image.LANCZOS)
    if x + s.width + 8 > A: x, y, rowh = 4, y + rowh + 8, 0
    at.paste(s, (x, y)); rects[n] = [round(x / A, 5), round(1 - (y + s.height) / A, 5), round(s.width / A, 5), round(s.height / A, 5), round(s.width / s.height, 4)]; x += s.width + 8; rowh = max(rowh, s.height)
print('atlas used', y + rowh, 'of', A); at.save(O + 'props.webp', quality=90, alpha_quality=95); json.dump(rects, open('apps/web/lib/marsplay/atlas.json', 'w'), indent=1)
G1, G2, I1, S1 = im('G1'), im('G2'), im('I1'), im('S1')
shots = [(G1, (520, 200, 1060, 560)), (G1, (60, 290, 510, 590)), (G2, (360, 180, 690, 400)), (S1, (150, 380, 870, 860)), (G1, (1000, 40, 1536, 397)), (G2, (0, 840, 480, 1160)), (S1, (600, 560, 1320, 1040)), (G1, (560, 660, 1100, 1020))]
for i, (s, b) in enumerate(shots):
    w = b[2] - b[0]; h = w * 2 / 3; cy = (b[1] + b[3]) / 2; y0 = max(0, min(s.height - h, cy - h / 2)); s.crop((b[0], round(y0), b[2], round(y0 + h))).resize((480, 320), Image.LANCZOS).save(O + f'poster-{i}.webp', quality=82)
clips = [(G1, 'x=(iw-iw/zoom)*on/120:y=(ih-ih/zoom)*0.45', 1.9), (G2.crop((0, 300, 1024, 983)), 'x=(iw-iw/zoom)*0.5:y=(ih-ih/zoom)*0.55', "'1+0.6*on/120'"), (I1, 'x=(iw-iw/zoom)*(1-on/120):y=(ih-ih/zoom)*0.7', 1.7)]
for i, (s, mv, z) in enumerate(clips):
    with tempfile.TemporaryDirectory() as t:
        s.save(t + '/a.png'); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', t + '/a.png', '-vf', f"scale=2400:-1,zoompan=z={z}:{mv}:d=120:s=600x400:fps=15,format=yuv420p", '-frames:v', '120', '-c:v', 'libx264', '-crf', '27', '-preset', 'slow', '-movflags', '+faststart', O + f'clip-{i}.mp4'], check=True)
