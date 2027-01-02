# Glasses frame measured on the ORIGINAL art (sub-pixel): per eye an axis-aligned ellipse of the rim's gold centre line, the gold width and the outer / inner dark line, in px; then the SHARED rim strip (median over all 18 rims),
# the shared lens picture (median over all lenses, mirrored nowhere: the cloud is upper left on both). Output: measured/frame.json, and <scratch>/rimstrip.png, lens.png        python3 measure-frame.py <scratch dir>
import json, sys, os, numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter1d, gaussian_filter
from scipy.optimize import least_squares
H = os.path.dirname(os.path.abspath(__file__)); R = H + '/../../../'; OUT = sys.argv[1]
A = ['wolf', 'dog', 'cat', 'rabbit', 'hamster', 'koala', 'deer', 'sheep', 'fox']
def art(a):
    im = Image.open(R + ('scripts/profileart/a3d-refs/fox-front.jpg' if a == 'fox' else f'apps/web/public/profile-default/{a}.webp'))
    if im.mode != 'RGB': im = im.convert('RGBA'); bg = Image.new('RGB', im.size, 'white'); bg.paste(im, mask=im.split()[3]); im = bg
    return np.asarray(im).astype(float)
def strip(I, cx, cy, rx, ry, d, n=720):
    th = np.linspace(0, 2 * np.pi, n, endpoint=False); X = cx + (rx + d[:, None]) * np.sin(th); Y = cy - (ry + d[:, None]) * np.cos(th)
    return np.stack([map_coordinates(I[..., c], [Y, X], order=3, mode='nearest') for c in range(3)], -1)
res = {}; strips = []; lenses = []
if __name__ == '__main__':
    for a in A:
        I = art(a); M = json.load(open(f'{H}/measured/{a}.json'))['px']; res[a] = []
        for l in M['lens']:
            cx, cy, rx, ry = l['cx'], l['cy'], l['rx'] + 3, l['ry'] + 3
            d = np.arange(-9, 9.01, .1)
            for it in range(4):
                S = strip(I, cx, cy, rx, ry, d); L = S @ [.3, .59, .11]; n = L.shape[1]; th = np.linspace(0, 2 * np.pi, n, endpoint=False)
                rin = np.full(n, np.nan); rout = np.full(n, np.nan)
                for k in range(n):
                    c = L[:, k]; i0 = np.argmax(c > 120)
                    if i0 == 0 or c[max(0, i0 - 25):i0].min() > 95: continue
                    rin[k] = d[i0]; j = i0 + 15 + np.argmin(c[i0 + 15:i0 + 70]); rout[k] = d[min(j, len(d) - 1)]
                sgn = 1; ok = np.isfinite(rin) & (rout - rin < 6.9) & (rout - rin > 2)
                side = np.abs(np.abs(np.sin(th))) > .93; ok &= ~side
                mid = (rin + rout) / 2
                def f(p): return np.where(ok, mid - (p[0] * np.sin(th) - p[1] * np.cos(th) + p[2] * np.sin(th) ** 2 + p[3] * np.cos(th) ** 2), 0)
                p = least_squares(f, [0, 0, 0, 0], loss='soft_l1', f_scale=.5).x; cx += p[0]; cy += p[1]; rx += p[2]; ry += p[3]
            r = f(p * 0); r = np.where(ok, mid, np.nan)
            res[a].append(dict(cx=round(cx, 2), cy=round(cy, 2), rx=round(rx, 2), ry=round(ry, 2), gold=round(float(np.nanmedian((rout - rin)[ok])), 2), rms=round(float(np.sqrt(np.nanmean(r ** 2))), 2)))
            S = strip(I, cx, cy, rx, ry, np.arange(-5, 5.01, .1)); strips.append(S)
            u = np.linspace(-1, 1, 256); X, Y = np.meshgrid(u, u); lenses.append(np.stack([map_coordinates(I[..., c], [cy + Y * (ry - 3.2), cx + X * (rx - 3.2)], order=3) for c in range(3)], -1))
        print(a, res[a], 'HW', M['HW'], 'eyeY', M['eyeY'], 'cx', M['cx'])
    json.dump(res, open(f'{H}/measured/frame.json', 'w'), indent=1)
    np.save(OUT + '/strips.npy', np.array(strips)); np.save(OUT + '/lenses.npy', np.array(lenses))
    Image.fromarray(np.clip(np.concatenate([s[::-1] for s in strips]), 0, 255).astype('uint8')).resize((1440, 1818)).save(OUT + '/strips2.png')
    Image.fromarray(np.clip(np.concatenate([np.concatenate(lenses[i:i + 6], 1) for i in (0, 6, 12)]), 0, 255).astype('uint8')).save(OUT + '/lenses.png')
