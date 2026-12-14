#!/usr/bin/env python3
"""Paint3D template step: take the colour texture out of a GLB, and put a (repainted) texture back in.

  glbtex.py extract model.glb atlas.png            # the base colour texture as PNG
  glbtex.py pack model.glb tex.jpg out.glb [1536]  # replace it with tex (JPEG, longest side N px), drop the PBR extras

Works on single-texture GLBs as Hunyuan 3D (Runware) makes them; bought models with several materials: one atlas per
material (run extract per image index with IDX=n).
"""
import io, json, os, struct, sys
from PIL import Image

def read(path):
    b = open(path, 'rb').read()
    assert b[:4] == b'glTF', 'not a GLB'
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    o = 20 + jl
    bl = struct.unpack('<I', b[o:o + 4])[0]
    return j, bytearray(b[o + 8:o + 8 + bl])

def write(path, j, bin_):
    while len(bin_) % 4: bin_ += b'\0'
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    out = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(bin_))
    out += struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(bin_)) + b'BIN\0' + bytes(bin_)
    open(path, 'wb').write(out)

def main():
    cmd, src = sys.argv[1], sys.argv[2]
    j, bin_ = read(src)
    idx = int(os.environ.get('IDX', '0'))
    img = j['images'][idx]
    bv = j['bufferViews'][img['bufferView']]
    s = bv.get('byteOffset', 0)
    if cmd == 'extract':
        Image.open(io.BytesIO(bin_[s:s + bv['byteLength']])).convert('RGB').save(sys.argv[3])
        return
    tex, dst = sys.argv[3], sys.argv[4]
    size = int(sys.argv[5]) if len(sys.argv) > 5 else 1536
    im = Image.open(tex).convert('RGB')
    if max(im.size) != size: im = im.resize((size, size), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=88); data = buf.getvalue()
    # rebuild the binary: every other view keeps its bytes, the image view gets the new JPEG at the end
    views = j['bufferViews']
    nb = bytearray(); remap = {}
    for i, v in enumerate(views):
        if i == img['bufferView']: continue
        while len(nb) % 4: nb += b'\0'
        o = v.get('byteOffset', 0)
        remap[i] = len(nb); nb += bin_[o:o + v['byteLength']]
    while len(nb) % 4: nb += b'\0'
    remap[img['bufferView']] = len(nb); nb += data
    for i, v in enumerate(views): v['byteOffset'] = remap[i]
    views[img['bufferView']]['byteLength'] = len(data)
    img['mimeType'] = 'image/jpeg'
    j['buffers'][0]['byteLength'] = len(nb)
    for m in j.get('materials', []):
        m.get('extensions', {}).pop('KHR_materials_specular', None)
        if not m.get('extensions'): m.pop('extensions', None)
    j['extensionsUsed'] = [e for e in j.get('extensionsUsed', []) if e != 'KHR_materials_specular']
    if not j['extensionsUsed']: j.pop('extensionsUsed')
    write(dst, j, nb)
    print(dst, os.path.getsize(dst))

main()
