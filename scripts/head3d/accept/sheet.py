# python3 sheet.py <renderDir> <out.jpg> id...   (2D | 3D | silhouette overlay per id)
import sys
from PIL import Image
d, out, *ids = sys.argv[1:]
ims = []
for i in ids:
    a = Image.open(f'{d}/{i}.png').convert('RGBA'); b = Image.open(__import__('os').environ.get('FIGDIR', 'apps/web/public/lab/face-figure') + f'/{i}.D.webp').convert('RGBA').resize((512, 768))
    A = a.split()[3].point(lambda v: 255 if v > 128 else 0); B = b.split()[3].point(lambda v: 255 if v > 128 else 0)
    for im in (b, a):
        bg = Image.new('RGBA', (512, 768), (235, 230, 215, 255)); bg.alpha_composite(im); ims.append(bg.convert('RGB'))
    ims.append(Image.merge('RGB', (B, A, A)))
s = Image.new('RGB', (512 * len(ims), 768))
for k, im in enumerate(ims): s.paste(im, (k * 512, 0))
s.resize((len(ims) * 300, 450)).save(out, quality=85)
