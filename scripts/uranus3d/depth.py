"""Depth of the Uranus pictures (client 2026-12-14, 天王星を3Dで試す): Depth Anything V2 Base (Apache-2.0) in ONNX Runtime
on the runner's CPU. Writes a 16-bit grey PNG per picture (white = near) to design/style-ac/uranus3d/lab/out/depth-<name>.png.
Usage: python depth.py model.onnx out_dir pic1 [pic2 ...]"""
import os
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image

MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)


def run(sess, path, out_dir):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    # the model's patches are 14 px: keep the picture's shape, long side 1022
    s = 1022 / max(w, h)
    W = max(14, round(w * s / 14) * 14)
    H = max(14, round(h * s / 14) * 14)
    x = (np.asarray(im.resize((W, H), Image.BICUBIC), np.float32) / 255 - MEAN) / STD
    x = x.transpose(2, 0, 1)[None]
    name = sess.get_inputs()[0].name
    d = sess.run(None, {name: x})[0].squeeze()
    d = (d - d.min()) / max(1e-6, d.max() - d.min())
    out = Image.fromarray((d * 65535).astype(np.uint16)).resize((w, h), Image.BICUBIC)
    base = os.path.splitext(os.path.basename(path))[0]
    out.save(os.path.join(out_dir, f'depth-{base}.png'))
    print('depth', base, W, H)


def main():
    model, out_dir, *pics = sys.argv[1:]
    os.makedirs(out_dir, exist_ok=True)
    sess = ort.InferenceSession(model, providers=['CPUExecutionProvider'])
    for p in pics:
        if os.path.exists(p):
            run(sess, p, out_dir)


if __name__ == '__main__':
    main()
