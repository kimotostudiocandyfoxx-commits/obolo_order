import glob, os, re, sys
from PIL import Image
root = sys.argv[1]
src = f'{root}/design/style-ac/chatstyle2'
out = f'{root}/apps/web/public/lab/chatstyle2'
n = 0
for look, pat in (('divine', '__ac__l[123]__sun.alpha.png'), ('manga', '__manga__l[123]__flash.png')):
    os.makedirs(f'{out}/{look}', exist_ok=True)
    for f in glob.glob(f'{src}/p*{pat}'):
        m = re.search(r'/(p\d)-[^/]*__l(\d)__', f)
        im = Image.open(f).convert('RGBA')
        im = im.crop(im.getbbox())
        im.thumbnail((900, 1200))
        im.save(f'{out}/{look}/{m.group(1)}-l{m.group(2)}.webp', 'WEBP', quality=82, method=6); n += 1
print(n)
