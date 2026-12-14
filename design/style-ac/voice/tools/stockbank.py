"""声のバンク v2 (client 2026-12-14): a stock voice's bank for the phone — one small MP3 + an index — from its takes.

Units (each with its pitch-normalising rate, so joins meet at one pitch):
  vcv    '<prev vowel or #>|<mora>': from the previous vowel's middle to this mora's vowel middle (joins inside vowels)
  tails  '<vowel>': from a vowel's middle to its end (before a pause, っ, or a word)
  plain  '<mora>': the mora alone (fallback)
  words  '<kana>': a whole chat word, with where its last vowel's middle is (to join a following mora inside it)
The whole bank is lifted BANK_KEY_SEMITONES (+1.5, the key the client liked) with its formants kept (rubberband).
usage: python3 stockbank.py <takes dir> <voice id> <out dir> [label]
"""
import json, os, subprocess, sys

import numpy as np

src, vid, out = sys.argv[1], sys.argv[2], sys.argv[3]
label = sys.argv[4] if len(sys.argv) > 4 else vid
os.environ['BANK_SRC'] = src
sys.path.insert(0, os.path.dirname(__file__))
import intel  # noqa: E402

SR = intel.SR
KEY = 1.5
os.makedirs(out, exist_ok=True)
bank = intel.build(vid, src)
tg = bank['f0']


def rate_of(seg):
    p = intel.f0(seg)
    return float(np.clip(tg / p, 2 ** (-4 / 12), 2 ** (4 / 12))) if p else 1.0


gap = np.zeros(int(0.04 * SR), np.float32)
pcm, pos = [gap], len(gap)
idx = {'v': 2, 'id': vid, 'label': label, 'sr': SR, 'key': KEY, 'f0': round(tg * 2 ** (KEY / 12), 1), 'vcv': {}, 'tails': {}, 'plain': {}, 'words': {}}


def put(seg, extra=None):
    global pos
    seg = seg.astype(np.float32).copy()
    f = min(len(seg) // 6, int(0.002 * SR))
    if f:
        seg[:f] *= np.linspace(0, 1, f)
        seg[-f:] *= np.linspace(1, 0, f)
    rec = [round(pos / SR, 4), round(len(seg) / SR, 4), round(rate_of(seg), 4)] + (extra or [])
    pcm.extend([seg, gap])
    pos += len(seg) + len(gap)
    return rec


for (pv, m), lst in sorted(bank['vcv'].items()):
    idx['vcv'][f'{pv}|{m}'] = [put(lst[0])]
for v, lst in sorted(bank['tails'].items()):
    idx['tails'][v] = [put(lst[0])]
for m, lst in sorted(bank['plain'].items()):
    idx['plain'][m] = [put(lst[0])]
def long_form(w):
    """the spelling the reading uses: a vowel held on is ー (ありがとう → ありがとー, どせい → どせー, ねえ → ねー; いい stays いい, as OpenJTalk reads it)"""
    out, pv = [], None
    for m, _ in intel.morae_chars(w):
        v = intel.vowel(m) if intel.is_kana(m[0]) else None
        if pv and ((m == 'う' and pv in ('o', 'u')) or (m == 'い' and pv == 'e') or (m in 'あうえお' and v == pv)):
            out.append('ー')
            continue
        out.append(m)
        pv = v if m != 'ん' else None
    return ''.join(out)


for w, lst in sorted(bank['words'].items()):
    audio, lastvm = lst[0]
    idx['words'].setdefault(long_form(w), [put(audio, [round(lastvm / SR, 4)])])
allpcm = np.concatenate(pcm)
peak = np.abs(allpcm).max() + 1e-6
allpcm = allpcm / peak * 0.8
raw = f'{out}/{vid}.f32'
allpcm.astype(np.float32).tofile(raw)
mp3 = f'{out}/{vid}.mp3'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', raw,
                '-af', f'rubberband=pitch={2 ** (KEY / 12):.5f}:formant=preserved:transients=crisp',
                '-c:a', 'libmp3lame', '-b:a', '40k', '-ar', str(SR), mp3], check=True)
os.remove(raw)
# line the index up with the encoded file (encoder delay, rubberband latency)
back = intel.load(mp3)
n = min(len(back), len(allpcm), SR * 6)
env = lambda x: np.convolve(np.abs(x[:n]), np.ones(48) / 48, 'same')
a, b = env(back), env(allpcm)
cc = np.correlate(a - a.mean(), b - b.mean(), 'full')
lag = int(np.argmax(cc[n - 1 - 2400:n - 1 + 2400])) - 2400
if lag:
    for k in ('vcv', 'tails', 'plain', 'words'):
        for lst in idx[k].values():
            for u in lst:
                u[0] = round(u[0] + lag / SR, 4)
idx['audio'] = f'{vid}.mp3'
idx['lag'] = lag
json.dump(idx, open(f'{out}/{vid}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps({'id': vid, 'kb': round(os.path.getsize(mp3) / 1024), 'secs': round(len(allpcm) / SR, 1), 'vcv': len(idx['vcv']), 'words': len(idx['words']), 'plain': len(idx['plain']), 'lag': lag, 'f0': idx['f0']}))
