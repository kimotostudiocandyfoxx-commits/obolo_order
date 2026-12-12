import glob, os, re
from PIL import Image
root = '/tmp/claude-0/wt-chatstyle'
src = f'{root}/design/style-ac/chatstyle'
out = f'{root}/apps/web/public/lab/chatstyle'
os.makedirs(f'{out}/mood', exist_ok=True)
n = 0
for f in glob.glob(f'{src}/p*__l[123]__sun.alpha.png'):
    m = re.search(r'/(p\d)-[^/]*__l(\d)__sun', f)
    im = Image.open(f).convert('RGBA')
    bb = im.getbbox(); im = im.crop(bb)
    im.thumbnail((900, 1200))
    im.save(f'{out}/{m.group(1)}-l{m.group(2)}.webp', 'WEBP', quality=82, method=6); n += 1
for f in glob.glob(f'{src}/mood/bg-*.jpg'):
    im = Image.open(f).convert('RGB'); im = im.resize((720, 1080))
    im.save(f'{out}/mood/{os.path.basename(f)[:-4]}.webp', 'WEBP', quality=80, method=6); n += 1
print(n)
