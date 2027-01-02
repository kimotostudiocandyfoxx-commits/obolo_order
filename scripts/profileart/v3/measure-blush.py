# Blush of the seven animals that have one, measured on the ORIGINAL: centre / radii from the 2D region map (profile-default/<a>.region.png, id 7), colour = the centre's colour, alpha along the radius = how far the colour has moved from the local surroundings
# (per direction, median). Writes the ellipse into public/animal3d-v3/marks/<a>.marks.json (profile bins = radius 0 .. 1.5).      python3 measure-blush.py
import json, os, numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, label
H = os.path.dirname(os.path.abspath(__file__)); W = H + '/../../../apps/web/public/'
for a in ['dog', 'cat', 'rabbit', 'hamster', 'koala', 'deer', 'sheep']:
    f = f'{W}animal3d-v3/marks/{a}.marks.json'; m = json.load(open(f)); im = Image.open(f'{W}profile-default/{a}.webp').convert('RGB'); I = np.stack([gaussian_filter(np.asarray(im).astype(float)[..., c], 1.5) for c in range(3)], -1)
    R = np.asarray(Image.open(f'{W}profile-default/{a}.region.png').convert('RGB'))[..., 0].astype(float); ids = np.maximum(0, np.round((R - 20) / 26)).astype(int)
    if ids.shape != I.shape[:2]: ids = np.asarray(Image.fromarray(ids.astype('uint8')).resize((I.shape[1], I.shape[0]), 0))
    HW, cx, ey = m['HW'], m['cx'], m['eyeY']; fit = []
    for s in (-1, 1):
        M = (ids == 7); M[:, :int(cx)] &= s < 0; M[:, int(cx):] &= s > 0; L, n = label(M); k = 1 + np.argmax(np.bincount(L.ravel())[1:]); ys, xs = np.where(L == k); x, y = xs.mean(), ys.mean(); rx, ry = 2 * xs.std(), 2 * ys.std(); c0 = I[int(y) - 4:int(y) + 5, int(x) - 4:int(x) + 5].mean((0, 1)); fit.append([x, y, rx, ry, c0])
    # both sides share one shape (mirrored): mean radii / offsets
    if a == 'dog': fit = [[x, y, 31, 25, c] for x, y, _, _, c in fit]  # its 2D region also covers the soft fringe into the brown fur
    du = np.mean([abs(q[0] - cx) for q in fit]) / HW; dy = np.mean([q[1] for q in fit]) - ey; rx = np.mean([q[2] for q in fit]); ry = np.mean([q[3] for q in fit]); P = []; C = np.mean([q[4] for q in fit], 0); bg = []
    for q in fit:
        t = np.linspace(0, 1.65, 34)[:, None]; th = np.linspace(0, 2 * np.pi, 72, endpoint=False)[None]; S = np.stack([map_coordinates(I[..., c], [q[1] + t * ry * np.sin(th), q[0] + t * rx * np.cos(th)], order=1) for c in range(3)], -1); B = S[30:].mean(0); d = q[4] - B; al = ((S - B) * d).sum(-1) / np.maximum(60, (d * d).sum(-1)); P.append(np.median(al, 1)); bg.append(np.median(B, 0))
    p = np.clip(np.mean(P, 0), 0, 1); p = np.minimum.accumulate(p); prof = [round(float(np.interp((i + .5) * .15, np.linspace(0, 1.65, 34), p)) * .97, 3) for i in range(10)]; prof[-1] = min(prof[-1], .02)
    i = 0
    for k in m['marks']:
        if not k['name'].startswith('blush'): continue
        s = -1 if k['name'].endswith('L') else 1; k['ellipse'] = dict(u=round(s * du, 4), dy=round(dy / HW, 4), rx=round(rx / HW, 4), ry=round(ry / HW, 4), peak=[int(round(v)) for v in C], profile=prof); k['bgRgb'] = [int(v) for v in np.mean(bg, 0)]; k['u'] = k['ellipse']['u']; k['dy'] = k['ellipse']['dy']; k['colour'] = k['ellipse']['peak']
        for o in ('px', 'bg', 'file', 'w', 'h'): k.pop(o, None)
        fn = f'{W}animal3d-v3/marks/{a}-{k["name"]}.png'; os.path.exists(fn) and os.remove(fn)
    json.dump(m, open(f, 'w'), indent=1); print(a, 'u', round(du, 4), 'dy', round(dy / HW, 4), 'r', round(rx), round(ry), 'colour', C.round(), 'fur', np.mean(bg, 0).round(), prof, [(round(q[0]), round(q[1])) for q in fit])
