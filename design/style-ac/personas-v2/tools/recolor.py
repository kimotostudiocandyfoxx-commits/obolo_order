# 差し色の塗り替え（コードだけ・0円）：ティール(#19D3E6)の部分だけを見つけて、選んだ色に色相・彩度・明るさを合わせる
# usage: python3 -I recolor.py in.alpha.png out_prefix  -> out_prefix-<name>.png for every swatch in saturn.json
import sys, json, numpy as np
from PIL import Image, ImageFilter
SW = json.load(open(sys.argv[3] if len(sys.argv) > 3 else 'design/style-ac/personas-v2/saturn.json'))['accentSwatches']
def hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1); d = mx - mn + 1e-6
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, np.where(mx > 0, d / (mx + 1e-6), 0), mx
def rgb(h, s, v):
    c = v * s; x = c * (1 - abs((h / 60) % 2 - 1)); m = v - c; z = np.zeros_like(h)
    k = (h // 60).astype(int) % 6
    R = np.choose(k, [c, x, z, z, x, c]); G = np.choose(k, [x, c, c, x, z, z]); B = np.choose(k, [z, z, x, c, c, x])
    return np.stack([R + m, G + m, B + m], -1)
def mask_of(im):
    a = np.asarray(im).astype(float) / 255; h, s, v = hsv(a[..., :3])
    m = ((h > 165) & (h < 205) & (s > .30) & (v > .22) & (a[..., 3] > .05)).astype(float)
    # soften: grow a little and feather so brush edges recolour smoothly
    mi = Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.6))
    return np.asarray(mi).astype(float) / 255, h, s, v, a
def recolor(im, hexc):
    m, h, s, v, a = mask_of(im)
    t = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
    th, ts, tv = [float(np.ravel(x)[0]) for x in hsv(t[None, None, :])]
    base = np.array([0x19, 0xD3, 0xE6], float) / 255; bh, bs, bv = [float(np.ravel(x)[0]) for x in hsv(base[None, None, :])]
    ns = np.clip(s * (ts / bs), 0, 1); nv = np.clip(v * (tv / bv), 0, 1)
    out = rgb(np.full_like(h, th), ns, nv)
    res = a[..., :3] * (1 - m[..., None]) + out * m[..., None]
    return Image.fromarray((np.dstack([res, a[..., 3]]) * 255).clip(0, 255).astype('uint8'), 'RGBA'), float(m.mean())
if __name__ == '__main__':
    im = Image.open(sys.argv[1]).convert('RGBA')
    for name, hx in SW:
        o, cov = recolor(im, hx); o.save(f'{sys.argv[2]}-{hx[1:]}.png')
    print('accent coverage', round(cov * 100, 2), '%')
