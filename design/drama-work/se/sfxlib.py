# Shared sound effects. Uses a real recorded file from se/use/<kind>.wav when present, else a synthetic fallback.
import numpy as np, os, subprocess
SR = 44100; H = os.path.dirname(os.path.abspath(__file__)); rng = np.random.default_rng(3)
def load(p):
    raw = subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','s16le','-'],capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(t / a, 1) * np.exp(-t / d)
def click(level=.5):
    n = int(.06 * SR); return (rng.normal(0, 1, n) * env(n, .0005, .006) + np.sin(2*np.pi*2200*np.arange(n)/SR) * env(n, .0005, .01)) * level
def shimmer(L, f0=1800, rise=False, level=.18):
    n = int(L * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for j in range(int(L * 22)):
        i = int(rng.uniform(0, L - .4) * SR); m = int(.4 * SR); f = f0 * (2 ** rng.uniform(0, 1.6)) * (1 + (i / n if rise else 0))
        y[i:i+m] += np.sin(2*np.pi*f*np.arange(m)/SR) * env(m, .003, .12) * rng.uniform(.3, 1)
    pad = sum(np.sin(2*np.pi*f*t*(1 + (.5*t/L if rise else 0))) for f in (523.3, 659.3, 784.0)) * .08
    y = (y + pad) * np.clip(t / .25, 0, 1) * np.clip((L - t) / .6, 0, 1); return y * level
def synth(kind):
    if kind == 'tvon':
        n = int(1.2 * SR); t = np.arange(n) / SR; y = np.zeros(n); y[:len(click())] += click()
        y += (np.sin(2*np.pi*15734*t) * .02 + rng.normal(0, .05, n) * env(n, .01, .15)) * np.clip(t / .05, 0, 1); return y
    if kind == 'tvoff':
        n = int(.8 * SR); t = np.arange(n) / SR; y = np.zeros(n); y[:len(click())] += click()
        y += np.sin(2*np.pi*(900*np.exp(-t*6))*t) * env(n, .002, .12) * .15; return y
    if kind == 'trash':
        n = int(.6 * SR); y = rng.normal(0, 1, n) * env(n, .005, .08) * .25; y = np.convolve(y, np.ones(8)/8, 'same')
        m = int(.3*SR); y[int(.08*SR):int(.08*SR)+m] += sum(np.sin(2*np.pi*f*np.arange(m)/SR) for f in (310, 870)) * env(m, .001, .05) * .12; return y
    if kind == 'door':
        n = int(1.4 * SR); t = np.arange(n) / SR; y = np.zeros(n); y[:len(click(.3))] += click(.3)
        y += np.sin(2*np.pi*(180 + 40*t)*t) * env(n, .3, .5) * .05 + np.convolve(rng.normal(0, .04, n), np.ones(30)/30, 'same') * np.clip(t/.3, 0, 1) * np.clip((1.4-t)/.4, 0, 1); return y
    if kind == 'doorclose':
        n = int(.9 * SR); t = np.arange(n) / SR; y = np.sin(2*np.pi*70*t) * env(n, .002, .08) * .6 + rng.normal(0, .3, n) * env(n, .001, .02); return y * .6
    if kind == 'shine': return shimmer(2.4)
    if kind == 'rise': return shimmer(2.4, 1400, True, .2)
    if kind == 'appear': return shimmer(2.2, 2200, False, .2)
    if kind == 'vanish': return shimmer(2.6, 1600, True, .22)
    return None
def get(kind):
    p = f'{H}/use/{kind}.wav'
    if os.path.exists(p): return load(p)
    return synth(kind)
