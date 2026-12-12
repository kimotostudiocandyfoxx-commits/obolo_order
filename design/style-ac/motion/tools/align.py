"""align.py video still out.mp4 — warps every frame of a Seedance loop back onto the still it was made from (Seedance
zooms ~1–3 % and may shift), so the video sits exactly on the poster and on the app's tap targets; the thin edge the warp
leaves empty is filled from the still with a soft seam. Writes a lossless-ish intermediate for enc.sh."""
import sys, subprocess, numpy as np, cv2
from PIL import Image
vid, still, out = sys.argv[1:4]
W, H = 640, 960
st = np.array(Image.open(still).convert('RGB').resize((W, H), Image.LANCZOS))
def frames():
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', vid, '-vf', f'scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    while True:
        b = p.stdout.read(W * H * 3)
        if len(b) < W * H * 3: break
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
fs = list(frames())
g0 = cv2.cvtColor(fs[0], cv2.COLOR_RGB2GRAY); gs = cv2.cvtColor(st, cv2.COLOR_RGB2GRAY)
orb = cv2.ORB_create(4000); k1, d1 = orb.detectAndCompute(gs, None); k2, d2 = orb.detectAndCompute(g0, None)
m = sorted(cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True).match(d1, d2), key=lambda x: x.distance)[:500]
M, _ = cv2.estimateAffinePartial2D(np.float32([k2[x.trainIdx].pt for x in m]), np.float32([k1[x.queryIdx].pt for x in m]))  # video → still
print('video→still', np.round(M, 4).tolist())
valid = cv2.warpAffine(np.full((H, W), 255, np.uint8), M, (W, H), flags=cv2.INTER_LINEAR, borderValue=0)
valid = cv2.erode(valid, np.ones((5, 5), np.uint8))
alpha = cv2.GaussianBlur(valid.astype(np.float32) / 255, (0, 0), 8)[..., None]
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', '-pix_fmt', 'yuv420p', out], stdin=subprocess.PIPE)
for f in fs:
    w = cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    p.stdin.write((w * alpha + st * (1 - alpha)).astype(np.uint8).tobytes())
p.stdin.close(); p.wait()
