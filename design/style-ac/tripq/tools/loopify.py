#!/usr/bin/env python3
"""A forward-flight clip → a seamless loop at ONE constant speed (client 2026-12-13: 「一定の速度で動き続けるべき」).

The old loops pinned the same picture first and last, so Seedance eased in and out (the flight slowed to almost nothing at
the seam). Here the clip is made from its first frame only (no pinned end), then:
  1. the speed of every frame is measured (median optical flow, Farneback, on a small copy);
  2. the slow start (from the still key frame) is cut off: the clip starts where the speed first reaches 80% of the median;
  3. motion-compensated frames are added (ffmpeg minterpolate to 4×), then frames are picked at EQUAL steps of measured
     motion, so every output frame moves the same distance;
  4. the seam is a crossfade (the last `--xfade` seconds blend into the first): both sides move at the same speed, so the
     loop never slows, never jumps.
usage: loopify.py raw.mp4 out.mp4 [--poster out.webp] [--xfade 0.7] [--crf 23] [--width 0 (keep)]"""
import argparse, os, subprocess, tempfile
import numpy as np
import cv2

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('dst')
ap.add_argument('--poster'); ap.add_argument('--xfade', type=float, default=0.7); ap.add_argument('--crf', type=int, default=23)
ap.add_argument('--width', type=int, default=0); ap.add_argument('--fps', type=int, default=24); ap.add_argument('--report')
a = ap.parse_args()

def probe(p):
    w, h = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', p],
                          capture_output=True, text=True).stdout.strip().split(',')[:2]
    return int(w), int(h)

def frames(p, w, h, vf=None):
    cmd = ['ffmpeg', '-v', 'error', '-i', p] + (['-vf', vf] if vf else []) + ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']
    raw = subprocess.run(cmd, capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)

def speeds(fr):
    sw = 192
    sh = int(round(fr.shape[1] * sw / fr.shape[2]))
    g = [cv2.resize(cv2.cvtColor(f, cv2.COLOR_RGB2GRAY), (sw, sh), interpolation=cv2.INTER_AREA) for f in fr]
    out = []
    for i in range(len(g) - 1):
        fl = cv2.calcOpticalFlowFarneback(g[i], g[i + 1], None, 0.5, 3, 15, 3, 5, 1.2, 0)
        out.append(float(np.median(np.linalg.norm(fl, axis=2))))
    return np.array(out)

w, h = probe(a.src)
td = tempfile.mkdtemp()
# 4× motion-compensated frames, so equal-motion picks never stutter or repeat
mi = os.path.join(td, 'mi.mp4')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.src, '-vf', f'minterpolate=fps={a.fps*4}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1',
                '-c:v', 'libx264', '-crf', '12', '-preset', 'veryfast', mi], check=True)
SW = 192
SH = int(round(h * SW / w / 2)) * 2
s = speeds(frames(mi, SW, SH, f'scale={SW}:{SH}:flags=area'))
med = float(np.median(s))
# the slow start from the still key frame (and a slow tail, if any) is not used
ok = np.where(s >= 0.8 * med)[0]
i0, i1 = int(ok[0]), int(ok[-1]) + 1
s = s[i0:i1]
c = np.concatenate([[0.0], np.cumsum(s)])
step = med * 4  # one output frame ≈ one source frame's median motion (×4: the 4× frames)
n = int(c[-1] // step)
pick = [i0 + int(np.argmin(np.abs(c - step * k))) for k in range(n)]
want = {}
for k, i in enumerate(pick):
    want.setdefault(i, []).append(k)
seq = np.empty((n, h, w, 3), np.uint8)
pr = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', mi, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
fsz = w * h * 3
i = 0
while True:
    buf = pr.stdout.read(fsz)
    if len(buf) < fsz:
        break
    if i in want:
        f = np.frombuffer(buf, np.uint8).reshape(h, w, 3)
        for k in want[i]:
            seq[k] = f
    i += 1
pr.wait()
os.remove(mi)

X = max(4, int(round(a.xfade * a.fps)))
N = len(seq)
out = np.empty((N - X,) + seq.shape[1:], np.uint8)
out[: N - 2 * X] = seq[X: N - X]
for j in range(X):
    al = (j + 0.5) / X
    al = al * al * (3 - 2 * al)  # smoothstep
    out[N - 2 * X + j] = np.clip((1 - al) * seq[N - X + j].astype(np.float32) + al * seq[j].astype(np.float32), 0, 255).astype(np.uint8)
W = a.width or w
H = int(round(h * W / w / 2)) * 2
vf = f'scale={W}:{H}:flags=lanczos' if (W, H) != (w, h) else 'null'
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{h}', '-r', str(a.fps), '-i', '-', '-vf', vf,
                      '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', str(a.crf), '-preset', 'slow', '-g', str(a.fps),
                      '-movflags', '+faststart', '-an', a.dst], stdin=subprocess.PIPE)
p.stdin.write(out.tobytes()); p.stdin.close(); p.wait()
if a.poster:
    cv2.imwrite(a.poster, cv2.cvtColor(cv2.resize(out[0], (W, H), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_WEBP_QUALITY, 82])
# check: the speed of the result (and across the seam)
chk = speeds(np.concatenate([out, out[:6]]))
msg = (f'{a.src}: {i1 - i0} usable 4× frames → {len(out)} frames ({len(out)/a.fps:.2f} s loop), {W}x{H}; '
       f'speed px/frame median {np.median(chk):.2f}, p10 {np.percentile(chk,10):.2f}, p90 {np.percentile(chk,90):.2f}, '
       f'across the seam {chk[len(out)-3:len(out)+3].round(2).tolist()}')
print(msg)
if a.report:
    open(a.report, 'a').write(msg + '\n')
