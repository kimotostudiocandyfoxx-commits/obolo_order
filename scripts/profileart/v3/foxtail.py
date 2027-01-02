# Bushy tails built new: the fox's fan, and the wolf's tail (the one on the first wolf bodies is only the half that stood out of the robe).
# The fox's tail fan: closed, slightly flattened bushy tails on curved centre lines. Shape (half width along the length) and painting = the single tail of the first fox body, seen from behind (orthographic picture, 3 x 1397 px per unit);
# positions = the blue tips and bellies in the original front picture (a3d-refs/fox-front.jpg, model units). Called by graft.py: run(body, picture, out, 3 | 5 | 6)
import io, numpy as np; from lib import *; from scipy.ndimage import map_coordinates, gaussian_filter
# picture: px per unit, picture centre row / art feet row, tail middle x, top y, length; half widths WW at WT; the donor positions TD of the tail's own t = 0, .7, 1 (fox: the blue tip takes only the last third, as in the original front)
P = {'fox': dict(ppu=1397, row=1090, feet=1469, xc=.001, top=.450, len=.329, wt=[0, .06, .155, .316, .477, .64, .78, .87, .94, 1], ww=[.004, .014, .029, .062, .076, .075, .051, .028, .011, .0005], td=[0, .58, .84]),
     'wolf': dict(ppu=1394, row=1120, feet=1471, xc=0, top=.436, len=.354, wt=[0, .06, .155, .316, .477, .64, .8, .9, .96, 1], ww=[.006, .020, .040, .060, .069, .067, .050, .030, .015, .002], td=[0, .68, .97])}
# root, control point, tip per tail (right side; mirrored)
T3 = {'low': ((.03, .35, -.125), (.235, .215, -.215), (.271, .437, -.215)), 'mid': ((.03, .38, -.125), (.262, .405, -.20), (.227, .583, -.205)), 'top': ((.02, .41, -.12), (.205, .50, -.185), (.163, .642, -.19)), 'one': ((.03, .36, -.125), (.262, .29, -.21), (.262, .51, -.21)), 'back': ((0, .36, -.125), (0, .22, -.26), (0, .33, -.37)), 'wolf': ((.055, .372, -.065), (.315, .385, -.2), (.272, .10, -.235))}
USE = {6: ['low', 'mid', 'top'], 5: ['low', 'mid'], 3: ['one']}
def run(b, pic, out, n, kind='fox'):
    q_ = P[kind]; PPU, XC, TOP, LEN, WT, WW = q_['ppu'] * 3, q_['xc'], q_['top'], q_['len'], q_['wt'], q_['ww']
    im = np.asarray(Image.open(pic).convert('RGB')).astype(float); H, W = im.shape[:2]; cy = (q_['feet'] - q_['row']) / q_['ppu']; px = lambda x: W / 2 + (x - XC) * PPU; py = lambda y: H / 2 - (y - cy) * PPU
    TW, TH_ = 448, 160; t = (np.arange(TW) + .5) / TW; u = ((np.arange(TH_) + .5) / TH_ * 2 - 1) * .93; w = np.interp(t, WT, WW); X = px(u[:, None] * w[None]); td = np.interp(t, [0, .70, 1], q_['td']); w = np.interp(td, WT, WW); X = px(u[:, None] * w[None]); X = px((u[:, None] * (1 - .55 * np.clip((t - .72) / .28, 0, 1)[None])) * w[None]) if kind == 'fox' else X; Y = py(TOP - td * LEN)[None] + 0 * X;  # (fox: towards the tip only the middle of the painted tip: its ink outline would become a dark line down the side)
   
    tex = np.stack([map_coordinates(im[..., c], [Y, X], order=1) for c in range(3)], -1)
    if kind == 'fox':
        rg = np.random.default_rng(7); n_ = gaussian_filter(rg.normal(size=(TH_, TW)), (1.1, 16)); n_ /= n_.std(); edge_ = np.abs(u)[:, None] / .93; k_ = np.clip(.16 * np.clip((.62 - t) / .62, 0, 1)[None] + .17 * np.clip((edge_ - .62) / .38, 0, 1) ** 1.3 * (1 - .4 * t[None]) + .022 * n_, 0, .4)[..., None]; tex = tex * (1 - k_) + np.array([176, 168, 196.]) * k_ * (tex / 255) ** .5
    base = Image.open(io.BytesIO(b['img'])).convert('RGB'); SH = 192; TH = base.size[1] + SH; at = Image.new('RGB', (1024, TH), (255, 250, 240)); at.paste(base, (0, 0)); ti = Image.fromarray(np.clip(tex, 0, 255).astype('uint8')); at.paste(ti.resize((TW + 16, TH_ + 16)), (8, base.size[1] + 8)); at.paste(ti, (16, base.size[1] + 16))
    tails = [(1, T3['wolf'])] if kind == 'wolf' else [(s, T3[k]) for k in USE[n] for s in (1, -1)] + ([(1, T3['back'])] if n in (3, 5) else []); BU = b['U'].copy(); BU[:, 1] *= base.size[1] / TH; AP, AN, AU, AI, parts = [b['P']], [b['N']], [BU], [b['I']], []; o = v0 = len(b['P']); rng = np.random.default_rng(3); NR, NS = 20, 12
    for s, (p0, p1, p2) in tails:
        m = np.array([s, 1, 1]); p0, p1, p2 = (np.array(q) * m for q in (p0, p1, p2)); V, N, U = [], [], []; cen = lambda q: (1 - q) ** 2 * p0 + 2 * q * (1 - q) * p1 + q * q * p2; L = np.linalg.norm(np.diff([cen(q) for q in np.linspace(0, 1, 40)], axis=0), axis=1).sum(); k = L / LEN
        for i in range(NR + 1):
            q = (i / NR) ** .9; c = cen(q); T = cen(min(1, q + .01)) - cen(max(0, q - .01)); T /= np.linalg.norm(T); ref = np.array([0, 0, 1.]) if abs(p2[0]) > .01 else np.array([1., 0, 0]); S = np.cross(ref, T); S /= np.linalg.norm(S); D = np.cross(T, S); S, D = (S, D) if abs(p2[0]) > .01 else (D, S); r = np.interp(max(q, .12), WT, WW) * min(1.12, k) * 1.02
            for j in range(NS + 1):
                a = j / NS * 2 * np.pi; jag = 1 + (.06 if (i + j) % 2 else -.03) * (0 < i < .8 * NR) * abs(np.cos(a)); d = S * np.cos(a) * r * jag + D * np.sin(a) * r * .62; V.append(c + d); nn = S * np.cos(a) * .62 + D * np.sin(a); N.append(nn / np.linalg.norm(nn)); U.append([(16 + 1 + q * (TW - 2)) / 1024, (base.size[1] + 16 + TH_ / 2 + np.cos(a) * (TH_ / 2 - 1.5)) / TH])
        F = []
        for i in range(NR):
            for j in range(NS): a = i * (NS + 1) + j; F += [[a, a + NS + 1, a + 1], [a + 1, a + NS + 1, a + NS + 2]]
        V = np.array(V); F = np.array(F); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); F = F if (fn * np.array(N)[F[:, 0]]).sum() > 0 else F[:, [0, 2, 1]]; AP.append(V); AN.append(np.array(N)); AU.append(np.array(U)); AI.append(F + o); o += len(V); parts.append([o, p0.tolist(), p2.tolist()])
    buf = io.BytesIO(); at.save(buf, 'JPEG', quality=88, subsampling=1, optimize=True); write(out, np.vstack(AP), np.vstack(AN), np.vstack(AU), np.vstack(AI), buf.getvalue(), extras=dict(graft=dict(v0=v0, parts=parts))); print(kind, n, 'tails, tris', len(np.vstack(AI)))
