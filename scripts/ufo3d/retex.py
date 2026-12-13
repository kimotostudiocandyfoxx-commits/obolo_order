"""Mars UFO 3D (client 2026-12-13): put a repainted colour texture into a packed GLB (pack.py's output), keeping the
geometry and the UV layout. The repaint is the same atlas painted again in the AC touch (design/style-ac-ufotex-queue);
`--grade` pulls the 3D maker's pink haze back toward the painting's plum and copper, the thin neon lines kept.
Usage: python3 retex.py in.glb texture.jpg out.glb [--size 1536] [--q 84] [--grade]"""
import argparse, io, json, struct
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('tex'); ap.add_argument('dst')
ap.add_argument('--size', type=int, default=1536); ap.add_argument('--q', type=int, default=84)
ap.add_argument('--grade', action='store_true')
a = ap.parse_args()


def grade(im):
    x = np.asarray(im).astype(np.float32) / 255
    r, g, b = x[..., 0], x[..., 1], x[..., 2]
    mx = x.max(-1); mn = x.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-4)
    # magenta haze: red and blue both well above green, not a bright neon line (the lines stay as painted)
    mag = np.clip(((r + b) / 2 - g - 0.08) * 4, 0, 1) * np.clip((0.82 - mx) * 4, 0, 1)
    lum = (0.299 * r + 0.587 * g + 0.114 * b)[..., None]
    plum = np.stack([lum[..., 0] * 0.95, lum[..., 0] * 0.78, lum[..., 0] * 1.12], -1)
    y = x * (1 - mag[..., None] * 0.55) + plum * (mag[..., None] * 0.55)
    # a little more contrast between dark metal and the bright streaks
    y = np.clip((y - 0.42) * 1.12 + 0.4, 0, 1)
    return Image.fromarray((y * 255).astype(np.uint8))


b = open(a.src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl])
o = 20 + jl
bl = struct.unpack('<I', b[o:o + 4])[0]
binc = b[o + 8:o + 8 + bl]
img_views = {im['bufferView'] for im in j.get('images', [])}
assert len(img_views) == 1, 'one colour texture expected'
im = Image.open(a.tex).convert('RGB').resize((a.size, a.size), Image.LANCZOS)
if a.grade:
    im = grade(im)
bio = io.BytesIO(); im.save(bio, 'JPEG', quality=a.q, optimize=True); newtex = bio.getvalue()
out = bytearray(); views = []
for i, v in enumerate(j['bufferViews']):
    data = newtex if i in img_views else binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    while len(out) % 4: out.append(0)
    nv = {k: val for k, val in v.items() if k not in ('byteOffset', 'byteLength')}
    nv['byteOffset'] = len(out); nv['byteLength'] = len(data); views.append(nv); out += data
for x in j.get('images', []): x['mimeType'] = 'image/jpeg'
j['bufferViews'] = views
while len(out) % 4: out.append(0)
j['buffers'] = [{'byteLength': len(out)}]
js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
total = 12 + 8 + len(js) + 8 + len(out)
with open(a.dst, 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, total))
    f.write(struct.pack('<I4s', len(js), b'JSON') + js)
    f.write(struct.pack('<I4s', len(out), b'BIN\x00') + bytes(out))
print(a.dst, round(total / 1024), 'KB')
