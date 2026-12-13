# ナガレ sound (M-R527): many small processed voices piled up until no word can be heard.
# Sources: ElevenLabs lines in the cast voices (not MIKIE / MISAKO), whispered, shouted, yelled.
# Each copy gets a random pitch (very high / very low), some a robot/tuned voice, some reversed; 70 copies over 12 s.
import os, sys, json, random, subprocess, concurrent.futures as cf
import numpy as np
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import el
W = '/tmp/claude-0/s/988217262007/scratchpad/drama'; D = W + '/nagare'; os.makedirs(D, exist_ok=True)
CAST = json.load(open(W + '/cast.json')); VOICES = [CAST[k] for k in ('S', 'T', 'FA', 'FB', 'A', 'B', 'C', 'N5', 'K', 'R')]
WORDS = ['みんなそうしてる', '流されろ', '考えるな', '早く早く', 'それが正解', 'バズってる', 'おすすめ', 'みんな見てる', '遅れてるよ',
         'いいねして', 'こっちだよ', '普通はこう', '目立つな', '合わせろ', '急げ', '従え', 'ほら見ろ', '売れるやつ', '正解はひとつ', 'もっと',
         '置いていかれるぞ', '空気読め', 'みんなと同じ', '流行ってる']
TAGS = ['[whispering]', '[shouting]', '[angry, yelling]', '[sinister, low]', '[mocking laugh]', '[rapid, breathless]']
SR = 44100
def src(i):
    out = f'{D}/s{i:02d}.mp3'
    if not os.path.exists(out):
        r = random.Random(i); el.tts(f'{r.choice(TAGS)} {r.choice(WORDS)}、{r.choice(WORDS)}', VOICES[i % len(VOICES)], out, seed=i)
    return out
def load(p, af=''):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p] + (['-af', af] if af else []) + ['-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()
def build(n_src=36, copies=72, L=12.0, seed=7, out=W + '/se/nagare.mp3'):
    with cf.ThreadPoolExecutor(4) as ex: S = list(ex.map(src, range(n_src)))
    r = random.Random(seed); mix = np.zeros(int((L + 3) * SR), np.float32)
    for c in range(copies):
        semi = r.choice([-9, -7, -6, -5, 5, 6, 7, 9, -12, 8]); rate = 2 ** (semi / 12)
        af = [f'asetrate={int(SR * rate)}', f'aresample={SR}', f'atempo={max(0.5, min(2.0, 1 / rate * r.uniform(0.9, 1.4))):.3f}']
        k = r.random()
        if k < 0.3: af.append("afftfilt=real='hypot(re,im)':imag='0':win_size=512:overlap=0.75")   # robot / tuned
        elif k < 0.45: af.append('areverse')
        if r.random() < 0.35: af.append('acrusher=bits=8:mix=0.4')
        af.append(f'highpass=f={r.choice([150, 250, 400])},lowpass=f={r.choice([2500, 3500, 5000])}')
        y = load(r.choice(S), ','.join(af));
        if not len(y): continue
        y = y / (np.abs(y).max() + 1e-6) * r.uniform(0.25, 1.0)
        t0 = int(r.uniform(0, L - 0.5) * SR); e = min(len(mix), t0 + len(y)); mix[t0:e] += y[:e - t0]
    from scipy.signal import fftconvolve
    ir = np.random.default_rng(3).standard_normal(int(1.6 * SR)) * np.exp(-np.arange(int(1.6 * SR)) / SR / 0.35); ir /= np.sqrt((ir ** 2).sum())
    w = fftconvolve(mix, ir)[:len(mix)]; mix = mix * 0.45 + w * 0.55
    tt = np.arange(len(mix)) / SR; mix *= np.clip(tt / 1.5, 0, 1) * np.clip((L + 2.5 - tt) / 2.5, 0, 1)
    mix = mix / (np.abs(mix).max() + 1e-6) * 0.9
    import wave; tmp = D + '/mix.wav'
    with wave.open(tmp, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', 'lowpass=f=6000,acompressor=threshold=-20dB:ratio=3', '-b:a', '192k', out], check=True)
    return out
if __name__ == '__main__': print(build())
