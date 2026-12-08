# Give Mikie's lines natural echo tails: fill gaps / the end with a decaying reverb of the voice, leaving voiced parts untouched.
import json, subprocess, numpy as np, os
from scipy.signal import fftconvolve
H = os.path.dirname(os.path.abspath(__file__)); SR = 44100
idx = json.load(open(H + '/vo/index.json')); TAILS = {}
def load(p):
    raw = subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','s16le','-'],capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768
rng = np.random.default_rng(7); t = np.arange(int(1.4 * SR)) / SR
IR = rng.standard_normal(len(t)) * np.exp(-t / 0.16) * np.minimum(t / 0.012, 1)
for d, g in [(0.07, 0.5), (0.14, 0.3), (0.21, 0.18)]: IR[int(d * SR)] += g * 40
IR /= np.sqrt((IR ** 2).sum())
PAD = 1.3
for k, v in idx.items():
    if v['sp'] != 'Mi': continue
    x = load(H + '/vo_pre_tail_bak/' + k + '.wav'); n0 = len(x)
    x = np.concatenate([x, np.zeros(int(PAD * SR), np.float32)])
    wet = fftconvolve(x, IR)[:len(x)]
    f = 441; e = np.sqrt(np.convolve(x ** 2, np.ones(f) / f, 'same')) + 1e-6; ew = np.sqrt(np.convolve(wet ** 2, np.ones(f) / f, 'same')) + 1e-6
    # gate opens where the dry voice is much quieter than the reverb would be
    gate = np.clip((20 * np.log10(ew / e) - 0) / 12, 0, 1)
    gate = np.convolve(gate, np.ones(882) / 882, 'same')
    # match tail level to the last voiced level
    vo = e[:n0]; lvl = np.percentile(vo[vo > vo.max() * 0.05], 60); wl = np.percentile(ew[:n0][vo > vo.max() * 0.05], 60)
    y = x + wet * gate * (lvl / wl) * 0.55
    y[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))
    # cut off once the tail has decayed below -50 dB
    ey = np.sqrt(np.convolve(y ** 2, np.ones(f) / f, 'same')); last = np.nonzero(ey > 10 ** (-50 / 20))[0]
    end = max(n0, last[-1] if len(last) else n0); y = y[:end + 441]
    TAILS[k] = round((len(y) - n0) / SR, 3)
    pcm = (np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes()
    subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(SR),'-ac','1','-i','-',H + '/vo/' + k + '.wav'], input=pcm, check=True)
    idx[k]['dur'] = round(n0 / SR, 4)
json.dump(TAILS, open(H + '/vo/mi_tail.json', 'w'), indent=1)
json.dump(idx, open(H + '/vo/index.json', 'w'), ensure_ascii=False, indent=1)
print('tails', min(TAILS.values()), max(TAILS.values()), sum(TAILS.values()) / len(TAILS))
