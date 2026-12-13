# small colour helpers shared by the persona v5 bake tools (sRGB <-> CIE Lab, skin / teal pixel tests)
import numpy as np
def to_lab(rgb):
    c = rgb / 255.0; c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def hsv(rgb):
    r, g, b = [rgb[..., i] / 255.0 for i in range(3)]
    mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b); d = mx - mn
    h = np.zeros_like(mx); m = d > 1e-6
    rr = m & (mx == r); gg = m & (mx == g) & ~rr; bb = m & ~rr & ~gg
    h[rr] = ((g - b)[rr] / d[rr]) % 6; h[gg] = (b - r)[gg] / d[gg] + 2; h[bb] = (r - g)[bb] / d[bb] + 4
    return h * 60, np.where(mx > 0, d / np.maximum(mx, 1e-6), 0), mx
def skin(rgba):
    rgb = rgba[..., :3].astype(float); a = rgba[..., 3]
    mx, mn = rgb.max(-1), rgb.min(-1); sat = (mx - mn) / np.maximum(mx, 1)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return (a > 200) & (r > g) & (g > b * 0.85) & (sat > 0.10) & (sat < 0.68) & (mx > 55) & (r - b > 12)
def teal(rgba):
    h, s, v = hsv(rgba[..., :3].astype(float))
    return (rgba[..., 3] > 30) & (h > 158) & (h < 200) & (s > 0.28) & (v > 0.18)
def magenta(rgb):
    h, s, v = hsv(rgb.astype(float))
    return (h > 280) & (h < 342) & (s > 0.42) & (v > 0.30)
