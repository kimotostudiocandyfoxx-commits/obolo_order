# "MIKIE☆DRILL" Hollywood-style title card on a near-black background (composited; never inside a generated picture).
# Font: Cinzel Black (SIL OFL, fonts/Cinzel.ttf).  python3 title_card.py out.jpg  -> preview
import os, sys, math, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts', 'Cinzel.ttf')
def font(n):
    f = ImageFont.truetype(FONT, n); f.set_variation_by_name('Black'); return f
def star(cx, cy, R, r):
    return [(cx + (R if i % 2 == 0 else r) * math.sin(math.pi * i / 5), cy - (R if i % 2 == 0 else r) * math.cos(math.pi * i / 5)) for i in range(10)]
def metal(w, h, top, mid, low):
    y = np.linspace(0, 1, h)[:, None]; cols = np.array([top, mid, low], float)
    a = np.where(y < .5, cols[0] + (cols[1] - cols[0]) * (y / .5)[..., None], cols[1] + (cols[2] - cols[1]) * ((y - .5) / .5)[..., None])
    band = np.exp(-((y - .48) / .035) ** 2)[..., None] * 90   # bright horizon line across the letters (chrome look)
    a = np.clip(a + band, 0, 255); return Image.fromarray(np.repeat(a, w, axis=1).astype(np.uint8))
def card(W=1920, H=1080):
    # background: near black with a faint warm haze and dust
    y, x = np.mgrid[0:H, 0:W]; d = np.sqrt(((x - W / 2) / (W * .55)) ** 2 + ((y - H * .5) / (H * .45)) ** 2)
    bg = np.clip(1 - d, 0, 1)[..., None] * np.array([34, 22, 28]) + 4
    rng = np.random.default_rng(7); bg += rng.normal(0, 2.2, (H, W, 1))
    img = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8)).convert('RGB')
    dd = ImageDraw.Draw(img)
    for _ in range(140):
        px, py, s = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(.6, 2.2); g = int(rng.uniform(40, 120))
        dd.ellipse([px - s, py - s, px + s, py + s], fill=(g, int(g * .85), int(g * .8)))
    img = img.filter(ImageFilter.GaussianBlur(.6))
    # text mask: MIKIE  ☆  DRILL, wide tracking
    f = font(190); track = 26; words = ['MIKIE', 'DRILL']; sw = 170
    def wlen(t): return sum(f.getlength(c) for c in t) + track * (len(t) - 1)
    total = wlen(words[0]) + sw + wlen(words[1]); x0 = (W - total) / 2; base = H * .5
    m = Image.new('L', (W, H)); md = ImageDraw.Draw(m); asc = f.getbbox('M')[1]; capH = f.getbbox('M')[3] - asc; ty = base - capH / 2 - asc
    xs = x0
    for i, t in enumerate(words):
        for c in t: md.text((xs, ty), c, font=f, fill=255); xs += f.getlength(c) + track
        xs -= track
        if i == 0: scx = xs + sw / 2; xs += sw
    sm = Image.new('L', (W, H)); ImageDraw.Draw(sm).polygon(star(scx, base, 62, 25), fill=255)
    # glow
    glow = Image.new('RGB', (W, H)); glow.paste((255, 170, 90), mask=m.filter(ImageFilter.GaussianBlur(28)))
    glow2 = Image.new('RGB', (W, H)); glow2.paste((255, 90, 170), mask=sm.filter(ImageFilter.GaussianBlur(30)))
    img = ImageChops.add(img, ImageChops.multiply(glow, Image.new('RGB', (W, H), (110, 110, 110))))
    img = ImageChops.add(img, glow2)
    # bevel: dark offset edge under the letters, then gold-chrome fill
    sh = Image.new('RGB', (W, H), (40, 18, 6)); img.paste(sh, (0, 0), ImageChops.offset(m, 3, 5))
    ty0, ty1 = int(ty + asc), int(ty + asc + capH)
    gold = Image.new('RGB', (W, H)); gold.paste(metal(W, ty1 - ty0, (255, 246, 214), (196, 142, 62), (110, 64, 20)), (0, ty0))
    img.paste(gold, (0, 0), m)
    edge = ImageChops.subtract(m, m.filter(ImageFilter.MinFilter(3)))   # thin bright rim
    img.paste((255, 236, 190), (0, 0), edge.point(lambda v: v * .7))
    # star: hot pink chrome
    pink = Image.new('RGB', (W, H)); pink.paste(metal(W, 140, (255, 230, 245), (240, 70, 150), (120, 10, 60)), (0, int(base - 70)))
    img.paste(pink, (0, 0), sm)
    # anamorphic flare through the star + a thin rule above / below
    fl = np.zeros((H, W)); fl += np.exp(-((y - base) / 2.2) ** 2) * np.exp(-((x - scx) / (W * .28)) ** 2) * 255
    fl += np.exp(-((y - base) / 14) ** 2) * np.exp(-((x - scx) / (W * .12)) ** 2) * 70
    fl += np.exp(-((x - scx) ** 2 + (y - base) ** 2) / (2 * 26 ** 2)) * 200
    fli = Image.fromarray(np.clip(fl, 0, 255).astype(np.uint8)); fl_rgb = Image.merge('RGB', (fli.point(lambda v: v * .75), fli.point(lambda v: v * .85), fli))
    img = ImageChops.screen(img, fl_rgb)
    for yy in (ty0 - 70, ty1 + 70):
        rl = np.exp(-((x - W / 2) / (total * .42)) ** 2) * np.exp(-((y - yy) / 1.0) ** 2) * 170
        r = Image.fromarray(np.clip(rl, 0, 255).astype(np.uint8)); img = ImageChops.screen(img, Image.merge('RGB', (r, r.point(lambda v: v * .8), r.point(lambda v: v * .55))))
    return img
if __name__ == '__main__':
    card().save(sys.argv[1] if len(sys.argv) > 1 else 'title.jpg', quality=92)
