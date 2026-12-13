"""Likeness score (client 2026-12-13: the women's swaps did not look like the person). OpenCV YuNet finds the face,
SFace embeds it, the cosine between the person's photo and the painting is the score. Paintings are a different domain
than photos, so the absolute numbers are low; the pass line is calibrated on the men's swaps the client accepted.
usage: score.py MODELS_DIR photo.jpg painting.jpg [painting2.jpg ...]  → prints one line per painting"""
import sys, cv2, numpy as np

M = sys.argv[1]
det = cv2.FaceDetectorYN.create(f'{M}/face_detection_yunet_2023mar.onnx', '', (320, 320), 0.45, 0.3, 5000)
rec = cv2.FaceRecognizerSF.create(f'{M}/face_recognition_sface_2021dec.onnx', '')


def emb(path, crop_top=None):
    im = cv2.imread(path)
    if crop_top:  # a full-body painting: look only at the top part, scaled up so the small head is found
        h, w = im.shape[:2]; im = im[: int(h * crop_top)]
        im = cv2.resize(im, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    h, w = im.shape[:2]
    det.setInputSize((w, h))
    _, faces = det.detect(im)
    if faces is None or len(faces) == 0:
        return None
    f = max(faces, key=lambda r: r[2] * r[3])
    al = rec.alignCrop(im, f)
    return rec.feature(al)


if __name__ == '__main__':
    ref = emb(sys.argv[2])
    for p in sys.argv[3:]:
        e = emb(p, crop_top=None if "canon" in p or "swap" in p else 0.45)
        s = None if e is None or ref is None else rec.match(ref, e, cv2.FaceRecognizerSF_FR_COSINE)
        print(f'{p.split("/")[-1]}\t{"noface" if s is None else f"{s:.3f}"}')
