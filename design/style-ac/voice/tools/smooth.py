# round 2 (client 2026-12-14, 「不気味の谷」 → cute stylised voices)
"""smoothness: how jumpy the sound is frame to frame (spectral flux on voiced frames, lower = smoother) and the
loudness wobble; and speaking rate (morae/s). usage: smooth.py <clips dir>"""
import os, subprocess, sys, json, re
import numpy as np
D = sys.argv[1]
SR = 24000
MORAE = {'a': 16, 'b': 15, 'c': 19}
def load(p):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32)
res = {}
for f in sorted(os.listdir(D)):
    if not f.endswith('.mp3'):
        continue
    x = load(f'{D}/{f}')
    win, hop = 480, 240
    n = (len(x) - win) // hop
    fr = np.stack([x[i * hop:i * hop + win] * np.hanning(win) for i in range(n)])
    rms = np.sqrt((fr ** 2).mean(1))
    voiced = rms > rms.max() * 0.08
    sp = np.log1p(np.abs(np.fft.rfft(fr, axis=1)) * 20)
    flux = np.r_[0, np.sqrt((np.diff(sp, axis=0) ** 2).mean(1))]
    both = voiced & np.r_[False, voiced[:-1]]
    db = 20 * np.log10(rms + 1e-6)
    wob = np.abs(np.diff(db))[both[1:]]
    dur = voiced.sum() * hop / SR
    line = f.split('-')[1]
    res[f] = {'flux': round(float(flux[both].mean()), 4), 'wobble_db': round(float(wob.mean()), 3), 'rate': round(MORAE[line] / max(0.3, (np.where(voiced)[0][-1] - np.where(voiced)[0][0]) * hop / SR), 2)}
json.dump(res, open(f'{D}/../smooth.json', 'w'), indent=0)
agg = {}
for f, r in res.items():
    k = '-'.join(f[:-4].split('-')[2:])
    agg.setdefault(k, []).append(r)
for k, rs in sorted(agg.items()):
    print(k, 'flux', round(np.mean([r['flux'] for r in rs]), 4), 'wobble', round(np.mean([r['wobble_db'] for r in rs]), 3), 'rate', round(np.mean([r['rate'] for r in rs]), 2))
