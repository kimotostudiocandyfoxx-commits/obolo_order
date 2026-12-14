# round 2 (client 2026-12-14, 「不気味の谷」 → cute stylised voices)
"""listening files: per voice, per line: base → 1.3× (+4 toon, +4 formant kept, +6 toon, +6 kept, +8 toon, +8 kept) → 1.5× (same)"""
import os, subprocess, sys
import numpy as np
D, OUT, voices = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
SR = 24000
def load(p):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32)
def save(parts, path):
    x = np.concatenate(parts); raw = path + '.f32'; x.tofile(raw)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', raw, '-c:a', 'libmp3lame', '-b:a', '64k', path], check=True); os.remove(raw)
ORDER = ['base'] + [f's{s}-p{p}-{f}' for s in (13, 15) for p in (4, 6, 8) for f in ('t', 'f')]
gap, lgap = np.zeros(int(0.45 * SR), np.float32), np.zeros(int(1.2 * SR), np.float32)
for v in voices:
    parts = []
    for l in 'abc':
        for t in ORDER:
            parts += [load(f'{D}/{v}-{l}-{t}.mp3'), gap]
        parts.append(lgap)
    save(parts, f'{OUT}/voice-{v}.mp3')
print('ok')
