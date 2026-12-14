"""Cut the brush UI kit's ink shapes out of the brush atlas (apps/web/public/brush) into their own white-on-clear WebP
files in apps/web/public/brushui/ (CSS masks / canvas sprites). Run from apps/web:  python3 ../../design/quality/tools/cut.py
Prints the [w, h] table for lib/brushui/sprites.ts."""
import json
from PIL import Image

m = json.load(open('public/brush/atlas.json'))
sheets = [Image.open('public/brush/' + s['src']).convert('RGBA') for s in m['sheets']]
WANT = {
    'slab': ['mid-bold-mid-0', 'mid-bold-mid-1', 'mid-bold-mid-2', 'mid-bold-mid-3', 'mid-bold-mid-4', 'mid-bold-mid-5'],
    'band': ['bold-bold-long-0', 'bold-bold-long-1', 'bold-bold-long-2', 'bold-bold-long-3'],
    'dry': ['dry-dry-0', 'dry-dry-1', 'dry-dry-2', 'dry-dry-3', 'dry-dry-4'],
    'knife': ['knife-knife-0', 'knife-knife-1', 'knife-knife-2', 'knife-knife-3'],
    'bloom': ['bloom-bloom-0', 'bloom-bloom-1', 'bloom-bloom-2', 'bloom-bloom-3'],
    'glyph': ['glyph-glyph-0', 'glyph-glyph-1', 'glyph-glyph-2'],
    'star': ['star-stars-0', 'star-stars-1', 'star-stars-2', 'star-stars-3'],
    'trail': ['trail-trail-0', 'trail-trail-1', 'trail-trail-2'],
    'halo': ['halo-halo-0', 'halo-halo-1'],
}
out = {}
for kind, names in WANT.items():
    for i, n in enumerate(names):
        f = m['frames'][n]
        im = sheets[f['s']].crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h']))
        a = im.getchannel('A')
        w = Image.new('RGBA', im.size, (255, 255, 255, 255))
        w.putalpha(a)
        w = w.crop(a.getbbox())
        name = f'{kind}-{i}'
        w.save(f'public/brushui/{name}.webp', 'WEBP', quality=82, method=6)
        out[name] = [w.width, w.height]
        if kind == 'slab':
            r = w.rotate(90, expand=True)
            r.save(f'public/brushui/{name}-v.webp', 'WEBP', quality=82, method=6)
            out[name + '-v'] = [r.width, r.height]
for k, v in out.items():
    print(f"  '{k}': [{v[0]}, {v[1]}],")
