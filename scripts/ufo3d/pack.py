"""Mars UFO 3D (client 2026-12-12): make Hunyuan's GLB light enough for a phone. The ~20 MB is almost all one PNG
texture; it becomes a JPEG (default 1536 px, q84). Geometry is kept as is (about 50k triangles, ~1.2 MB).
Usage: python3 pack.py in.glb out.glb [size] [quality]"""
import io, json, struct, sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
size = int(sys.argv[3]) if len(sys.argv) > 3 else 1536
q = int(sys.argv[4]) if len(sys.argv) > 4 else 84
b = open(src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl])
o = 20 + jl
bl = struct.unpack('<I', b[o:o + 4])[0]
binc = b[o + 8:o + 8 + bl]
views = j['bufferViews']
img_views = {im['bufferView'] for im in j.get('images', [])}
out = bytearray()
newviews = []
for i, v in enumerate(views):
    data = binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    if i in img_views:
        im = Image.open(io.BytesIO(data)).convert('RGB')
        if max(im.size) > size:
            im = im.resize((size, size * im.height // im.width), Image.LANCZOS)
        bio = io.BytesIO()
        im.save(bio, 'JPEG', quality=q, optimize=True, progressive=False)
        data = bio.getvalue()
    while len(out) % 4:
        out.append(0)
    nv = {k: val for k, val in v.items() if k not in ('byteOffset', 'byteLength')}
    nv['byteOffset'] = len(out)
    nv['byteLength'] = len(data)
    newviews.append(nv)
    out += data
for im in j.get('images', []):
    im['mimeType'] = 'image/jpeg'
j['bufferViews'] = newviews
while len(out) % 4:
    out.append(0)
j['buffers'] = [{'byteLength': len(out)}]
# no specular extension needed (our own cel shader reads only the colour texture)
j.pop('extensionsUsed', None)
for m in j.get('materials', []):
    m.pop('extensions', None)
js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4:
    js += b' '
total = 12 + 8 + len(js) + 8 + len(out)
with open(dst, 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, total))
    f.write(struct.pack('<I4s', len(js), b'JSON') + js)
    f.write(struct.pack('<I4s', len(out), b'BIN\x00') + bytes(out))
print(dst, round(total / 1024), 'KB')
