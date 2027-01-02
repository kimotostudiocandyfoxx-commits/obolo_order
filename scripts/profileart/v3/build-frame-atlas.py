# Per animal glasses atlas (public/animal3d-v3/glasses/<a>.jpg, 512 x 512) + frame.json (lib/animal3d/v3): everything sampled from the ORIGINAL art with the sub-pixel frame of measure-frame.py.
#   rows   0..319  lens picture 320 x 320 (mean of the two lenses, brush scratches smoothed away, cloud kept)
#   rows 328..359  rim strip: u = angle (0 top, clockwise seen from the front), v = across the tube (top row = outer side)
#   rows 368..399  bridge strip: u = left -> right, v = across (top row = upper side);   rows 408..439 temple stub strip (top row = upper side, u = rim -> end)
# The tube shader (glassesV3.ts) looks the strips up by the position ACROSS THE TUBE AS SEEN FROM THE CAMERA, so the painted dark line stays on both silhouettes from every side.       python3 build-frame-atlas.py
import json, os, sys, importlib.util, numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter1d, gaussian_filter, median_filter
H = os.path.dirname(os.path.abspath(__file__)); _a = sys.argv; sys.argv = ['x', '.']
s = importlib.util.spec_from_file_location('mf', H + '/measure-frame.py'); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); sys.argv = _a
WEB = H + '/../../../apps/web/'; OUT = WEB + 'public/animal3d-v3/glasses/'; os.makedirs(OUT, exist_ok=True)
F = json.load(open(H + '/measured/frame.json'))
# read on 12x crops of the originals (gl/bridges.png, gl/stubs.png), in head widths: bridge peak / end dy relative to the lens centre, outer thickness; stub dy, outer thickness, length from the rim centre line
B = {'wolf': (-.0334, -.0135, .0172), 'dog': (-.0362, -.0163, .0180), 'cat': (-.0273, -.0030, .0195), 'rabbit': (-.0256, -.0078, .0200), 'hamster': (-.0266, -.0037, .0172), 'koala': (-.0310, -.0043, .0188), 'deer': (-.0334, -.0112, .0166), 'sheep': (-.0350, -.0180, .0198), 'fox': (-.0214, -.0026, .0198)}
S = {'wolf': (-.0226, .0240, .0375), 'dog': (-.0200, .0315, .0545), 'cat': (-.0108, .0300, .0443), 'rabbit': (-.0160, .0305, .0462), 'hamster': (-.0160, .0280, .0433), 'koala': (-.0090, .0280, .0420), 'deer': (-.0274, .0275, .0415), 'sheep': (-.0134, .0290, .0510), 'fox': (-.0174, .0310, .0478)}
JOINT = {'dog': .0215, 'cat': .024, 'rabbit': .0215, 'hamster': .0215, 'koala': .0225, 'deer': .0215, 'wolf': .0205, 'sheep': .0198, 'fox': .0225}
def oned(st, edge):
    # every column: gold between its own two dark lines -> rows 0..31; mean over the columns; the two dark lines at the margins in the animal's own line colour
    L = st @ [.3, .59, .11]; n = len(L); out = []
    for k in range(L.shape[1]):
        i = np.argmin(L[:n * 4 // 10, k]); j = n * 6 // 10 + np.argmin(L[n * 6 // 10:, k]); x = np.linspace(i, j, 32); out.append(np.stack([np.interp(x, np.arange(n), st[:, k, c]) for c in range(3)], -1))
    p = np.median(np.array(out), 0); sv = np.linspace(-1, 1, 32)[:, None]; p = p + (edge - p) * .8 * np.clip((np.abs(sv) - .7) / .2, 0, 1); return np.repeat(p[:, None], 512, 1)
frame = {}
for a in m.A:
    I = m.art(a); HW = json.load(open(f'{H}/measured/{a}.json'))['px']['HW']; E = F[a]; M = json.load(open(f'{H}/measured/{a}.json'))['px']; atlas = np.zeros((512, 512, 3))
    # lens
    ls = []
    for e in E:
        u = np.linspace(-1, 1, 320); X, Y = np.meshgrid(u, u); k = 3.6; L = np.stack([map_coordinates(I[..., c], [e['cy'] + Y * (e['ry'] - k), e['cx'] + X * (e['rx'] - k)], order=1) for c in range(3)], -1)
        r = np.hypot(X, Y); w = np.repeat((r < .93)[..., None], 3, 2).astype(float); L2 = np.stack([median_filter(L[..., c], 21) for c in range(3)], -1); nb = np.stack([gaussian_filter(L2[..., c] * w[..., c], 9) for c in range(3)], -1) / np.maximum(1e-3, np.stack([gaussian_filter(w[..., c], 9) for c in range(3)], -1)); ls.append(nb)
    L = np.mean(ls, 0); r = np.hypot(X, Y); rim = np.clip((r - .91) / .08, 0, 1)[..., None]; L = L * (1 - .55 * rim); atlas[:320, :320] = L
    # rim: align every column to its own gold band, then smooth along the angle
    cols = []; golds = []
    for e in E:
        d = np.arange(-9, 9.01, .1); n = 512; st = m.strip(I, e['cx'], e['cy'], e['rx'], e['ry'], d, n); Lm = st @ [.3, .59, .11]; c = np.full((32, n, 3), np.nan); g = np.zeros(n)
        for k in range(n):
            q = Lm[:, k]; i0 = np.argmax(q > 105)
            if i0 < 5 or q[max(0, i0 - 25):i0].min() > 95: continue
            j = i0 + 15 + np.argmin(q[i0 + 15:i0 + 72]); w = (j - i0) * .1
            if not 2.6 < w < 7: continue
            x = np.linspace(j + 1, i0 - 6, 32); c[:, k] = np.stack([np.interp(x, np.arange(len(d)), st[:, k, ch]) for ch in range(3)], -1); g[k] = w + 1.0
        th = np.linspace(0, 360, n, endpoint=False); bad = (np.abs(th - 90) < 16) | (np.abs(th - 270) < 16); c[:, bad] = np.nan; g[bad] = 0; golds.append(np.median(g[g > 0])); cols.append(c)
    with np.errstate(all='ignore'): C = np.nanmean(np.array(cols), 0)
    ok = np.isfinite(C).all((0, 2)).astype(float); gi = np.where(ok > 0)[0]; xs = np.concatenate([gi - n, gi, gi + n])
    for y in range(32):
        for c_ in range(3): C[y, :, c_] = np.interp(np.arange(n), xs, np.tile(C[y, gi, c_], 3))
    C = gaussian_filter1d(C, 10, axis=1, mode='wrap')
    edge = C[:4].mean(1).min(0) * .85; sv = np.linspace(-1, 1, 32)[:, None, None]; C = C + (edge - C) * .6 * np.clip((-sv - .72) / .2, 0, 1); atlas[328:360] = C
    wt = float(np.mean(golds)) / HW; du = (E[1]['cx'] - E[0]['cx']) / 2 / HW; mid = (E[1]['cx'] + E[0]['cx']) / 2; cy = (E[0]['cy'] + E[1]['cy']) / 2; rx = (E[0]['rx'] + E[1]['rx']) / 2 / HW; ry = (E[0]['ry'] + E[1]['ry']) / 2 / HW
    pk, en, th = B[a]; x1 = du - rx
    # bridge strip along y = en + (pk - en) * (1 - (x / x1)^2)
    u = np.linspace(-1, 1, 512); xc = u * x1; yc = en + (pk - en) * (1 - u ** 2); sl = np.gradient(yc, xc); nn = np.stack([sl, -np.ones_like(sl)], 1); nn /= np.linalg.norm(nn, axis=1)[:, None]; v = np.linspace(.5, -.5, 32) * th
    Xp = mid + (xc[None] + v[:, None] * nn[None, :, 0]) * HW; Yp = cy + (yc[None] + v[:, None] * nn[None, :, 1]) * HW; br = np.stack([map_coordinates(I[..., c], [Yp, Xp], order=1) for c in range(3)], -1)
    atlas[368:400] = oned(br[:, np.abs(u) < .6], edge)
    # stub strip (both sides averaged), rim -> end
    sy, sth, sl_ = S[a]; st = []
    for e, sg_ in ((E[0], -1), (E[1], 1)):
        t = np.linspace(.012, sl_, 128); v = np.linspace(-.5, .5, 32) * sth; Xp = e['cx'] + sg_ * (e['rx'] + t[None] * HW) + 0 * v[:, None]; Yp = e['cy'] + (sy + v[:, None]) * HW + 0 * t[None]; st.append(np.stack([map_coordinates(I[..., c], [Yp, Xp], order=1) for c in range(3)], -1))
    atlas[408:440] = oned(np.concatenate([q[:, 24:84] for q in st], 1), edge)
    for y0, y1 in ((328, 360), (368, 400), (408, 440)):  # bleed
        atlas[y0 - 4:y0] = atlas[y0]; atlas[y1:y1 + 4] = atlas[y1 - 1]
    atlas[448:] = edge
    Image.fromarray(np.clip(atlas, 0, 255).astype('uint8')).save(f'{OUT}{a}.jpg', quality=93, subsampling=0)
    frame[a] = dict(cu=round((mid - M['cx']) / HW, 5), cdy=round((cy - M['eyeY']) / HW, 5), du=round(du, 5), rx=round(rx, 5), ry=round(ry, 5), tube=round(wt, 5), bridge=dict(peak=pk, end=en, thick=th, joint=JOINT[a], block=.0175 if a in ('sheep', 'fox') else .019), stub=dict(dy=sy, thick=sth, len=sl_, **({'cap': .024} if a == 'wolf' else {})), edge=[int(x) for x in edge])
    print(a, frame[a])
json.dump(frame, open(WEB + 'lib/animal3d/v3/frame.json', 'w'), indent=1)
