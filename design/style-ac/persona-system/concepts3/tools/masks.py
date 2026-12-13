"""Head masks for the angled head-swap test (round 3): the face + the hair inside the hood opening + the neck, measured
by hand on the concept paintings (the hood itself is kept from the body). Writes bodies/<id>.png (RGBA) + <id>.mask.png."""
from PIL import Image, ImageDraw, ImageFilter
O = 'design/style-ac/persona-system/concepts2/out'
D = 'design/style-ac/persona-system/concepts3/heads/bodies'
# id: (cx, cy, rx, ry) of the head ellipse, and the neck box half-width / bottom
H = {
 'c04-m': (558, 112, 80, 100, 38, 222),
 'c08-m': (508, 105, 105, 112, 42, 215),
 'c15-m': (556, 115, 100, 112, 42, 225),
 'c01-f': (545, 150, 78, 92, 34, 255),
 'c03-f': (452, 178, 82, 98, 34, 285),
 'c13-f': (522, 170, 82, 98, 34, 280),
 'c16-f': (512, 168, 80, 98, 34, 278),
}
if __name__ == '__main__':
    for k, (cx, cy, rx, ry, nw, nb) in H.items():
        im = Image.open(f'{O}/{k}.jpg').convert('RGBA'); im.save(f'{D}/{k}.png')
        m = Image.new('L', im.size, 0); d = ImageDraw.Draw(m)
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
        d.rectangle([cx - nw, cy + ry * 0.6, cx + nw, nb], fill=255)
        m.filter(ImageFilter.GaussianBlur(4)).point(lambda v: 255 if v > 127 else 0).save(f'{D}/{k}.mask.png')
