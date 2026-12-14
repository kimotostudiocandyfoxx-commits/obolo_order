"""A member's face for the painted rig (client 2026-12-14): the face painted into the hood once per view (the start-look
swap), softened into the painting (persona-system concepts6 paintmatch, the gentle v4 pass), cut to the rig's face window,
and its eyes and mouth found once (YuNet) so blink and mouth sit on THAT face.
    YUNET=.../face_detection_yunet_2023mar.onnx python3 face.py <char> <person> <view> <swapped head jpg> <x0,y0,x1,y1 of the head crop> <view png> <paintmatch.py>
"""
import json, os, subprocess, sys
import cv2
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
char, person, view, src, box, vimg, pm_tool = sys.argv[1:8]
x0, y0, x1, y1 = map(int, box.split(','))
rigp = os.path.join(ROOT, 'apps/web/public/rig', char, 'rig.json')
rig = json.load(open(rigp))
v = rig['views'][view]
part = [p for p in v['parts'] if p['id'] == 'face'][0]
base = cv2.imread(os.path.join(ROOT, vimg), cv2.IMREAD_UNCHANGED)
comp = base[..., :3].copy()
comp[y0:y1, x0:x1] = cv2.resize(cv2.imread(os.path.join(ROOT, src)), (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA)
X, Y, W, H = part['x'], part['y'], part['w'], part['h']
# landmarks on the swapped face (YuNet, 2x up)
s = 3.0
crop = comp[max(0, Y - 40):Y + H + 40, max(0, X - 40):X + W + 40]
big = cv2.resize(crop, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
det = cv2.FaceDetectorYN.create(os.environ['YUNET'], '', (big.shape[1], big.shape[0]), 0.3, 0.3, 50)
_, faces = det.detect(big)
ox, oy = max(0, X - 40), max(0, Y - 40)
m = np.zeros(comp.shape[:2], np.uint8)
at = {}
if faces is not None and len(faces):
    f = max(faces, key=lambda r: r[2] * r[3]) / s
    re_, le, nt, rm, lm = [(float(f[i] + ox), float(f[i + 1] + oy)) for i in (4, 6, 8, 10, 12)]
    eye_d = float(np.hypot(le[0] - re_[0], le[1] - re_[1]))
    mouth = ((rm[0] + lm[0]) / 2, (rm[1] + lm[1]) / 2)
    at = {'eyes': [[round(re_[0], 1), round(re_[1], 1)], [round(le[0], 1), round(le[1], 1)]], 'eyeW': round(eye_d * 0.5, 1), 'mouth': [round(mouth[0], 1), round(mouth[1], 1)], 'mouthW': round(float(np.hypot(lm[0] - rm[0], lm[1] - rm[1])) * 0.8, 1)}
    cx, cy = (re_[0] + le[0]) / 2, (re_[1] + mouth[1]) / 2
    cv2.ellipse(m, (int(cx), int(cy)), (int(eye_d * 1.05), int(eye_d * 1.3)), 0, 0, 360, 255, -1)
    sk = comp[int(re_[1] + eye_d * 0.35):int(re_[1] + eye_d * 0.5), int(re_[0]):int(le[0])].reshape(-1, 3).mean(0)
    at['skin'] = [int(sk[2]), int(sk[1]), int(sk[0])]
else:
    print('no face found', person, view)
    cv2.ellipse(m, (int(X + W / 2), int(Y + H / 2)), (int(W * 0.42), int(H * 0.46)), 0, 0, 360, 255, -1)
tmp = '/tmp/claude-0/rigscratch'
cv2.imwrite(f'{tmp}/comp.png', comp)
cv2.imwrite(f'{tmp}/mask.png', m)
subprocess.run(['python3', pm_tool, f'{tmp}/comp.png', f'{tmp}/mask.png', f'{tmp}/pm.png', 'v4'], check=True, capture_output=True)
pm = cv2.imread(f'{tmp}/pm.png')
a = cv2.GaussianBlur(m, (0, 0), 4)
out = np.dstack([pm[Y:Y + H, X:X + W], a[Y:Y + H, X:X + W]])
d = os.path.join(ROOT, 'apps/web/public/rig', char, 'faces')
os.makedirs(d, exist_ok=True)
cv2.imwrite(f'{d}/{person}-{view}.webp', out, [cv2.IMWRITE_WEBP_QUALITY, 92])
jp = f'{d}/{person}.json'
j = json.load(open(jp)) if os.path.exists(jp) else {}
j[view] = at
json.dump(j, open(jp, 'w'))
print(person, view, at)
