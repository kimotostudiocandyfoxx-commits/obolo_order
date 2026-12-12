"""cinemagraph.py video still outbase [--still-box x,y,w,h ...] [--keep 0.0-1.0]

Client 2026-12-12 (the homes that move — a cinemagraph): the crisp painted stage stays; the Seedance loop shows ONLY
where motion belongs (water, sky, aurora, light rays, fog, particles). This
  1. warps every frame back onto the still (Seedance zooms/shifts a little), so the video sits exactly on the painting;
  2. measures where the video really moves (per-pixel temporal change after the warp) and makes a soft mask from it —
     white = the still (buildings, landmarks, the hero objects listed with --still-box, the frame's thin edge), black =
     the moving video — written as outbase-mask.png (the still's size, feathered);
  3. makes the loop seamless by a crossfade (the last second blended into the first), not a ping-pong;
  4. encodes it small: outbase.mp4 (H.264) and outbase.webm (VP9), 640x960, no audio.
"""
import sys, subprocess, argparse, os, numpy as np, cv2
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('video'); ap.add_argument('still'); ap.add_argument('out')
ap.add_argument('--still-box', action='append', default=[], help='x,y,w,h fractions kept still (hero objects)')
ap.add_argument('--allow', action='append', default=[], help='x,y,w,h fractions where motion belongs (sky, water, aurora…); given: the mask is these areas (where the video stays close to the painting), not the measured motion')
ap.add_argument('--keep', type=float, default=0.55, help='motion threshold factor (higher: less moves)')
ap.add_argument('--fade', type=float, default=1.0, help='crossfade seconds')
a = ap.parse_args()
W, H, FPS = 640, 960, 24
st = np.array(Image.open(a.still).convert('RGB').resize((W, H), Image.LANCZOS))

def frames():
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', a.video, '-vf', f'scale={W}:{H},fps={FPS}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    while True:
        b = p.stdout.read(W * H * 3)
        if len(b) < W * H * 3: break
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
fs = list(frames())
# 1. align (video → still)
g0 = cv2.cvtColor(fs[0], cv2.COLOR_RGB2GRAY); gs = cv2.cvtColor(st, cv2.COLOR_RGB2GRAY)
orb = cv2.ORB_create(4000); k1, d1 = orb.detectAndCompute(gs, None); k2, d2 = orb.detectAndCompute(g0, None)
m = sorted(cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True).match(d1, d2), key=lambda x: x.distance)[:500]
M, _ = cv2.estimateAffinePartial2D(np.float32([k2[x.trainIdx].pt for x in m]), np.float32([k1[x.queryIdx].pt for x in m]))
print('video→still', np.round(M, 4).tolist())
valid = cv2.warpAffine(np.full((H, W), 255, np.uint8), M, (W, H), flags=cv2.INTER_LINEAR, borderValue=0)
valid = cv2.erode(valid, np.ones((9, 9), np.uint8)).astype(np.float32) / 255
ws = [cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE) for f in fs]
# 2. where it moves: the mean absolute change frame to frame, smoothed
acc = np.zeros((H, W), np.float32)
for i in range(1, len(ws)):
    acc += np.abs(cv2.cvtColor(ws[i], cv2.COLOR_RGB2GRAY).astype(np.float32) - cv2.cvtColor(ws[i - 1], cv2.COLOR_RGB2GRAY).astype(np.float32))
acc /= max(1, len(ws) - 1)
acc = cv2.GaussianBlur(acc, (0, 0), 6)
t = float(np.percentile(acc, 50)) + a.keep * float(acc.std())
move = (acc > t).astype(np.float32)
if a.allow:
    allow = np.zeros((H, W), np.float32)
    for b in a.allow:
        x, y, w, h = [float(v) for v in b.split(',')]
        allow[int(y * H):int((y + h) * H), int(x * W):int((x + w) * W)] = 1
    move = allow
# also not where the video drifts far from the painting (a warped building would)
drift = np.mean([np.abs(w.astype(np.float32) - st.astype(np.float32)).mean(axis=2) for w in ws[:: max(1, len(ws) // 12)]], axis=0)
move *= (cv2.GaussianBlur(drift, (0, 0), 6) < (40 if a.allow else 48)).astype(np.float32)
if not a.allow:
    move = cv2.morphologyEx(move, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    move = cv2.dilate(move, np.ones((15, 15), np.uint8))
for b in a.still_box:
    x, y, w, h = [float(v) for v in b.split(',')]
    move[int(y * H):int((y + h) * H), int(x * W):int((x + w) * W)] = 0
move *= valid
move = cv2.GaussianBlur(move, (0, 0), 14)
move = np.clip(move * 1.4, 0, 1)
still_alpha = 1 - move
print('moving share', round(float(move.mean()), 3))
# the mask at the still's own size (alpha = the still shows)
S = Image.open(a.still); sw, sh = S.size
mask = Image.fromarray((still_alpha * 255).astype(np.uint8)).resize((sw // 2, sh // 2), Image.LANCZOS)
rgba = Image.new('RGBA', mask.size, (255, 255, 255, 0)); rgba.putalpha(mask)
rgba.save(a.out + '-mask.png', optimize=True)
# 3. seamless loop: crossfade the last `fade` seconds into the first
n = len(ws); fl = int(a.fade * FPS)
outf = ws
if n > 2 * fl:
    outf = ws[fl:n - fl] + [((ws[n - fl + i].astype(np.float32) * (1 - (i + 1) / (fl + 1)) + ws[i].astype(np.float32) * ((i + 1) / (fl + 1)))).astype(np.uint8) for i in range(fl)]
    # the clip now starts at frame fl and ends blending into frames 0..fl-1 → the next pass starts at fl again: seamless
tmp = a.out + '.tmp.mp4'
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', '-pix_fmt', 'yuv420p', tmp], stdin=subprocess.PIPE)
for f in outf:
    p.stdin.write(f.tobytes())
p.stdin.close(); p.wait()
# 4. small encodes
for crf in (24, 27, 30, 33):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-an', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', str(crf), '-preset', 'slow', '-movflags', '+faststart', a.out + '.mp4'], check=True)
    if os.path.getsize(a.out + '.mp4') <= 800_000: break
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '38', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', a.out + '.webm'], check=True)
os.remove(tmp)
print(a.out, os.path.getsize(a.out + '.mp4'), os.path.getsize(a.out + '.webm'), os.path.getsize(a.out + '-mask.png'))
