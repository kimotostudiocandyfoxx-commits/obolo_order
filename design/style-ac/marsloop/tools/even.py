#!/usr/bin/env python3
"""Even out a Seedance clip's speed (it eases in and out at its pinned first/last frames): pick frames at equal steps
of measured motion, drop the last frame when it repeats the first (a loop), encode small H.264 for Safari.
usage: even.py in.mp4 out.mp4 [--loop] [--step N] [--width 720] [--reverse]"""
import subprocess, sys, numpy as np, argparse
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('dst'); ap.add_argument('--loop', action='store_true')
ap.add_argument('--step', type=float, default=0); ap.add_argument('--width', type=int, default=720); ap.add_argument('--reverse', action='store_true')
ap.add_argument('--crf', type=int, default=27)
a = ap.parse_args()
w, h = [int(x) for x in subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',a.src],capture_output=True,text=True).stdout.strip().split(',')[:2]]
raw = subprocess.run(['ffmpeg','-v','error','-i',a.src,'-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)
small = fr[:, ::8, ::8].mean(axis=3)
st = np.array([abs(small[i+1]-small[i]).mean() for i in range(len(fr)-1)])
n = len(fr) - (1 if a.loop else 0)  # a loop's last frame is its first again
c = np.concatenate([[0], np.cumsum(st[:n-1])])
total = c[-1] + (st[n-1] if a.loop and n-1 < len(st) else 0)
step = a.step or float(np.percentile(st, 70))
k = max(8, int(round(total / step)))
pick = list(dict.fromkeys(int(np.argmin(abs(c - total * j / k))) for j in range(k)))  # never the same frame twice (a stutter)
if not a.loop: pick.append(n-1)
seq = fr[pick]
if a.reverse: seq = seq[::-1]
W = a.width; H = int(round(h * W / w / 2)) * 2
p = subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r','24','-i','-','-vf',f'scale={W}:{H}:flags=lanczos',
  '-c:v','libx264','-profile:v','high','-pix_fmt','yuv420p','-crf',str(a.crf),'-preset','slow','-movflags','+faststart','-an',a.dst], stdin=subprocess.PIPE)
p.stdin.write(seq.tobytes()); p.stdin.close(); p.wait()
print(f'{a.src}: {len(fr)} frames -> {len(seq)} (step {step:.1f}, {len(seq)/24:.2f}s), {W}x{H}')
