"""Body geometry, measured automatically (v7: no hand-measured ellipses needed for new bodies).
YuNet finds the template face on the body; from its box we derive the head ellipse (cx, cy, rx, ry), the neck and the
eye line; and a yaw proxy (nose offset from the eye midpoint / eye distance) used by the QA gate."""
import os
import cv2
import numpy as np

M = os.environ.get('FACE_MODELS', '/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/p7/models')
_det = None


def det():
    global _det
    if _det is None:
        _det = cv2.FaceDetectorYN.create(f'{M}/face_detection_yunet_2023mar.onnx', '', (320, 320), 0.5, 0.3, 5000)
    return _det


def faces(im, scale=2.0, top=None):
    """all faces (x, y, w, h, 5 landmarks, score) in original pixel coords; top = only look at the top fraction"""
    src = im if top is None else im[: int(im.shape[0] * top)]
    big = cv2.resize(src, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    h, w = big.shape[:2]
    d = det()
    d.setInputSize((w, h))
    _, fs = d.detect(big)
    if fs is None:
        return []
    return [np.concatenate([f[:14] / scale, f[14:15]]) for f in fs]


def best_face(im, top=None):
    fs = faces(im, top=top)
    if not fs:
        return None
    good = [f for f in fs if f[14] >= 0.8] or fs
    return max(good, key=lambda f: (f[14] >= 0.8, f[2] * f[3] * f[14]))


def yaw(f):
    """nose x offset from the eye midpoint, in eye distances (+ = nose toward image right)"""
    rex, rey, lex, ley, nx, ny = f[4], f[5], f[6], f[7], f[8], f[9]
    mid = (rex + lex) / 2
    ed = max(1.0, np.hypot(lex - rex, ley - rey))
    return float((nx - mid) / ed)


def head_from_face(f):
    """(cx, cy, rx, ry, neck half-width, neck bottom) from a face box, matching the hand-measured concepts4 ellipses"""
    x, y, w, h = f[:4]
    cx = x + w / 2
    cy = y + h * 0.50
    rx = w * 0.64
    ry = h * 0.70
    return (int(cx), int(cy), int(rx), int(ry), int(w * 0.28), int(y + h * 1.55))


if __name__ == '__main__':
    import sys, json
    for p in sys.argv[1:]:
        im = cv2.imread(p)
        f = best_face(im, top=0.45)
        print(p, None if f is None else (head_from_face(f), round(yaw(f), 3), round(float(f[14]), 2)))
