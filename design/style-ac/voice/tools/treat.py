# round 2 (client 2026-12-14, 「不気味の谷」 → cute stylised voices)
"""toon treatments of rendered clips: speed 1.3 / 1.5 × pitch +4 / +6 / +8 (relative to the designed voice; the bank is
already +1.5) × formant shifted (toon) / preserved. ffmpeg rubberband (time-stretch keeps clarity). usage: treat.py base out voices"""
import os, subprocess, sys, itertools
base, out, voices = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
os.makedirs(out, exist_ok=True)
LINES = ['a', 'b', 'c']
TREAT = [(s, p, f) for s in (1.3, 1.5) for p in (4, 6, 8) for f in ('t', 'f')]
for v, l in itertools.product(voices, LINES):
    src = f'{base}/{v}-{l}.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '48k', f'{out}/{v}-{l}-base.mp3'], check=True)
    for s, p, f in TREAT:
        ratio = 2 ** ((p - 1.5) / 12)
        fm = 'shifted' if f == 't' else 'preserved'
        name = f'{out}/{v}-{l}-s{int(s * 10)}-p{p}-{f}.mp3'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', f'rubberband=tempo={s}:pitch={ratio:.5f}:formant={fm}:transients=crisp:pitchq=quality',
                        '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '48k', name], check=True)
print('done', len(os.listdir(out)))
