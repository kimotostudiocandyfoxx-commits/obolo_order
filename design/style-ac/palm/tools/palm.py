"""Find the open palm (the character's left hand = right side of the picture) in each persona PNG.
Writes <name>.palm.json: {"x":..,"y":..} normalised = the point just above the palm where an item floats,
plus "palm" (palm centre), "size" (hand size, normalised to width), "method" and "score"."""
import sys, json, os, numpy as np
from PIL import Image
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
M = os.path.join(os.path.dirname(__file__), '..', 'mpmodels')
hand = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=os.path.join(M, 'hand.task')), num_hands=4, min_hand_detection_confidence=0.2, min_hand_presence_confidence=0.2))
pose = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=os.path.join(M, 'pose.task')), min_pose_detection_confidence=0.2))

def load(p):
    im = Image.open(p).convert('RGBA')
    bg = Image.new('RGBA', im.size, (128, 128, 128, 255)); bg.alpha_composite(im)
    return im, np.array(bg.convert('RGB'))

def silhouette(alpha):
    # fallback: the right-most bump of the silhouette between 30% and 70% of the figure's height
    ys, xs = np.nonzero(alpha > 128)
    top, bot = ys.min(), ys.max(); H = bot - top
    best = None
    for y in range(int(top + .3 * H), int(top + .7 * H)):
        row = np.nonzero(alpha[y] > 128)[0]
        if len(row) and (best is None or row.max() > best[0]): best = (row.max(), y)
    x, y = best
    # walk up from that point to the top of the hand
    col = alpha[:, max(0, x - 15):x + 1].max(axis=1)
    yy = y
    while yy > 0 and col[yy - 1] > 128: yy -= 1
    return x - 0.03 * alpha.shape[1], yy

def find(p):
    im, rgb = load(p); w, h = im.size; alpha = np.array(im)[:, :, 3]
    img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
    r = hand.detect(img)
    cands = []
    for lm, hd in zip(r.hand_landmarks, r.handedness):
        pts = np.array([[q.x * w, q.y * h] for q in lm])
        palm = pts[[0, 5, 9, 13, 17]].mean(0)
        size = np.linalg.norm(pts[0] - pts[9])
        cands.append((palm[0], palm, size, hd[0].score, pts))
    pr = pose.detect(img)
    wrist = None
    if pr.pose_landmarks:
        L = pr.pose_landmarks[0]
        # character's left wrist (15) / left index (19): the hand on the picture's right
        a, b = L[15], L[19]
        if a.visibility > .3: wrist = np.array([(a.x + b.x) / 2 * w, (a.y + b.y) / 2 * h])
    out = None
    right = [c for c in cands if c[0] > w * 0.45]
    if right:
        c = max(right, key=lambda c: c[0])
        palm, size = c[1], c[2]
        out = dict(method='hand', score=round(float(c[3]), 2), palm=palm, size=size)
    elif wrist is not None and wrist[0] > w * 0.45:
        out = dict(method='pose', score=None, palm=wrist, size=w * 0.06)
    else:
        x, y = silhouette(alpha); out = dict(method='silhouette', score=None, palm=np.array([x, y + w * 0.02]), size=w * 0.06)
    palm, size = out['palm'], out['size']
    anchor = np.array([palm[0], palm[1] - 1.1 * size])  # the item floats a little above the palm
    return dict(x=round(float(anchor[0] / w), 4), y=round(float(anchor[1] / h), 4),
                palm=[round(float(palm[0] / w), 4), round(float(palm[1] / h), 4)], size=round(float(size / w), 4),
                method=out['method'], score=out['score'])

if __name__ == '__main__':
    for p in sys.argv[1:]:
        d = find(p)
        json.dump(d, open(p.replace('.alpha.png', '.palm.json'), 'w'))
        print(os.path.basename(p), d)
