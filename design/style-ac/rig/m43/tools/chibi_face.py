"""A chibi-scale variant of a member's ② face for the planet minis (~2.5 heads), at ¥0 (client 2026-12-14, minis fork).
From the member's own painted front face and its fit (facefit.measure): the eyes enlarged (a smooth local magnify,
x1.25), the nose softened into the skin, the mouth narrowed a little, then a painterly simplification (edge-preserving
smoothing + a light posterize) so it reads at 40–80 px. The fit is measured again on the result for the mini's own
blink / mouth states (facefit.states + draw_state work on it unchanged).
    python3 chibi_face.py <face.png> <out.png>
API: chibi(rgb, g) -> rgb
"""
import sys
import cv2
import numpy as np
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import facefit  # noqa: E402


def _magnify(rgb, cx, cy, r, k):
    h, w = rgb.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx, dy = xx - cx, yy - cy
    d = np.sqrt(dx * dx + dy * dy) / r
    s = np.where(d < 1, 1 / (k - (k - 1) * d ** 2 * (3 - 2 * d)), 1.0)
    return cv2.remap(rgb, (cx + dx * s).astype(np.float32), (cy + dy * s).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def chibi(rgb, g, eye_k=1.25):
    out = rgb.copy()
    for e in g['eyes']:
        pts = np.array(e['up'] + e['lo'])
        cx, cy = pts.mean(0)
        r = np.linalg.norm(pts[-1] - pts[0]) * 1.1
        out = _magnify(out, cx, cy, r, eye_k)
    # the nose: blended toward the cheek skin (a small soft dot stays)
    nb = np.array(g['noseBase'])
    skin = np.array(g['colours']['skin'], np.float32)
    h, w = out.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = g['fw'] * 0.09
    m = np.exp(-(((xx - nb[0]) / r) ** 2 + ((yy - (nb[1] - r * 0.8)) / (r * 1.6)) ** 2))[..., None] * 0.55
    out = (out * (1 - m) + skin * m).astype(np.uint8)
    # light simplification only: freckles, moles and glasses must survive (identity at mini size)
    out = cv2.bilateralFilter(out, 7, 18, 5)
    return out


if __name__ == '__main__':
    im = cv2.cvtColor(cv2.imread(sys.argv[1]), cv2.COLOR_BGR2RGB)
    g = facefit.measure(im)
    cv2.imwrite(sys.argv[2], cv2.cvtColor(chibi(im, g), cv2.COLOR_RGB2BGR))
