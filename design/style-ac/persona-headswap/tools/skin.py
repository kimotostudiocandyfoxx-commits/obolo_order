# match the visible skin outside the repainted head (hands, wrists) to the new face's skin tone, in code
# usage: skin.py body.alpha.png mask.png result.alpha.png out.png
import sys, numpy as np
from PIL import Image
def to_lab(rgb):
    c = rgb / 255.0; c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def from_lab(lab):
    fy = (lab[..., 0] + 16) / 116; fx = fy + lab[..., 1] / 500; fz = fy - lab[..., 2] / 200
    f = np.stack([fx, fy, fz], -1); xyz = np.where(f ** 3 > 0.008856, f ** 3, (f - 16 / 116) / 7.787) * np.array([0.95047, 1.0, 1.08883])
    M = np.array([[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]])
    c = xyz @ M.T; c = np.where(c > 0.0031308, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055, 12.92 * c)
    return np.clip(c * 255, 0, 255)
def skin_pixels(rgba, region):
    rgb = rgba[..., :3].astype(float); a = rgba[..., 3]
    mx, mn = rgb.max(-1), rgb.min(-1); sat = (mx - mn) / np.maximum(mx, 1)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    sk = region & (a > 230) & (r > g) & (g > b * 0.85) & (sat > 0.12) & (sat < 0.65) & (mx > 60) & (r - b > 15)
    return sk
body = np.array(Image.open(sys.argv[1]).convert('RGBA')); mask = np.array(Image.open(sys.argv[2]).convert('L')) > 127
res = np.array(Image.open(sys.argv[3]).convert('RGBA').resize(body.shape[1::-1]))
ys, xs = np.where(mask); y0, y1 = ys.min(), ys.max(); cy = (y0 + y1) // 2
face = np.zeros_like(mask); face[y0 + (y1 - y0) // 5: y0 + (y1 - y0) * 3 // 5, xs.min(): xs.max()] = True; face &= mask
lb, lr = to_lab(body[..., :3].astype(float)), to_lab(res[..., :3].astype(float))
sb, sr = skin_pixels(body, face), skin_pixels(res, face)
if sb.sum() < 200 or sr.sum() < 200: print('few skin pixels', sb.sum(), sr.sum()); Image.fromarray(res).save(sys.argv[4]); sys.exit()
mb, mr = np.median(lb[sb], 0), np.median(lr[sr], 0)
# hands etc: outside the mask, in the body picture close to its old skin colour
cand = skin_pixels(res, ~mask)  # only skin-like pixels outside the head (hands, wrists), never a cream or white outfit
d = np.linalg.norm(lr - mb, axis=-1)
w = np.clip(1 - (d - 8) / 8, 0, 1) * cand
out = lr + w[..., None] * (mr - mb)
rgb = res[..., :3] * (1 - w[..., None]) + from_lab(out) * w[..., None]
res[..., :3] = rgb.astype(np.uint8)
Image.fromarray(res).save(sys.argv[4])
print('old skin', mb.round(1), 'new skin', mr.round(1), 'pixels shifted', int((w > 0.3).sum()))
