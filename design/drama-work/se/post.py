# v7 audio post layer: per-speaker dialogue gain, extra SFX events, BGM cues with ducking under dialogue.
import json, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
S = '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'; SR = 44100
rng = np.random.default_rng(11)
OVR = {'AI': -17.0, 'Rn': -22.0, 'K': -21.0, 'MS': -21.0, 'M': -16.5, 'M_demon': -16.5}
def vgain(board, sp):
    G = json.load(open(S + '/se/vgain.json'))[board]; lv = json.load(open(S + '/se/vlevel_raw.json'))[board]
    tgt = OVR.get(sp, -20.0); return 10 ** ((tgt - lv[sp]) / 20) if sp in lv else 1.0
def load(p):
    raw = subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','s16le','-'],capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768
def lp(x, f, o=4): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(t / a, 1) * np.exp(-t / d)
def room(x, rt=0.5, wet=0.35):
    n = int(rt * 2.5 * SR); ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR / (rt / 6.9) * 1.0); ir = lp(ir, 5000); ir /= np.sqrt((ir ** 2).sum())
    y = np.concatenate([x, np.zeros(n)]); return y * (1 - wet) + fftconvolve(y, ir)[:len(y)] * wet
def db(v): return 10 ** (v / 20)
# --- synthesized SFX (all short and soft)
def step(level=1.0, bright=1.0):
    n = int(0.12 * SR); t = np.arange(n) / SR
    thud = np.sin(2 * np.pi * (90 + 40 * np.exp(-t * 40)) * t) * env(n, .002, .03)
    tick = bp(rng.standard_normal(n), 1500, 5000) * env(n, .0005, .008) * 0.5 * bright
    return (thud + tick) * level
def footsteps(L, interval=0.17, level=0.35, jitter=0.012, bright=1.0, alt=0.8):
    y = np.zeros(int((L + 0.3) * SR)); t = 0; i = 0
    while t < L:
        s = step(level * (1 if i % 2 == 0 else alt), bright); a = int(t * SR); y[a:a + len(s)] += s[:len(y) - a]; t += interval + rng.uniform(-jitter, jitter); i += 1
    return y
def stomp():  # heavy metallic drill stomp, low and short
    n = int(0.9 * SR); t = np.arange(n) / SR
    body = np.sin(2 * np.pi * (48 + 60 * np.exp(-t * 18)) * t) * env(n, .002, .18)
    clank = sum(np.sin(2 * np.pi * f * t) * env(n, .001, d) for f, d in ((420, .09), (1130, .05), (2310, .03))) * 0.18
    grit = lp(rng.standard_normal(n), 900) * env(n, .001, .04) * 0.6
    return lp(body + clank + grit, 6000) * 0.55
def heartbeat(L, bpm0=96, bpm1=64, level=0.5):
    y = np.zeros(int((L + 1) * SR)); t = 0.0
    def lub(f=55, d=.09, a=1.0):
        n = int(.25 * SR); tt = np.arange(n) / SR; return lp(np.sin(2 * np.pi * f * tt) * env(n, .008, d), 200) * a
    while t < L:
        bpm = bpm0 + (bpm1 - bpm0) * t / L; a = int(t * SR); x = lub(); y[a:a + len(x)] += x; b = a + int(.16 * SR); x2 = lub(48, .07, .7); y[b:b + len(x2)] += x2
        t += 60 / bpm
    g = np.clip(np.arange(len(y)) / SR / 0.3, 0, 1) * np.clip((L - np.arange(len(y)) / SR) / 1.2 + 0.3, 0, 1)
    return y * g * level * 2.2
def drone(L, f=46, level=0.12):
    n = int(L * SR); t = np.arange(n) / SR
    y = sum(np.sin(2 * np.pi * f * k * t + rng.uniform(0, 6)) / k for k in (1, 1.5, 2.01)) * 0.5 + lp(rng.standard_normal(n), 300) * 0.6
    y *= 1 + 0.25 * np.sin(2 * np.pi * 0.23 * t)
    g = np.clip(t / 0.8, 0, 1) * np.clip((L - t) / 0.8, 0, 1); return y * g * level
def whoosh(L=1.6, level=0.22):  # low eerie descending whoosh
    n = int(L * SR); t = np.arange(n) / SR; x = rng.standard_normal(n); y = np.zeros(n); B = 2048
    for i in range(0, n, B):
        fc = 1800 * np.exp(-3 * i / n) + 120; y[i:i + B] = bp(x[i:i + B + 0], max(60, fc * 0.5), fc)[:len(y[i:i + B])]
    y = lp(y, 2500); g = np.sin(np.pi * np.clip(t / L, 0, 1)) ** 1.5
    return (y * g + np.sin(2 * np.pi * (70 - 25 * t / L) * t) * g * 0.4) * level * 2
def pop(f=880, level=0.16):
    n = int(0.09 * SR); t = np.arange(n) / SR; return np.sin(2 * np.pi * f * (1 + 0.6 * np.exp(-t * 60)) * t) * env(n, .001, .025) * level
def bell(level=0.12):  # small shop door bell, two soft rings
    n = int(1.6 * SR); t = np.arange(n) / SR; one = sum(np.sin(2 * np.pi * 2350 * r * t) * env(n, .001, d) * a for r, d, a in ((1, .5, 1), (2.76, .25, .45), (5.40, .12, .25), (1.5, .35, .3)))
    y = np.zeros(int(2.0 * SR)); y[:n] += one; k = int(.11 * SR); y[k:k + n] += one * .6; k = int(.24 * SR); y[k:k + n] += one * .35
    return y * level
def creak(L=1.3, level=0.06):  # heavy studio door: low friction groan + latch
    n = int(L * SR); t = np.arange(n) / SR; f = 95 + 30 * np.sin(2 * np.pi * 1.3 * t)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * (1 + .5 * rng.standard_normal(n) * .3); y = bp(y, 80, 900) * np.sin(np.pi * t / L) ** .7
    latch = bp(rng.standard_normal(int(.05 * SR)), 800, 4000) * env(int(.05 * SR), .0005, .01); y[:len(latch)] += latch * 4
    return y * level * 3
def file(name, gain_db=0.0): return load(S + f'/se/use/{name}.wav') * db(gain_db)
# --- placement helpers
def find(segs, img, occ=0, field='t', li=None):
    m = [s for s in segs if (str(s['img']) == img or (isinstance(s['img'], tuple) and len(s['img']) > 1 and s['img'][1] == img)) and (li is None or s.get('li') == li)]
    if not m: raise KeyError(img)
    beats = []
    for s in m:
        if not beats or beats[-1][-1]['bi'] != s['bi'] and str(beats[-1][-1]['bi']).split('.')[0] != str(s['bi']).split('.')[0]: beats.append([s])
        else: beats[-1].append(s)
    b = beats[occ]; return b[0]['t'] if field == 't' else b[-1]['t'] + b[-1]['dur']
def add(mix, x, t, gain=1.0):
    i = int(t * SR)
    if i >= len(mix): return
    if i < 0: x = x[-i:]; i = 0
    L = min(len(x), len(mix) - i); mix[i:i + L] += x[:L] * gain
_VM = {}
def vo_mask(segs, N):
    if (id(segs), N) in _VM: return _VM[(id(segs), N)]
    r = _vo_mask(segs, N); _VM[(id(segs), N)] = r; return r
def _vo_mask(segs, N):
    m = np.zeros(N, np.float32)
    for s in segs:
        if s.get('vo'):
            a = int(s['vo'][1] * SR); b = min(N, a + int((s['dur'] - 0.4) * SR)); m[a:b] = 1
    k = int(0.35 * SR); c = np.concatenate([[0], np.cumsum(m)]); h = k // 2
    i = np.arange(N); lo = np.clip(i - h, 0, N); hi = np.clip(i + h, 0, N); return ((c[hi] - c[lo]) / k).astype(np.float32)
def bgm(mix, segs, path, t0, t1, src_off=0.0, gain_db=-20.0, duck_db=-8.0, fin=2.0, fout=2.5):
    x = load(path)[int(src_off * SR):]; L = int((t1 - t0) * SR); x = x[:L]
    if len(x) < L: x = np.concatenate([x, np.zeros(L - len(x))])
    x = x - 0.5 * bp(x, 1800, 4500)  # carve dialogue band
    t = np.arange(L) / SR; g = np.clip(t / fin, 0, 1) * np.clip((L / SR - t) / fout, 0, 1)
    m = vo_mask(segs, len(mix))[int(t0 * SR):int(t0 * SR) + L]
    if len(m) < L: m = np.concatenate([m, np.zeros(L - len(m))])
    g = g * db(gain_db) * (1 - m * (1 - db(duck_db)))
    add(mix, x * g, t0)
def stomp2():
    s = stomp(); g = lp(file('slam'), 2500) * 0.8; y = np.zeros(max(len(s), len(g))); y[:len(s)] += s; y[:len(g)] += g
    n = int(0.35 * SR); t = np.arange(n) / SR; grind = bp(rng.standard_normal(n), 300, 1800) * env(n, .01, .1) * 0.15
    y[int(.02 * SR):int(.02 * SR) + n] += grind; return room(y, 0.6, 0.25) * 0.8
def gasha2():
    g = file('gasha'); g = lp(g, 3500) * 0.6; s = stomp() * 0.7; y = np.zeros(max(len(s), len(g))); y[:len(s)] += s; y[:len(g)] += g
    return room(y, 0.5, 0.2) * 0.8

# --- v9: ElevenLabs-generated SFX replace the synth ones (level-matched to the synth at level=1.0; files in se/use/el_*.wav)
_syn = dict(heartbeat=heartbeat, drone=drone, whoosh=whoosh, pop=pop)
def _loop(x, L, xf=0.25):
    n = int(L * SR); f = int(xf * SR); y = np.zeros(n + len(x)); i = 0; ramp = np.linspace(0, 1, f)
    while i < n:
        s = x.copy(); s[:f] *= ramp if i else 1; s[-f:] *= ramp[::-1]; y[i:i + len(s)] += s; i += len(s) - f
    y = y[:n]; o = min(int(0.8 * SR), n // 3); y[-o:] *= np.linspace(1, 0, o); return y
def heartbeat(L, bpm0=96, bpm1=64, level=0.5): return _loop(load(S + '/se/use/el_heartbeat.wav'), L) * level
def drone(L, f=46, level=0.12):
    y = _loop(load(S + '/se/use/el_drone.wav'), L, 1.0); a = min(int(1.0 * SR), len(y) // 3); y[:a] *= np.linspace(0, 1, a); return y * level
def whoosh(L=1.6, level=0.22): return load(S + '/se/use/el_whoosh.wav') * level
def pop(f=880, level=0.16): return load(S + '/se/use/el_pop.wav') * level
