"""Build the voice banks for /lab/voicebank (client 2026-12-14: chat read aloud in the member's own voice at ¥0).

From design/style-ac/voice/bank-src (takes made by scripts/voicebank/run.mjs and fish.mjs):
  eleven-<voice>: cut by ElevenLabs character timestamps (exact).
  rec-<voice>:    the same ElevenLabs carrier takes cut by OUR segmenter only (no timestamps) — this is the free,
                  recorded-reading route: a member reads the carriers aloud, we know the text, we find the morae.
                  Its boundaries are scored against the timestamps.
  fish-<voice>:   Fish takes (reference sent inline), cut by our segmenter.
Each bank = one mono MP3 (24 kHz, 48 kbit/s) of the units with gaps + an index JSON of where each mora is.
"""
import json, os, subprocess, sys
import numpy as np

SRC = sys.argv[1]
OUT = sys.argv[2]
SR = 24000
SMALL = 'ゃゅょぁぃぅぇぉ'
os.makedirs(OUT, exist_ok=True)


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def morae_with_chars(text):
    out = []  # (mora, [char indices])
    for i, c in enumerate(text):
        if c in SMALL and out and out[-1][0] not in ('、', '。', ' ', 'ー', 'っ'):
            out[-1] = (out[-1][0] + c, out[-1][1] + [i])
        else:
            out.append((c, [i]))
    return out


def is_kana(m):
    return all('ぁ' <= c <= 'ゔ' for c in m) and m not in ('っ',)


def trim(x, s, e):
    """tighten a unit to where there is voice, keep a few ms of air"""
    seg = x[s:e]
    if len(seg) < 10:
        return s, e
    env = np.convolve(np.abs(seg), np.ones(96) / 96, mode='same')
    thr = max(env.max() * 0.06, 1e-4)
    idx = np.where(env > thr)[0]
    if not len(idx):
        return s, e
    return s + max(0, idx[0] - 72), s + min(len(seg), idx[-1] + 144)


def novelty(x):
    hop, win = 120, 480  # 5 ms hop
    n = 1 + max(0, (len(x) - win) // hop)
    w = np.hanning(win)
    frames = np.stack([x[i * hop:i * hop + win] * w for i in range(n)]) if n > 0 else np.zeros((1, win))
    spec = np.log1p(np.abs(np.fft.rfft(frames, axis=1)) * 10)
    flux = np.maximum(0, np.diff(spec, axis=0)).sum(axis=1)
    flux = np.concatenate([[0], flux])
    energy = np.sqrt((frames ** 2).mean(axis=1))
    # an energy dip between syllables is a boundary too
    dip = np.maximum(0, np.convolve(energy, np.ones(9) / 9, mode='same') - energy)
    nov = flux / (flux.max() + 1e-9) + 0.6 * dip / (dip.max() + 1e-9)
    return nov, energy, hop


def segment(x, k, approx=None):
    """k mora starts in x: dynamic programming over onset strength with a minimum spacing and a smooth tempo"""
    nov, energy, hop = novelty(x)
    voiced = np.where(energy > energy.max() * 0.05)[0]
    if not len(voiced):
        return None
    a, b = voiced[0], voiced[-1]
    T = b - a + 1
    if k <= 0 or T < k * 8:
        return None
    nv = nov[a:b + 1]
    mean = T / k
    INF = -1e18
    # best[i][t]: i-th start at frame t
    best = np.full((k, T), INF)
    back = np.zeros((k, T), dtype=np.int64)
    best[0, 0] = nv[0] + 1.0
    for t in range(1, min(T, int(mean))):
        best[0, t] = nv[t] - 0.02 * t
    minsp, maxsp = max(8, int(mean * 0.35)), int(mean * 2.6) + 1
    for i in range(1, k):
        prev = best[i - 1]
        for t in range(i * minsp, T):
            lo, hi = max(0, t - maxsp), t - minsp
            if hi < lo:
                continue
            cand = prev[lo:hi + 1] - 0.15 * np.abs((t - np.arange(lo, hi + 1)) - mean) / mean
            j = int(np.argmax(cand))
            best[i, t] = cand[j] + nv[t]
            back[i, t] = lo + j
    # the last start leaves room for a mora
    tail = np.arange(T)
    score = best[k - 1] - 0.3 * np.abs((T - tail) - mean) / mean
    t = int(np.argmax(score))
    starts = [t]
    for i in range(k - 1, 0, -1):
        t = int(back[i, t])
        starts.append(t)
    starts = starts[::-1]
    return [(a + s) * hop for s in starts], (b + 1) * hop


def units_from_alignment(x, text, al, src):
    chars, st, en = al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds']
    joined = ''.join(chars)
    if joined != text:
        text = joined
    ms = morae_with_chars(text)
    out = []
    for j, (m, ci) in enumerate(ms):
        if not is_kana(m):
            continue
        s = int(st[ci[0]] * SR)
        e = int(en[ci[-1]] * SR)
        # next voiced mora start bounds the tail
        nxt = None
        for m2, c2 in ms[j + 1:]:
            if m2 not in (' ',):
                nxt = int(st[c2[0]] * SR)
                break
        s = max(0, s - int(0.012 * SR))
        e = min(len(x), e + int(0.03 * SR)) if nxt is None else min(e + int(0.03 * SR), nxt + int(0.012 * SR))
        s, e = trim(x, s, e)
        d = (e - s) / SR
        if 0.045 <= d <= 0.45:
            out.append((m, x[s:e], src, s / SR))
    return out


def units_from_segmenter(x, text, src):
    ms = [m for m, _ in morae_with_chars(text.replace(' ', '')) if is_kana(m) or m in ('っ', 'ー')]
    # っ is silence and ー extends the vowel: neither starts a new unit
    targets = [m for m in ms if is_kana(m)]
    # pauses at 、 split the take: segment each part separately
    parts, cur = [], []
    for m, _ in morae_with_chars(text.replace(' ', '')):
        if m in ('、', '。'):
            if cur:
                parts.append(cur)
            cur = []
        elif is_kana(m):
            cur.append(m)
    if cur:
        parts.append(cur)
    nov, energy, hop = novelty(x)
    # find voiced islands, in order; match them to parts
    env = np.convolve(energy, np.ones(15) / 15, mode='same')
    on = env > env.max() * 0.06
    islands, i = [], 0
    while i < len(on):
        if on[i]:
            j = i
            while j < len(on) and (on[j] or (j + 30 < len(on) and on[j:j + 30].any())):
                j += 1
            islands.append((i * hop, j * hop))
            i = j
        else:
            i += 1
    out = []
    if len(islands) != len(parts):
        # fall back: treat the whole take as one run
        islands = [(islands[0][0], islands[-1][1])] if islands else []
        parts = [targets]
    for (s0, e0), part in zip(islands, parts):
        r = segment(x[s0:e0], len(part))
        if not r:
            continue
        starts, end = r
        bounds = [s0 + s for s in starts] + [s0 + end]
        for k, m in enumerate(part):
            s, e = bounds[k], bounds[k + 1] + int(0.012 * SR)
            s = max(0, s - int(0.01 * SR))
            s, e = trim(x, s, min(e, len(x)))
            d = (e - s) / SR
            if 0.045 <= d <= 0.45:
                out.append((m, x[s:e], src, s / SR))
    return out


def pack(name, label, units, per=3):
    bymora = {}
    for m, seg, src, _ in units:
        bymora.setdefault(m, []).append((seg, src))
    gap = np.zeros(int(0.08 * SR), dtype=np.float32)
    pcm, index, pos = [gap], {}, len(gap)
    for m, lst in sorted(bymora.items()):
        # keep a mix of carrier and frame takes
        c = [u for u in lst if u[1] == 'c'][:per - 1]
        f = [u for u in lst if u[1] == 'f'][:1]
        for seg, src in (c + f) or lst[:per]:
            seg = seg / (np.abs(seg).max() + 1e-6) * 0.7
            fade = min(len(seg) // 4, int(0.004 * SR))
            seg = seg.copy()
            seg[:fade] *= np.linspace(0, 1, fade)
            seg[-fade:] *= np.linspace(1, 0, fade)
            index.setdefault(m, []).append({'s': round(pos / SR, 4), 'd': round(len(seg) / SR, 4), 'src': src})
            pcm += [seg.astype(np.float32), gap]
            pos += len(seg) + len(gap)
    allpcm = np.concatenate(pcm)
    wavp = f'{OUT}/{name}.f32'
    allpcm.astype(np.float32).tofile(wavp)
    mp3 = f'{OUT}/{name}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', wavp, '-c:a', 'libmp3lame', '-b:a', '48k', mp3], check=True)
    os.remove(wavp)
    # encoder delay check: decode and line up with the source
    back = load(mp3)
    n = min(len(back), SR * 3)
    cc = np.correlate(back[:n], allpcm[:n], mode='full')
    lag = int(np.argmax(cc)) - (n - 1)
    if lag:
        for lst in index.values():
            for u in lst:
                u['s'] = round(u['s'] + lag / SR, 4)
    idx = {'id': name, 'label': label, 'audio': f'{name}.mp3', 'sr': SR, 'units': index, 'lagSamples': lag}
    json.dump(idx, open(f'{OUT}/{name}.json', 'w'), ensure_ascii=False)
    return {'id': name, 'label': label, 'morae': len(index), 'units': sum(len(v) for v in index.values()), 'kb': round(os.path.getsize(mp3) / 1024), 'secs': round(len(allpcm) / SR, 1)}


meta = json.load(open(f'{SRC}/bank-src.json'))
report = {'banks': [], 'segmenter': {}}
for v in meta['voices']:
    if 'error' in v:
        continue
    vid = v['id']
    al_units, rec_units, errs = [], [], []
    for kind, takes in (('f', v['frames']), ('c', v['carriers'])):
        for tk in takes:
            x = load(f"{SRC}/{tk['file']}")
            al = tk['alignment']
            al_units += units_from_alignment(x, tk['text'], al, kind)
            if kind == 'c':
                ru = units_from_segmenter(x, tk['text'], kind)
                rec_units += ru
                # score: each segmenter start vs the timestamp start of the same mora (in order)
                ref = [(m, s) for m, _, _, s in units_from_alignment(x, tk['text'], al, kind)]
                for (m1, _, _, s1), (m2, s2) in zip(ru, ref):
                    if m1 == m2:
                        errs.append(abs(s1 - s2) * 1000)
            else:
                rec_units += units_from_segmenter(x, tk['text'], kind)
    label = 'KIMORIN' if vid == 'kimorin' else 'バティ'
    report['banks'].append(pack(f'eleven-{vid}', f'{label}（ElevenLabs 声のコピー・時刻つき）', al_units))
    report['banks'].append(pack(f'rec-{vid}', f'{label}（読み上げを自前で切り分け）', rec_units))
    if errs:
        e = np.array(errs)
        report['segmenter'][vid] = {'n': int(len(e)), 'medianMs': round(float(np.median(e)), 1), 'p90Ms': round(float(np.percentile(e, 90)), 1), 'within30ms': round(float((e <= 30).mean()), 3)}
for v in (meta.get('fish') or {}).get('voices', []):
    if v.get('error') and not v.get('carriers'):
        continue
    vid = v['id']
    units = []
    for kind, takes in (('f', v.get('frames', [])), ('c', v.get('carriers', []))):
        for tk in takes:
            p = f"{SRC}/{tk['file']}"
            if os.path.exists(p):
                units += units_from_segmenter(load(p), tk['text'], kind)
    if units:
        label = 'KIMORIN' if vid == 'kimorin' else 'バティ'
        report['banks'].append(pack(f'fish-{vid}', f'{label}（Fish・見本を毎回送る）', units))
json.dump({'banks': [{'id': b['id'], 'label': b['label']} for b in report['banks']]}, open(f'{OUT}/index.json', 'w'), ensure_ascii=False)
print(json.dumps(report, ensure_ascii=False, indent=1))
