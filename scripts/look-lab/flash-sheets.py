#!/usr/bin/env python3
"""
Flash tuning (client 2026-12-01): the comparison sheets of design/look-lab/flash/ (scripts/look-lab/flash-queue.mjs →
flash-tuning.mjs), and the LOCAL skin filter tried as a free post-step.

  python3 scripts/look-lab/flash-sheets.py [best-variant]   → design/refs/2026-12-01-flash-tuning/<sample>.jpg, 00-overview.jpg

Every picture is cut with the background-removal model's mask the runner kept (design/look-lab/flash/masks, half size)
through scripts/lib/keying.py (model-first, like the app) and stood on the Moon bowl; a zoomed face crop below each row.

The local filter (skin_filter): on the cut figure only —
  1. the face is found (OpenCV YuNet, a 230 KB face detector; FLASH_YUNET or downloaded once into the temp folder),
  2. a skin colour model is measured on the cheeks/forehead (Lab mean + covariance) and every figure pixel close to it is
     skin (soft), so the costume keeps its texture,
  3. eyes, brows, the mouth line and every outline are protected (eye ellipses from the landmarks, a dilated edge map,
     dark pixels),
  4. inside that mask: an edge-preserving guided filter (the pores / photo grain go, the shading shapes stay) and a soft
     banding of the lightness toward 3–4 cel tones, blended in with a feathered mask.
"""
from __future__ import annotations

import importlib.util
import json
import os
import sys
import tempfile
import time
import urllib.request

import cv2
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'scripts', 'lib'))
import keying  # noqa: E402

_spec = importlib.util.spec_from_file_location('gs', os.path.join(ROOT, 'scripts', 'look-lab', 'gacha-sheets.py'))
gs = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gs)  # the bowl, the fonts, the cut clean-ups (fix_overunmix, despill_edge)

SRC = os.path.join(ROOT, 'design', 'look-lab', 'flash')
DST = os.path.join(ROOT, 'design', 'refs', '2026-12-01-flash-tuning')
Q = json.load(open(os.path.join(ROOT, 'design', 'look-lab', 'flash-queue.json')))
T = json.load(open(os.path.join(SRC, 'timings.json'))) if os.path.exists(os.path.join(SRC, 'timings.json')) else {'pulls': {}}
ARCH = {a['id']: a for p in gs.PLANETS.values() for a in p['archetypes']}
PALETTE = {c['id']: c for c in json.load(open(os.path.join(ROOT, 'design', 'look-lab', 'archetypes.json')))['palette']}
VJA = {'plain': 'いまの命令文', 'soft': '命令文A やわらか塗り肌', 'illust': '命令文B 「絵」を強調', 'airbrush': '命令文C エアブラシ肌'}
SAMPLES = ['boy', 'girl', 'man']
CACHE = os.path.join(tempfile.gettempdir(), 'flash-tuning-cache')
os.makedirs(CACHE, exist_ok=True)
os.makedirs(DST, exist_ok=True)
FILTER_TIMES: list[float] = []

# --- the face detector ---------------------------------------------------------------------------------------------
YUNET_URL = 'https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx'
_det = None


def detector():
    global _det
    if _det is None:
        p = os.environ.get('FLASH_YUNET') or os.path.join(tempfile.gettempdir(), 'yunet-2023mar.onnx')
        if not os.path.exists(p):
            urllib.request.urlretrieve(YUNET_URL, p)
        _det = cv2.FaceDetectorYN.create(p, '', (320, 320), 0.6, 0.3, 5000)
    return _det


def face(rgb):
    """the most confident face: (x, y, w, h, landmarks 5×2) in the picture's pixels, or None"""
    h, w = rgb.shape[:2]
    s = 960 / max(h, w)
    small = cv2.resize(rgb, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)
    d = detector()
    d.setInputSize((small.shape[1], small.shape[0]))
    _, faces = d.detect(cv2.cvtColor(small, cv2.COLOR_RGB2BGR))
    if faces is None or not len(faces):
        return None
    f = max(faces, key=lambda r: r[-1]) / s
    return f[0], f[1], f[2], f[3], f[4:14].reshape(5, 2)


# --- the local skin filter -------------------------------------------------------------------------------------------
def guided(I, p, r, eps):
    box = lambda x: cv2.boxFilter(x, -1, (2 * r + 1, 2 * r + 1))  # noqa: E731
    mI, mp = box(I), box(p)
    a = (box(I * p) - mI * mp) / (box(I * I) - mI * mI + eps)
    b = mp - a * mI
    return box(a) * I + box(b)


def skin_filter(rgba, strength=1.0, bands=0.50):
    """rgba: the cut figure (uint8). Returns (rgba, info). Only skin changes; eyes / brows / outlines are kept."""
    rgb = rgba[..., :3]
    alpha = rgba[..., 3].astype(np.float32) / 255
    f = face(rgb)
    if f is None:
        return rgba, {'face': False}
    x, y, w, h, lm = f
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    H, W = alpha.shape
    # the skin sample: cheeks + forehead (between the eyes and the mouth, beside the nose; above the brows)
    (rex, rey), (lex, ley), (nx, ny), (rmx, rmy), (lmx, lmy) = lm
    ed = np.hypot(lex - rex, ley - rey)
    samp = np.zeros((H, W), np.uint8)
    for cx, cy in ((rex, (rey + rmy) / 2), (lex, (ley + lmy) / 2)):
        cv2.circle(samp, (int(cx), int(cy + ed * 0.05)), max(2, int(ed * 0.18)), 1, -1)
    cv2.circle(samp, (int((rex + lex) / 2), int(min(rey, ley) - ed * 0.55)), max(2, int(ed * 0.15)), 1, -1)
    px = lab[(samp > 0) & (alpha > 0.9)]
    if len(px) < 30:
        return rgba, {'face': True, 'skin': 0}
    mu = np.median(px, 0)
    cov = np.cov((px - mu).T) + np.diag([60.0, 6.0, 6.0])
    ic = np.linalg.inv(cov)
    d = lab - mu
    md = np.einsum('...i,ij,...j->...', d, ic, d)
    skin = np.clip(1.0 - (np.sqrt(md) - 2.2) / 1.6, 0, 1) * (alpha > 0.6)
    # only around the person's skin: the head (box × 1.8) and what's connected to similar colour elsewhere (hands, neck)
    head = np.zeros((H, W), np.float32)
    cv2.ellipse(head, (int(x + w / 2), int(y + h / 2)), (int(w * 0.85), int(h * 1.0)), 0, 0, 360, 1, -1)
    n, lbl, stats, _ = cv2.connectedComponentsWithStats((skin > 0.5).astype(np.uint8), 8)
    keep = np.zeros(n, bool)
    keep[np.unique(lbl[(head > 0) & (skin > 0.5)])] = True
    keep[[i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] < (w * h) * 0.6]] = True  # small pieces: hands, ears
    keep[0] = False
    region = keep[lbl] | (head > 0)
    m = skin * region
    # protect: eyes + brows (ellipses from the landmarks), the mouth line, outlines (edges), dark pixels
    prot = np.zeros((H, W), np.uint8)
    for ex, ey in ((rex, rey), (lex, ley)):
        cv2.ellipse(prot, (int(ex), int(ey - ed * 0.12)), (int(ed * 0.36), int(ed * 0.34)), 0, 0, 360, 1, -1)
    cv2.ellipse(prot, (int((rmx + lmx) / 2), int((rmy + lmy) / 2)), (int(ed * 0.42), int(ed * 0.14)), 0, 0, 360, 1, -1)
    L = lab[..., 0]
    g = cv2.GaussianBlur(L, (0, 0), 1.0)
    edges = cv2.Canny(g.astype(np.uint8), 40, 90)
    edges = cv2.dilate(edges, np.ones((3, 3), np.uint8), iterations=max(1, int(ed / 90)))
    prot = np.maximum(prot, edges > 0) | (L < 70)
    m = m * (1 - prot)
    m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), max(1.0, ed / 60)) * strength
    # smoothing: a guided filter per channel guided by lightness (pores / grain out, shading shapes kept)
    r = max(4, int(ed / 9))
    I = L / 255
    sm = np.stack([guided(I, lab[..., c] / 255, r, 6e-3) for c in range(3)], -1) * 255
    sm = guided(sm[..., 0] / 255, sm[..., 0] / 255, max(2, r // 2), 1.2e-2)[..., None] * np.array([255, 0, 0]) + sm * np.array([0, 1, 1])
    # cel banding of the lightness: a soft staircase (toward 4 tones) mixed in by `bands`
    Ls = sm[..., 0]
    lo, hi = np.percentile(Ls[m > 0.5], [3, 97]) if (m > 0.5).sum() > 50 else (60, 230)
    t = np.clip((Ls - lo) / max(1, hi - lo), 0, 1) * 3
    stair = (np.floor(t) + 0.5 * (1 + np.tanh((t - np.floor(t) - 0.5) * 6) / np.tanh(3))) / 3
    sm[..., 0] = Ls * (1 - bands) + (lo + stair * (hi - lo)) * bands
    out = lab * (1 - m[..., None]) + sm * m[..., None]
    res = rgba.copy()
    res[..., :3] = cv2.cvtColor(np.clip(out, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    return res, {'face': True, 'skin': float((m > 0.3).sum()) / max(1, (alpha > 0.5).sum())}


# --- the cut (model-first, like the app) -----------------------------------------------------------------------------
def src(pid):
    return os.path.join(SRC, pid + '.jpg')


def cut_full(pid):
    """the cut figure at the painting's size (RGBA uint8), cached; pid: '<item id>', '<item id>-klein' or '<item id>+local'"""
    cp = os.path.join(CACHE, pid + '.png')
    if os.path.exists(cp):
        return np.asarray(Image.open(cp).convert('RGBA'))
    base = pid[:-6] if pid.endswith('+local') else pid
    rgb = np.asarray(Image.open(src(base)).convert('RGB'))
    mp = os.path.join(SRC, 'masks', base + '.png')
    mask = None
    if os.path.exists(mp):
        mask = np.asarray(Image.open(mp).convert('L').resize((rgb.shape[1], rgb.shape[0]), Image.BILINEAR), np.float32)
    rgba, _ = keying.cut(rgb, mask=mask) if mask is not None else keying.cut(rgb)
    rgba = gs.fix_overunmix(rgb, rgba)
    rgba = gs.despill_edge(rgb, rgba)
    if pid.endswith('+local'):
        t0 = time.perf_counter()
        rgba, info = skin_filter(rgba)
        FILTER_TIMES.append(time.perf_counter() - t0)
        print(pid, info, f'{FILTER_TIMES[-1]:.2f} s')
    Image.fromarray(rgba, 'RGBA').save(cp)
    return rgba


_faces: dict[str, tuple] = {}


def face_box(pid):
    """the face box used for the zoomed crop (found on the plain cut, so every column crops alike when it moved little)"""
    if pid not in _faces:
        rgba = cut_full(pid)
        f = face(rgba[..., :3])
        _faces[pid] = (f[0], f[1], f[2], f[3]) if f is not None else None
    return _faces[pid]


def on_bowl(pid, w, h):
    out = gs.backdrop(w, h).convert('RGBA')
    if not os.path.exists(src(pid[:-6] if pid.endswith('+local') else pid)):
        ImageDraw.Draw(out).text((w // 2, h // 2), 'できなかった', font=gs.font(22), fill=(240, 120, 120), anchor='mm')
        return out.convert('RGB')
    rgba = cut_full(pid)
    box = keying.trim_box(rgba[..., 3], pad=4)
    fig = Image.fromarray(rgba, 'RGBA').crop(box)
    s = min(h * 0.86 / fig.height, w * 0.94 / fig.width)
    fig = fig.resize((max(1, int(fig.width * s)), max(1, int(fig.height * s))), Image.LANCZOS)
    out.alpha_composite(fig, ((w - fig.width) // 2, max(0, int(h * 0.97) - fig.height)))
    return out.convert('RGB')


def face_crop(pid, size):
    """the face zoomed: the cut on the bowl colour at full size, a square around the face"""
    if not os.path.exists(src(pid[:-6] if pid.endswith('+local') else pid)):
        return Image.new('RGB', (size, size), (30, 20, 30))
    rgba = cut_full(pid)
    fb = face_box(pid) or face_box(pid.replace('-klein', '').replace('+local', ''))
    H, W = rgba.shape[:2]
    if fb is None:
        x, y, w, h = W * 0.35, H * 0.08, W * 0.3, W * 0.3
    else:
        x, y, w, h = fb
    cx, cy, half = x + w / 2, y + h * 0.48, max(w, h) * 0.95
    bg = Image.new('RGBA', (W, H), (52, 46, 70, 255))
    bg.alpha_composite(Image.fromarray(rgba, 'RGBA'))
    return bg.crop((int(cx - half), int(cy - half), int(cx + half), int(cy + half))).convert('RGB').resize((size, size), Image.LANCZOS)


# --- the numbers -----------------------------------------------------------------------------------------------------
def numbers():
    """per variant: mean wall clock of a plain pull, of a pull with the klein pass, the ¥ of each (per 4-pull)"""
    out = {}
    for v in VJA:
        ps = [T['pulls'][k] for k in T['pulls'] if T['pulls'][k]['variant'] == v and T['pulls'][k]['pictures']]
        if not ps:
            continue
        out[v] = {
            'wall': np.mean([p['wallPlain'] for p in ps]), 'wallK': np.mean([p['wallKlein'] for p in ps]),
            'yen': np.mean([p['yen'] / len(p['pictures']) * 4 for p in ps]), 'kyen': np.mean([p['kleinYen'] / len(p['pictures']) * 4 for p in ps]),
            'klein': np.mean([g['kleinS'] for p in ps for g in p['pictures'] if g['kleinS']]),
            'paint': np.mean([g['paintS'] for p in ps for g in p['pictures']]),
        }
    allp = [p for p in T['pulls'].values() if p['pictures']]
    out['all'] = {
        'wall': np.mean([p['wallPlain'] for p in allp]), 'wallK': np.mean([p['wallKlein'] for p in allp]),
        'yen': np.mean([p['yen'] / len(p['pictures']) * 4 for p in allp]), 'kyen': np.mean([p['kleinYen'] / len(p['pictures']) * 4 for p in allp]),
        'klein': np.mean([g['kleinS'] for p in allp for g in p['pictures'] if g['kleinS']]),
        'kleincut': np.mean([g['kleinCutS'] for p in allp for g in p['pictures'] if g['kleinCutS']]),
        'paint': np.mean([g['paintS'] for p in allp for g in p['pictures']]),
        'cut': np.mean([g['cutS'] for p in allp for g in p['pictures'] if g['cutS']]),
        'total': sum(p['yen'] + p['kleinYen'] for p in allp),
    } if allp else {}
    return out


def pull_items(v, smp):
    return next(p for p in Q['pulls'] if p['variant'] == v and p['sample'] == smp)['items']


def label(item_id):
    aid, cid = item_id.split('-', 2)[2].rsplit('-', 1)
    return f"{ARCH[aid]['ja']}・{PALETTE[cid]['ja']}"


W = 1480


def sample_sheet(smp, best, cols=None, heads=None, out_name=None, title=None):
    """<sample>.jpg: Flash plain | best prompt | prompt + local filter | prompt + klein, per archetype, + face crops"""
    nb = numbers()
    a = nb.get('all', {})
    lt = (np.mean(FILTER_TIMES) if FILTER_TIMES else 0)
    s = gs.Sheet(W)
    s.text(title or f'Seedream 5.0 Flash の肌の調整 — {gs.SAMPLE_JA[smp]}', px=34, col=gs.GOLD,
           sub='同じ写真・同じ4種（好きな色あり・半リアル約6頭身）。左から：いまの命令文そのまま／肌の命令文を変えたもの／'
               'それにローカルの肌補正（無料・この機械で）／それに FLUX.2 klein 4B の肌だけ補正（Runware）。下の段は顔のアップ。')
    th = 120
    im = Image.new('RGB', (W, th + 12), gs.BG)
    im.paste(gs.photo_thumb(smp, th), (16, 0))
    d = ImageDraw.Draw(im)
    d.text((16 + th + 14, 10), 'もとの写真（架空の人物・合成）', font=gs.font(22), fill=gs.DIM)
    if a:
        d.text((16 + th + 14, 46), f"4枚1回：そのまま 約{a['wall']:.0f}秒・約{a['yen']:.1f}円 ／ ローカル補正 +約{lt:.1f}秒・0円 ／ "
               f"klein補正 +約{a['wallK'] - a['wall']:.0f}秒・+約{a['kyen']:.1f}円", font=gs.font(20), fill=gs.INK)
    s.add(im)
    cols = cols or [('plain', ''), (best, ''), (best, '+local'), (best, '-klein')]
    heads = heads or ['Flash そのまま', VJA[best], VJA[best].split(' ')[0] + '＋ローカル補正', VJA[best].split(' ')[0] + '＋klein補正']
    cw, ch, fc = 340, 452, 340
    gap = (W - 4 * cw) // 5
    im = Image.new('RGB', (W, 44), gs.BG)
    d = ImageDraw.Draw(im)
    for i, t in enumerate(heads):
        d.text((gap + i * (cw + gap) + cw // 2, 10), t, font=gs.font(24), fill=gs.GOLD, anchor='mt')
    s.add(im)
    for k in range(4):
        ids = [pull_items(v, smp)[k]['id'] + suf for v, suf in cols]
        s.text(label(pull_items('plain', smp)[k]['id']), px=24, pad=8)
        im = Image.new('RGB', (W, ch + fc + 18), gs.BG)
        for i, pid in enumerate(ids):
            x = gap + i * (cw + gap)
            im.paste(on_bowl(pid, cw, ch), (x, 0))
            im.paste(face_crop(pid, fc), (x, ch + 8))
        s.add(im)
    out = Image.new('RGB', (W, s.h), gs.BG)
    y = 0
    for p in s.parts:
        out.paste(p, (0, y))
        y += p.height
    name = out_name or f'{smp}.jpg'
    out.save(os.path.join(DST, name), quality=86, optimize=True, progressive=True)
    print(name, out.size)


def overview(best):
    """00-overview.jpg: every face, every option, the time / ¥ table"""
    nb = numbers()
    a = nb.get('all', {})
    lt = np.mean(FILTER_TIMES) if FILTER_TIMES else 0
    s = gs.Sheet(W)
    s.text('Seedream 5.0 Flash の肌 — まとめ（顔のアップ）', px=34, col=gs.GOLD,
           sub='3つの合成サンプル × 4種。命令文3案と、あと処理2案（ローカル補正・klein補正）。秒数は本番の pick4 と同じく4枚同時、切り抜き込み。')
    f = gs.font(20)
    rows = [('いまの命令文（Flash そのまま）', nb.get('plain'), 0, 0)]
    for v in ('soft', 'illust', 'airbrush'):
        rows.append((VJA[v], nb.get(v), 0, 0))
    im = Image.new('RGB', (W, 60 + 34 * (len(rows) + 3)), gs.BG)
    d = ImageDraw.Draw(im)
    cx = [24, 560, 820, 1080]
    for x, t in zip(cx, ['やり方', '4枚＋切り抜き', '1回（4枚）', '1枚の絵']):
        d.text((x, 12), t, font=f, fill=gs.DIM)
    yy = 46
    for name, n, _, _ in rows:
        if n:
            d.text((cx[0], yy), name, font=f, fill=gs.INK)
            d.text((cx[1], yy), f"約{n['wall']:.0f}秒", font=f, fill=gs.INK)
            d.text((cx[2], yy), f"約{n['yen']:.1f}円", font=f, fill=gs.INK)
            d.text((cx[3], yy), f"約{n['paint']:.0f}秒", font=f, fill=gs.INK)
        yy += 34
    if a:
        d.text((cx[0], yy), '＋ローカル補正（Python・この機械）', font=f, fill=gs.GOLD)
        d.text((cx[1], yy), f'+約{lt:.1f}秒', font=f, fill=gs.GOLD)
        d.text((cx[2], yy), '+0円', font=f, fill=gs.GOLD)
        yy += 34
        d.text((cx[0], yy), '＋klein 4B 補正（Runware）', font=f, fill=gs.GOLD)
        d.text((cx[1], yy), f"+約{a['wallK'] - a['wall']:.0f}秒", font=f, fill=gs.GOLD)
        d.text((cx[2], yy), f"+約{a['kyen']:.1f}円", font=f, fill=gs.GOLD)
        d.text((cx[3], yy), f"klein {a['klein']:.0f}秒＋切り抜き", font=f, fill=gs.GOLD)
    s.add(im)
    cols = [('plain', ''), ('soft', ''), ('illust', ''), ('airbrush', ''), (best, '+local'), (best, '-klein'), ('plain', '-klein')]
    heads = ['いまの命令文', 'A やわらか塗り', 'B 「絵」強調', 'C エアブラシ', f'{VJA[best].split(" ")[0]}＋ローカル', f'{VJA[best].split(" ")[0]}＋klein', 'いまの＋klein']
    fc = 196
    gap = (W - 7 * fc) // 8
    im = Image.new('RGB', (W, 40), gs.BG)
    d = ImageDraw.Draw(im)
    for i, t in enumerate(heads):
        d.text((gap + i * (fc + gap) + fc // 2, 8), t, font=gs.font(19), fill=gs.GOLD, anchor='mt')
    s.add(im)
    for smp in SAMPLES:
        s.text(gs.SAMPLE_JA[smp], px=22, pad=6, col=gs.DIM)
        for k in range(4):
            im = Image.new('RGB', (W, fc + 34), gs.BG)
            d = ImageDraw.Draw(im)
            for i, (v, suf) in enumerate(cols):
                im.paste(face_crop(pull_items(v, smp)[k]['id'] + suf, fc), (gap + i * (fc + gap), 0))
            d.text((gap, fc + 4), label(pull_items('plain', smp)[k]['id']), font=gs.font(18), fill=gs.INK)
            s.add(im)
    out = Image.new('RGB', (W, s.h), gs.BG)
    y = 0
    for p in s.parts:
        out.paste(p, (0, y))
        y += p.height
    out.save(os.path.join(DST, '00-overview.jpg'), quality=86, optimize=True, progressive=True)
    print('00-overview.jpg', out.size)


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'ab':
        # client 2026-12-01: prompt A + local filter vs prompt B + local filter
        for smp in ('boy', 'girl', 'man'):
            sample_sheet(smp, 'illust', cols=[('soft', ''), ('soft', '+local'), ('illust', ''), ('illust', '+local')],
                         heads=['命令文A', '命令文A＋ローカル補正', '命令文B', '命令文B＋ローカル補正'],
                         out_name=f'ab-{smp}.jpg', title=f'命令文A と 命令文B（それぞれローカル補正つき）— {gs.SAMPLE_JA[smp]}')
        sys.exit(0)
    if len(sys.argv) > 1 and sys.argv[1] == 'ac':
        # client 2026-12-01: prompt A + local filter vs prompt C (airbrush) + local filter
        for smp in ('boy', 'girl', 'man'):
            sample_sheet(smp, 'airbrush', cols=[('soft', ''), ('soft', '+local'), ('airbrush', ''), ('airbrush', '+local')],
                         heads=['命令文A', '命令文A＋ローカル補正', '命令文C', '命令文C＋ローカル補正'],
                         out_name=f'ac-{smp}.jpg', title=f'命令文A と 命令文C（それぞれローカル補正つき）— {gs.SAMPLE_JA[smp]}')
        sys.exit(0)
    best = sys.argv[1] if len(sys.argv) > 1 else 'illust'
    for smp in SAMPLES:  # the local filter first, so its time is known for the headers
        for it in pull_items(best, smp):
            cut_full(it['id'] + '+local')
    for smp in SAMPLES:
        sample_sheet(smp, best)
    overview(best)
    if FILTER_TIMES:
        print(f'local filter: {np.mean(FILTER_TIMES):.2f} s mean, {max(FILTER_TIMES):.2f} s max over {len(FILTER_TIMES)} pictures')
