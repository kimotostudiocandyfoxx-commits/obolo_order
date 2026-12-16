"""Eye measures with YuNet (OpenCV) on painted pictures (design/spec/planet-mini-3d.md, head size gate).
python3 eyes.py MODEL.onnx pic [...] -> one JSON line per picture: interocular px, eye centre y, alpha bbox, eye-to-feet.
Small chibi faces are upscaled until a face is found (the painted face is big and simple)."""
import sys, json
import cv2, numpy as np
from PIL import Image
model = sys.argv[1]
for f in sys.argv[2:]:
    im = Image.open(f).convert('RGBA'); a = np.asarray(im)
    al = a[..., 3] > 40
    if al.all():  # an opaque view on white: the figure is what is not paper-white
        al = a[..., :3].astype(int).sum(2) < 735
    ys = np.where(al.any(1))[0]; xs = np.where(al.any(0))[0]
    rgb = np.asarray(Image.alpha_composite(Image.new('RGBA', im.size, (255, 255, 255, 255)), im).convert('RGB'))[:, :, ::-1].copy()
    best = None
    for s in (1.0, 2.0, 3.0):
        img = cv2.resize(rgb, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC) if s != 1 else rgb
        det = cv2.FaceDetectorYN.create(model, '', (img.shape[1], img.shape[0]), 0.5, 0.3, 50)
        _, faces = det.detect(img)
        if faces is not None and len(faces):
            fc = max(faces, key=lambda r: r[-1]); fc = fc / s; fc[-1] *= s
            best = fc; break
    if best is None:
        print(json.dumps({'file': f, 'face': None})); continue
    rx, ry, lx, ly = best[4], best[5], best[6], best[7]
    io = float(np.hypot(lx - rx, ly - ry)); ey = float((ry + ly) / 2)
    print(json.dumps({'file': f.split('/')[-1], 'score': round(float(best[-1]), 2), 'io': round(io, 1), 'eyeY': round(ey, 1), 'top': int(ys[0]), 'bottom': int(ys[-1]), 'io_per_eye_to_feet': round(io / (ys[-1] - ey), 4), 'io_per_height': round(io / (ys[-1] - ys[0]), 4), 'eye_frac_from_bottom': round((ys[-1] - ey) / (ys[-1] - ys[0]), 4)}))
