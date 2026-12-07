"""BPM, beat grid and downbeats of a beat file (Saturn サイファーモード), numpy only.
   python3 -I scripts/show-modes/analyse-beat.py <beat.mp3>
Prints: bpm, the first downbeat (s), the bar line nearest 4 s, the loudness per bar (to spot the intro / breaks), and
loop candidates (bars whose start sounds most like a later bar's start)."""
import json, subprocess, sys
import numpy as np

path = sys.argv[1]
SR = 22050
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(raw, dtype=np.float32)
dur = len(x) / SR

# onset strength: spectral flux on a 512-hop STFT, plus a low band (kick) flux
hop, n = 512, 2048
win = np.hanning(n)
frames = 1 + (len(x) - n) // hop
S = np.abs(np.fft.rfft(np.stack([x[i * hop:i * hop + n] * win for i in range(frames)]), axis=1))
S = np.log1p(10 * S)
flux = np.maximum(0, np.diff(S, axis=0)).sum(axis=1)
freqs = np.fft.rfftfreq(n, 1 / SR)
low = np.maximum(0, np.diff(S[:, freqs < 150], axis=0)).sum(axis=1)
fps = SR / hop
flux = (flux - flux.mean()) / (flux.std() + 1e-9)

# tempo: autocorrelation of the onset curve, 70–170 BPM, with a mild preference near 90
ac = np.correlate(flux, flux, mode='full')[len(flux) - 1:]
best, bestBpm = -1e9, 0
for bpm10 in range(700, 1700):
    bpm = bpm10 / 10
    lag = 60 * fps / bpm
    l0 = int(lag)
    v = ac[l0] * (1 - (lag - l0)) + ac[l0 + 1] * (lag - l0)
    v2 = np.interp(lag * 2, np.arange(len(ac)), ac)
    score = v + 0.5 * v2 - 0.0005 * abs(bpm - 90) * ac[0] / 100
    if score > best:
        best, bestBpm = score, bpm
bpm = bestBpm
period = 60 * fps / bpm

# beat phase: the offset whose comb of beats collects the most onset energy
def comb(curve, off, step):
    idx = np.arange(off, len(curve), step)
    return np.interp(idx, np.arange(len(curve)), curve).sum()
phases = np.arange(0, period, 0.25)
beatOff = phases[np.argmax([comb(flux, p, period) for p in phases])]
# downbeat: of the 4 beats in a bar, the one where the kick hits hardest
lowN = (low - low.mean()) / (low.std() + 1e-9)
bars = [comb(lowN, beatOff + k * period, period * 4) for k in range(4)]
down = beatOff + int(np.argmax(bars)) * period
beatS = 60 / bpm
barS = beatS * 4
firstDown = (down / fps) % barS
# bar lines from the first downbeat
lines = np.arange(firstDown, dur, barS)
near4 = float(lines[np.argmin(np.abs(lines - 4.0))])

# loudness per bar
rms = []
for t in lines:
    a, b = int(t * SR), int(min(dur, t + barS) * SR)
    rms.append(float(np.sqrt(np.mean(x[a:b] ** 2))) if b > a else 0.0)

# loop candidates: a bar start ≥ 8 s whose next 2 bars look like an earlier bar's (chroma-ish spectrum match)
def spec(t, length):
    a, b = int(t * fps), int((t + length) * fps)
    return S[a:b].mean(axis=0) if b > a else None
cands = []
for i, t in enumerate(lines):
    if t < 8 or t + 2 * barS > dur - 4:
        continue
    for j, u in enumerate(lines):
        if u <= t + 8 * barS - 1e-6 or u + 2 * barS > dur:
            continue
        sa, sb = spec(t, 2 * barS), spec(u, 2 * barS)
        sim = float(np.dot(sa, sb) / (np.linalg.norm(sa) * np.linalg.norm(sb) + 1e-9))
        cands.append((sim, round(float(t), 3), round(float(u), 3), j - i))
cands.sort(reverse=True)
print(json.dumps({
    'duration': round(dur, 3), 'bpm': bpm, 'beatS': round(beatS, 5), 'barS': round(barS, 5),
    'firstDownbeat': round(float(firstDown), 4), 'barNear4s': round(near4, 4),
    'barsRms': [round(r, 3) for r in rms],
    'loopCandidates': [{'sim': round(c[0], 4), 'from': c[1], 'to': c[2], 'bars': c[3]} for c in cands[:8]],
}, ensure_ascii=False, indent=1))
