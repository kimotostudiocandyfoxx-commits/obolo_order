"""Voice chat intelligibility lab (client 2026-12-14: 「はっきり」をもっと聞き取りやすく).

Renders the 5 sample chat lines in our own test voices (KIMORIN, Bati — ElevenLabs takes in bank-src, never a member)
in six ways, all at the chosen key (+1.5 semitones, formant kept: ffmpeg rubberband formant=preserved):
  cur  the lab's current 'clear' synth (mora units, 22 ms crossfades, generic falling contour, reverb, formant lift)
  v1   VCV joins: each mora cut from the previous vowel's middle to its own vowel's middle, picked by the previous
       vowel, joined only inside steady vowels (consonant transitions are real), units pitch-normalised
  v2   whole words: ~150 chat words recorded as words (bank-src/words), longest match, morae for the rest
  v3   Japanese pitch accent: per-mora high/low from OpenJTalk (pyopenjtalk, BSD/MIT) + phrase declination
  v4   clarity: ~5.5 morae/s, less reverb and formant lift, consonant onsets never crossfaded, gentle compression
  v5   v1 + v2 + v3 + v4
Writes intel/clips/<voice>-<line>-<variant>.mp3, intel/listen-<voice>.mp3 (per line cur → v1 … v5), intel/joins.json.
usage: python3 intel.py <bank-src dir> <out dir>
"""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import lfilter, fftconvolve

SRC = sys.argv[1] if len(sys.argv) > 2 and __name__ == '__main__' else os.environ.get('BANK_SRC', '')
OUT = sys.argv[2] if len(sys.argv) > 2 and __name__ == '__main__' else os.environ.get('BANK_OUT', '/tmp')
SR = 24000
KEY_ST = 1.5
SMALL = 'ゃゅょぁぃぅぇぉ'
rng = np.random.default_rng(7)


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def hira(s):
    return ''.join(chr(ord(c) - 0x60) if 0x30A1 <= ord(c) <= 0x30F6 else c for c in s)


ROWS = [('あかさたなはまやらわがざだばぱぁゃゎ', 'a'), ('いきしちにひみりぎじぢびぴぃ', 'i'), ('うくすつぬふむゆるぐずづぶぷぅゅゔ', 'u'),
        ('えけせてねへめれげぜでべぺぇ', 'e'), ('おこそとのほもよろをごぞどぼぽぉょ', 'o')]


def vowel(m):
    if m == 'ん':
        return 'n'
    for s, v in ROWS:
        if m[-1] in s:
            return v
    return 'a'


def is_kana(c):
    return 'ぁ' <= c <= 'ゔ'


def morae_chars(text):
    out = []
    for i, c in enumerate(text):
        if c in SMALL and out and is_kana(out[-1][0][0]):
            out[-1] = (out[-1][0] + c, out[-1][1] + [i])
        else:
            out.append((c, [i]))
    return out


def f0(seg):
    """median pitch by autocorrelation on voiced frames (Hz) or None"""
    win, hop = 960, 240
    vals = []
    for i in range(0, len(seg) - win, hop):
        fr = seg[i:i + win] * np.hanning(win)
        if np.sqrt((fr ** 2).mean()) < 0.01:
            continue
        sp = np.fft.rfft(fr, 2 * win)
        ac = np.fft.irfft(sp * np.conj(sp))[:win]
        lo, hi = SR // 600, SR // 90
        k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] > 0.35 * ac[0]:
            vals.append(SR / k)
    return float(np.median(vals)) if vals else None


def resample(seg, rate):
    """play faster by `rate` (pitch up, shorter)"""
    if abs(rate - 1) < 1e-3:
        return seg
    n = max(2, int(len(seg) / rate))
    return np.interp(np.arange(n) * rate, np.arange(len(seg)), seg).astype(np.float32)


# ---- the bank: takes with their mora timings
class Take:
    def __init__(self, path, text, al):
        self.x = load(path)
        chars, st, en = al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds']
        self.text = ''.join(chars)
        self.ms = []  # (mora, start, end, pause_before)
        pause = True
        for m, ci in morae_chars(self.text):
            if m in ('、', '。', '！', '？'):
                pause = True
                continue
            if m == ' ':
                continue
            if not is_kana(m[0]) and m not in ('ー',):
                pause = True
                continue
            self.ms.append([m, st[ci[0]], en[ci[-1]], pause])
            pause = False
        # vowel middles: the later part of a mora is its vowel
        self.vm = [s + 0.62 * (e - s) for _, s, e, _ in self.ms]


def build(vid, src=None):
    src = src or SRC
    if os.path.exists(f'{src}/stock.json'):
        # a stock voice (scripts/voicebank/stock.mjs): carriers, frames and word lines in one place
        v = next(v for v in json.load(open(f'{src}/stock.json'))['voices'] if v['id'] == vid)
        takes = [Take(f"{src}/{t['file']}", t['text'], t['alignment']) for t in v['frames'] + v['carriers']]
        wtakes = [(f"{src}/{t['file']}", t) for t in v['words']]
    else:
        v = next(v for v in json.load(open(f'{src}/bank-src.json'))['voices'] if v['id'] == vid)
        takes = [Take(f"{src}/{t['file']}", t['text'], t['alignment']) for t in v['frames'] + v['carriers']]
        wp = f'{src}/words/words.json'
        wv = next((w for w in json.load(open(wp))['voices'] if w['id'] == vid), None) if os.path.exists(wp) else None
        wtakes = [(f"{src}/words/{t['file']}", t) for t in (wv or {}).get('takes', [])]
    plain, vcv, tails = {}, {}, {}
    for tk in takes:
        x = tk.x
        for j, (m, s, e, pb) in enumerate(tk.ms):
            if m == 'ー' or m == 'っ':
                continue
            a, b = int((s - 0.012) * SR), int((e + 0.03) * SR)
            if 0.045 <= (b - a) / SR <= 0.45:
                plain.setdefault(m, []).append(x[max(0, a):b])
            prev = tk.ms[j - 1] if j > 0 and not pb else None
            if prev and prev[0] not in ('っ',):
                pv = vowel(prev[0]) if prev[0] != 'ー' else vowel(tk.ms[j - 2][0]) if j > 1 else 'a'
                a2, b2 = int(tk.vm[j - 1] * SR), int(tk.vm[j] * SR)
                if 0.04 <= (b2 - a2) / SR <= 0.5:
                    vcv.setdefault((pv, m), []).append(x[a2:b2])
            else:
                a2, b2 = int((s - 0.015) * SR), int(tk.vm[j] * SR)
                if 0.03 <= (b2 - a2) / SR <= 0.45:
                    vcv.setdefault(('#', m), []).append(x[max(0, a2):b2])
            nxt = tk.ms[j + 1] if j + 1 < len(tk.ms) else None
            if nxt is None or nxt[3]:
                a3, b3 = int(tk.vm[j] * SR), int((e + 0.06) * SR)
                if (b3 - a3) / SR >= 0.03:
                    tails.setdefault(vowel(m), []).append(x[a3:min(len(x), b3)])
    words = {}
    if True:
        for path, t in wtakes:
            tk = Take(path, t['text'], t['alignment'])
            # words are separated by 、 → each run between pauses is one word
            runs, cur = [], []
            for j, row in enumerate(tk.ms):
                if row[3] and cur:
                    runs.append(cur)
                    cur = []
                cur.append(j)
            if cur:
                runs.append(cur)
            for r in runs:
                w = ''.join(tk.ms[j][0] for j in r)
                a, b = int((tk.ms[r[0]][1] - 0.015) * SR), int((tk.ms[r[-1]][2] + 0.04) * SR)
                lastvm = int(tk.vm[r[-1]] * SR)
                words.setdefault(w, []).append((tk.x[max(0, a):b], lastvm - max(0, a)))
    allv = np.concatenate([l[0] for l in list(plain.values())[:40]])
    target = f0(allv) or 220.0
    return {'plain': plain, 'vcv': vcv, 'tails': tails, 'words': words, 'f0': target}


# ---- text plan
def tokens(kana):
    """kana (hiragana) → list of ('m', mora) / ('long',) / ('stop',) / ('pause', ms, end)"""
    out = []
    for m, _ in morae_chars(kana):
        if m == 'っ':
            out.append(('stop',))
        elif m in ('ー', '〜'):
            out.append(('long',))
        elif is_kana(m[0]):
            out.append(('m', m))
        elif m in '、,':
            out.append(('pause', 150, None))
        elif m in '。.':
            out.append(('pause', 280, 'statement'))
        elif m in '？?':
            out.append(('pause', 280, 'question'))
        elif m in '！!':
            out.append(('pause', 260, 'exclaim'))
    if out and out[-1][0] != 'pause':
        out.append(('pause', 200, 'statement'))
    return out


def accent_hl(text):
    """per-mora 1 (high) / 0 (low) from OpenJTalk's full-context labels, or None"""
    try:
        import pyopenjtalk
        labs = pyopenjtalk.extract_fullcontext(text)
    except Exception:
        return None
    hl = []
    for lab in labs:
        p = lab.split('-')[1].split('+')[0]
        if p not in ('a', 'i', 'u', 'e', 'o', 'A', 'I', 'U', 'E', 'O', 'N', 'cl'):
            continue
        a2 = lab.split('/A:')[1].split('+')[1]
        f = lab.split('/F:')[1].split('#')[0]
        if a2 == 'xx' or 'xx' in f:
            hl.append(0)
            continue
        pos, typ = int(a2), int(f.split('_')[1])
        if typ == 0:
            hl.append(0 if pos == 1 else 1)
        elif typ == 1:
            hl.append(1 if pos == 1 else 0)
        else:
            hl.append(0 if pos == 1 else (1 if pos <= typ else 0))
    return hl


def reading(text):
    import pyopenjtalk
    return hira(pyopenjtalk.g2p(text, kana=True))


# ---- effects
def peaking(x, f, gain_db, q=1.1):
    if abs(gain_db) < 0.01:
        return x
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f / SR
    al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]
    a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return lfilter(np.array(b) / a[0], np.array(a) / a[0], x).astype(np.float32)


def chain(x, wet, formant, ratio):
    x = lfilter([1, -1], [1, -0.985], x).astype(np.float32)  # gentle high-pass
    x = peaking(x, 2500, formant)
    # compressor (RMS, 10 ms)
    env = np.sqrt(np.convolve(x ** 2, np.ones(240) / 240, 'same') + 1e-9)
    thr = 10 ** (-20 / 20) * env.max()
    gain = np.where(env > thr, (thr / env) ** (1 - 1 / ratio), 1.0)
    x = (x * gain).astype(np.float32)
    n = int(0.5 * SR)
    ir = rng.standard_normal(n).astype(np.float32) * (1 - np.arange(n) / n) ** 3
    ir /= np.abs(ir).sum() / 8
    y = x + wet * fftconvolve(x, ir)[:len(x)]
    return (y / (np.abs(y).max() + 1e-6) * 0.7).astype(np.float32)


# ---- synthesis
def cur(bank, kana, seed=1):
    """the lab's 'clear' synth, as in apps/web/lib/voicebank/synth.ts"""
    r = np.random.default_rng(seed)
    toks = tokens(kana)
    out = np.zeros(int(SR * 12), np.float32)
    t, phrase, ev, last = 0.03, [], [], 'a'
    X = 0.022

    def close(end):
        n = len(phrase)
        for i, k in enumerate(phrase):
            s = 0.8 - 2.2 * (i / (n - 1) if n > 1 else 0) + (0.5 if i == 0 else 0)
            if end == 'question' and i >= n - 2:
                s += 4.2 if i == n - 1 else 2
            if end == 'exclaim' and i == n - 1:
                s += 1.6
            s += (r.random() * 2 - 1) * 0.35
            ev[k][2] = 2 ** (s / 12)
        phrase.clear()
    for tk in toks:
        if tk[0] == 'pause':
            close(tk[2])
            t += tk[1] / 1000
            continue
        if tk[0] == 'stop':
            t += 0.06
            continue
        m = {'a': 'あ', 'i': 'い', 'u': 'う', 'e': 'え', 'o': 'お', 'n': 'ん'}[last] if tk[0] == 'long' else tk[1]
        lst = bank['plain'].get(m) or bank['plain'].get(m[0]) or []
        if not lst:
            continue
        u = lst[int(r.random() * min(3, len(lst)))]
        step = min(0.14, max(0.085, len(u) / SR / 1.12 * 0.86)) * (1 + (r.random() * 2 - 1) * 0.06)
        if tk[0] == 'long':
            step *= 1.15
        phrase.append(len(ev))
        ev.append([t, u, 1.0, step])
        t += step
        last = vowel(m)
    close(None)
    for t0, u, rate, step in ev:
        seg = resample(u, rate)
        ln = min(len(seg), int((step + X) * SR))
        seg = seg[:ln].copy()
        f = int(0.006 * SR)
        seg[:f] *= np.linspace(0, 1, f)
        xf = int(X * SR)
        seg[-xf:] *= np.linspace(1, 0, xf)
        a = int(t0 * SR)
        out[a:a + len(seg)] += seg
    return out[:int((t + 0.3) * SR)], {'wet': 0.1, 'formant': 2.5, 'ratio': 4, 'tempo': 1.0}


def build_segments(bank, kana, use_vcv, use_words, hl, onset_keep):
    """the line as segments: (audio, join_in, join_out, mora_index, pause_after_s, end)"""
    toks = tokens(kana)
    # mora list with pause info for accent mapping
    morae_idx = []
    segs = []
    tg = bank['f0']
    i = 0
    prev_v = None  # None = after a pause
    mi = 0  # mora counter (for accent: っ and ー count as morae too)
    def norm(seg):
        p = f0(seg)
        if not p:
            return seg, 1.0
        rt = np.clip(tg / p, 2 ** (-4 / 12), 2 ** (4 / 12))
        return seg, rt
    while i < len(toks):
        tk = toks[i]
        if tk[0] == 'pause':
            if segs and segs[-1][2] == 'vowel':
                tl = bank['tails'].get(prev_v or 'a') or []
                if tl:
                    s, rt = norm(tl[0])
                    segs.append([s, 'vowel', 'end', segs[-1][3], 0, None, rt])
            if segs:
                segs[-1][4] += tk[1] / 1000
                segs[-1][5] = tk[2]
            prev_v = None
            i += 1
            continue
        if tk[0] == 'stop':
            # a short closure: end the vowel here, the next mora starts from its onset
            if segs and segs[-1][2] == 'vowel':
                tl = bank['tails'].get(prev_v or 'a') or []
                if tl:
                    s, rt = norm(tl[0][: int(0.06 * SR)])
                    segs.append([s, 'vowel', 'end', mi, 0, None, rt])
            if segs:
                segs[-1][4] += 0.055
            prev_v = None
            mi += 1
            i += 1
            continue
        # whole words: longest match from here (2+ morae, or 1-mora particle right before a pause)
        if use_words and tk[0] == 'm':
            best = None
            for L in range(min(8, len(toks) - i), 0, -1):
                if any(toks[i + k][0] not in ('m', 'long', 'stop') for k in range(L)):
                    continue
                w = ''.join(toks[i + k][1] if toks[i + k][0] == 'm' else ('ー' if toks[i + k][0] == 'long' else 'っ') for k in range(L))
                if w in bank['words']:
                    nxt = toks[i + L][0] if i + L < len(toks) else 'pause'
                    if L >= 2 or nxt == 'pause':
                        best = (L, w)
                        break
            if best:
                L, w = best
                audio, lastvm = bank['words'][w][0]
                if segs and segs[-1][2] == 'vowel':
                    tl = bank['tails'].get(prev_v or 'a') or []
                    if tl:
                        s, rt = norm(tl[0])
                        segs.append([s, 'vowel', 'end', mi - 1, 0, None, rt])
                nxt = toks[i + L][0] if i + L < len(toks) else 'pause'
                cut = audio if nxt in ('pause', 'stop') or not use_vcv else audio[:lastvm]
                s, rt = norm(cut)
                segs.append([s, 'onset', 'end' if cut is audio else 'vowel', mi, 0, None, rt, L])
                last = toks[i + L - 1]
                prev_v = vowel(last[1]) if last[0] == 'm' else prev_v
                mi += L
                i += L
                continue
        m = tk[1] if tk[0] == 'm' else {'a': 'あ', 'i': 'い', 'u': 'う', 'e': 'え', 'o': 'お', 'n': 'ん'}[prev_v or 'a']
        if use_vcv:
            key = (prev_v or '#', m)
            lst = bank['vcv'].get(key)
            if not lst and prev_v:
                # nearest context: any previous vowel
                lst = next((bank['vcv'][k] for k in bank['vcv'] if k[1] == m and k[0] != '#'), None)
            if lst:
                s, rt = norm(lst[0])
                segs.append([s, 'onset' if (prev_v is None) else 'vowel', 'vowel', mi, 0, None, rt])
                prev_v = vowel(m)
                mi += 1
                i += 1
                continue
        lst = bank['plain'].get(m) or []
        if lst:
            s, rt = norm(lst[0])
            # the same step as the lab synth: a mora is not left at its full recorded length
            s = s[: int((min(0.15, max(0.085, len(s) / SR / 1.12 * 0.86)) + 0.022) * SR)]
            if segs and segs[-1][2] == 'vowel':
                tl = bank['tails'].get(prev_v or 'a') or []
                if tl:
                    s2, rt2 = norm(tl[0])
                    segs.append([s2, 'vowel', 'end', mi - 1, 0, None, rt2])
            segs.append([s, 'onset', 'end', mi, 0, None, rt])
        prev_v = vowel(m)
        mi += 1
        i += 1
    if segs and segs[-1][2] == 'vowel':
        tl = bank['tails'].get(prev_v or 'a') or []
        if tl:
            s, rt = norm(tl[0])
            segs.append([s, 'vowel', 'end', mi - 1, 0.2, 'statement', rt])
    return segs, mi


def assemble(segs, nmorae, hl, onset_keep):
    """pitch per segment (accent or a gentle fall), joins: crossfade inside vowels, onsets kept"""
    out = np.zeros(int(SR * 14), np.float32)
    pos = int(0.03 * SR)
    joins = []
    # phrases for declination
    ph_start = 0
    for k, sg in enumerate(segs):
        audio, jin, jout, mi, pause, end, rt = sg[:7]
        # phrase position
        semis = 0.6 - 1.6 * (mi / max(1, nmorae - 1))
        if hl is not None and mi < len(hl):
            semis += 2.2 * hl[mi] - 0.8
        if end == 'question':
            semis += 3.5
        if end == 'exclaim':
            semis += 1.2
        seg = resample(audio, rt * 2 ** (semis / 12))
        if jin == 'vowel' and k > 0:
            xf = int(0.03 * SR)
            pos -= xf
            ramp = np.linspace(0, 1, xf)
            # compare the join (level jump) for the report
            before = out[pos:pos + xf].copy()
            seg = seg.copy()
            seg[:xf] *= ramp
            out[pos:pos + xf] *= (1 - ramp)
            joins.append(float(abs(np.sqrt((before ** 2).mean() + 1e-12) - np.sqrt((audio[:xf] ** 2).mean() + 1e-12))))
        else:
            seg = seg.copy()
            f = int((0.003 if onset_keep else 0.022) * SR)
            seg[:f] *= np.linspace(0, 1, f)
            if not onset_keep and k > 0:
                pos -= int(0.022 * SR)
        tail = int(0.006 * SR)
        if jout == 'end':
            seg[-tail:] *= np.linspace(1, 0, tail)
        out[pos:pos + len(seg)] += seg
        pos += len(seg) + int(pause * SR)
    return out[:pos + int(0.25 * SR)], joins


def variant(bank, text, kana, v):
    if v == 'cur':
        y, fx = cur(bank, kana)
        return y, fx, []
    hl = accent_hl(text) if v in ('v3', 'v5') else None  # v6: v5 without the accent shaping
    if hl is not None:
        n = len([t for t in tokens(kana) if t[0] != 'pause'])
        if len(hl) != n:
            hl = None
    use_vcv = v in ('v1', 'v5', 'v6')
    use_words = v in ('v2', 'v5', 'v6')
    keep = v in ('v4', 'v5', 'v6')
    segs, nm = build_segments(bank, kana, use_vcv, use_words, hl, keep)
    y, joins = assemble(segs, nm, hl, keep)
    fx = {'wet': 0.03, 'formant': 0.8, 'ratio': 2, 'tempo': 1.05} if keep else {'wet': 0.1, 'formant': 2.5, 'ratio': 4, 'tempo': 1.0}
    return y, fx, joins


def finish(y, fx, path):
    y = chain(y, fx['wet'], fx['formant'], fx['ratio'])
    raw = path + '.f32'
    y.astype(np.float32).tofile(raw)
    pitch = 2 ** (KEY_ST / 12)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', raw,
                    '-af', f"rubberband=tempo={fx['tempo']}:pitch={pitch:.5f}:formant=preserved:transients=crisp",
                    '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '64k', path], check=True)
    os.remove(raw)
    return load(path)


def main():
    os.makedirs(f'{OUT}/clips', exist_ok=True)
    global LINES
    LINES = json.load(open(f'{SRC}/bank-src.json'))['lines']
    # held-out lines (words the word list does not hold, kanji, longer): INTEL_LINES=held
    if os.environ.get('INTEL_LINES') == 'held':
        LINES = [{'id': 'h1', 'text': 'あしたの放課後、図書館で待ち合わせしよう。'}, {'id': 'h2', 'text': '新しいスニーカーを買ったんだけど、色が派手すぎたかも。'},
                 {'id': 'h3', 'text': '駅前のパン屋さん、めっちゃおいしかった！'}, {'id': 'h4', 'text': '宿題終わった？数学の問題むずかしくない？'},
                 {'id': 'h5', 'text': '週末は雨みたいだから、映画でも見に行かない？'}]
    VARS = os.environ.get('INTEL_VARS', 'cur,v1,v2,v3,v4,v5').split(',')
    report = {'key': KEY_ST, 'lines': {}, 'joins': {}, 'rate': {}}
    for vid in ('kimorin', 'bati'):
        bank = build(vid)
        print(vid, 'f0', round(bank['f0']), 'plain', len(bank['plain']), 'vcv', len(bank['vcv']), 'words', len(bank['words']))
        listen = []
        gap = np.zeros(int(0.6 * SR), np.float32)
        for ln in LINES:
            kana = reading(ln['text'])
            report['lines'][ln['id']] = {'text': ln['text'], 'kana': kana}
            for v in VARS:
                y, fx, joins = variant(bank, ln['text'], kana, v)
                path = f"{OUT}/clips/{vid}-{ln['id']}-{v}.mp3"
                z = finish(y, fx, path)
                listen += [z, gap]
                report['joins'].setdefault(v, []).extend(joins)
                nm = len([t for t in tokens(kana) if t[0] != 'pause'])
                report['rate'].setdefault(v, []).append(nm / (len(z) / SR))
            listen.append(np.zeros(int(0.8 * SR), np.float32))
        allz = np.concatenate(listen)
        raw = f'{OUT}/listen-{vid}{os.environ.get('INTEL_SUFFIX', '')}.f32'
        allz.tofile(raw)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', raw, '-c:a', 'libmp3lame', '-b:a', '64k', f"{OUT}/listen-{vid}{os.environ.get('INTEL_SUFFIX', '')}.mp3"], check=True)
        os.remove(raw)
    report['joins'] = {k: {'n': len(v), 'meanLevelJump': round(float(np.mean(v)), 4) if v else None} for k, v in report['joins'].items()}
    report['rate'] = {k: round(float(np.mean(v)), 2) for k, v in report['rate'].items()}
    json.dump(report, open(f"{OUT}/joins{os.environ.get('INTEL_SUFFIX', '')}.json", 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(report['rate']), json.dumps(report['joins']))


if __name__ == '__main__':
    main()
