# The fox's tail fan: closed, slightly flattened bushy tails on curved centre lines. Shape (half width along the length) and painting = the single tail of the first fox body, seen from behind (orthographic picture, 3 x 1397 px per unit);
# positions = the blue tips and bellies in the original front picture (a3d-refs/fox-front.jpg, model units). Called by graft.py: run(body, picture, out, 3 | 5 | 6)
import io, numpy as np; from lib import *; from scipy.ndimage import map_coordinates
PPU = 1397 * 3; XC, TOP, LEN = 0.001, .450, .329  # the tail in the picture: middle x, top y, length (model units)
WT = [0, .06, .155, .316, .477, .64, .8, .9, .96, 1]; WW = [.004, .014, .029, .062, .076, .078, .062, .040, .020, .002]
# root, control point, tip per tail (right side; mirrored)
T3 = {'low': ((.03, .35, -.125), (.235, .215, -.215), (.271, .437, -.215)), 'mid': ((.03, .38, -.125), (.262, .405, -.20), (.227, .583, -.205)), 'top': ((.02, .41, -.12), (.205, .50, -.185), (.163, .642, -.19)), 'one': ((.03, .36, -.125), (.262, .29, -.21), (.262, .51, -.21)), 'back': ((0, .36, -.125), (0, .22, -.26), (0, .33, -.37))}
USE = {6: ['low', 'mid', 'top'], 5: ['low', 'mid'], 3: ['one']}
def run(b, pic, out, n):
    im = np.asarray(Image.open(pic).convert('RGB')).astype(float); H, W = im.shape[:2]; cy = (1469 - 1090) / 1397; px = lambda x: W / 2 + (x - XC) * PPU; py = lambda y: H / 2 - (y - cy) * PPU
    TW, TH_ = 448, 160; t = (np.arange(TW) + .5) / TW; u = ((np.arange(TH_) + .5) / TH_ * 2 - 1) * .93; w = np.interp(t, WT, WW); X = px(u[:, None] * w[None]); Y = py(TOP - t * LEN)[None] + 0 * X; tex = np.stack([map_coordinates(im[..., c], [Y, X], order=1) for c in range(3)], -1)
    base = Image.open(io.BytesIO(b['img'])).convert('RGB'); SH = 192; TH = base.size[1] + SH; at = Image.new('RGB', (1024, TH), (255, 250, 240)); at.paste(base, (0, 0)); ti = Image.fromarray(np.clip(tex, 0, 255).astype('uint8')); at.paste(ti.resize((TW + 16, TH_ + 16)), (8, base.size[1] + 8)); at.paste(ti, (16, base.size[1] + 16))
    tails = [(s, T3[k]) for k in USE[n] for s in (1, -1)] + ([(1, T3['back'])] if n in (3, 5) else []); BU = b['U'].copy(); BU[:, 1] *= base.size[1] / TH; AP, AN, AU, AI, parts = [b['P']], [b['N']], [BU], [b['I']], []; o = v0 = len(b['P']); rng = np.random.default_rng(3); NR, NS = 16, 12
    for s, (p0, p1, p2) in tails:
        m = np.array([s, 1, 1]); p0, p1, p2 = (np.array(q) * m for q in (p0, p1, p2)); V, N, U = [], [], []; cen = lambda q: (1 - q) ** 2 * p0 + 2 * q * (1 - q) * p1 + q * q * p2; L = np.linalg.norm(np.diff([cen(q) for q in np.linspace(0, 1, 40)], axis=0), axis=1).sum(); k = L / LEN
        for i in range(NR + 1):
            q = (i / NR) ** .9; c = cen(q); T = cen(min(1, q + .01)) - cen(max(0, q - .01)); T /= np.linalg.norm(T); ref = np.array([0, 0, 1.]) if abs(p2[0]) > .01 else np.array([1., 0, 0]); S = np.cross(ref, T); S /= np.linalg.norm(S); D = np.cross(T, S); S, D = (S, D) if abs(p2[0]) > .01 else (D, S); r = np.interp(max(q, .12), WT, WW) * min(1.12, k) * 1.02
            for j in range(NS + 1):
                a = j / NS * 2 * np.pi; jag = 1 + (.06 if (i + j) % 2 else -.03) * (0 < i < NR) * abs(np.cos(a)); d = S * np.cos(a) * r * jag + D * np.sin(a) * r * .62; V.append(c + d); nn = S * np.cos(a) * .62 + D * np.sin(a); N.append(nn / np.linalg.norm(nn)); U.append([(16 + 1 + q * (TW - 2)) / 1024, (base.size[1] + 16 + TH_ / 2 + np.cos(a) * (TH_ / 2 - 1.5)) / TH])
        F = []
        for i in range(NR):
            for j in range(NS): a = i * (NS + 1) + j; F += [[a, a + NS + 1, a + 1], [a + 1, a + NS + 1, a + NS + 2]]
        V = np.array(V); F = np.array(F); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); F = F if (fn * np.array(N)[F[:, 0]]).sum() > 0 else F[:, [0, 2, 1]]; AP.append(V); AN.append(np.array(N)); AU.append(np.array(U)); AI.append(F + o); o += len(V); parts.append([o, p0.tolist(), p2.tolist()])
    buf = io.BytesIO(); at.save(buf, 'JPEG', quality=88, subsampling=1, optimize=True); write(out, np.vstack(AP), np.vstack(AN), np.vstack(AU), np.vstack(AI), buf.getvalue(), extras=dict(graft=dict(v0=v0, parts=parts))); print('fox', n, 'tails, tris', len(np.vstack(AI)))
