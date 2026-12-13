# "MIKIE☆DRILL" Hollywood-style title cards on a near-black background (lettering composited here; background pictures carry no text).
# Styles: A gold epic / B chrome steel / C sakura prestige / D drill action.  Fonts: SIL OFL (fonts/).
#   python3 title_card.py A out.jpg      -> one style      python3 title_card.py all dir/   -> every style
import os, sys, math, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
HERE = os.path.dirname(os.path.abspath(__file__)); FD = os.path.join(HERE, 'fonts')
BG = '/home/user/obolo_order/design/mv-art/out/mikiemv/ac/raw/'
def font(name, n, var=None):
    f = ImageFont.truetype(os.path.join(FD, name), n)
    if var: f.set_variation_by_name(var)
    return f
def star(cx, cy, R, r):
    return [(cx + (R if i % 2 == 0 else r) * math.sin(math.pi * i / 5), cy - (R if i % 2 == 0 else r) * math.cos(math.pi * i / 5)) for i in range(10)]
def blur(a, r): return np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), float) / 255
def env(h, stops):
    # vertical "environment reflection" ramp for metal: stops = [(pos, (r,g,b)), ...]
    y = np.linspace(0, 1, h); out = np.zeros((h, 3))
    for c in range(3): out[:, c] = np.interp(y, [p for p, _ in stops], [col[c] for _, col in stops])
    return out
MAT = {
 'gold':   [(0, (255, 250, 225)), (.30, (240, 196, 110)), (.47, (150, 92, 30)), (.50, (255, 236, 170)), (.70, (205, 140, 55)), (1, (95, 52, 14))],
 'chrome': [(0, (250, 252, 255)), (.35, (170, 182, 200)), (.48, (40, 46, 60)), (.52, (235, 242, 255)), (.75, (130, 145, 170)), (1, (55, 62, 80))],
 'pearl':  [(0, (255, 252, 245)), (.5, (238, 220, 196)), (1, (200, 170, 140))],
 'pink':   [(0, (255, 235, 248)), (.35, (250, 120, 190)), (.48, (130, 10, 70)), (.52, (255, 190, 230)), (.75, (220, 60, 150)), (1, (90, 0, 45))],
}
def shade(mask, box, mat, bevel=7, spec=60, light=(-.45, -.75, .5)):
    """mask: float HxW 0..1. returns RGB float array of the lit metal and the mask."""
    H, W = mask.shape; hgt = blur(mask, bevel) * mask
    gy, gx = np.gradient(hgt * bevel * 1.6); n = np.dstack([-gx, -gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array(light, float); L /= np.linalg.norm(L); dif = np.clip((n * L).sum(2), 0, 1)
    Hv = L + np.array([0, 0, 1.0]); Hv /= np.linalg.norm(Hv); sp = np.clip((n * Hv).sum(2), 0, 1) ** spec
    y0, y1 = box; ramp = np.zeros((H, 3)); ramp[:] = np.array(MAT[mat][-1][1]); ramp[:y0] = np.array(MAT[mat][0][1])
    ramp[y0:y1] = env(y1 - y0, MAT[mat]); base = np.repeat(ramp[:, None, :], W, axis=1)
    col = base * (.55 + .6 * dif[..., None]) + sp[..., None] * 255
    return np.clip(col, 0, 255)
def layout(W, H, words, f, track, gap, cy):
    def wl(t): return sum(f.getlength(c) for c in t) + track * (len(t) - 1)
    total = wl(words[0]) + gap + wl(words[1]); x = (W - total) / 2
    bb = f.getbbox('M'); capH = bb[3] - bb[1]; ty = cy - capH / 2 - bb[1]
    m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    for i, t in enumerate(words):
        for c in t: d.text((x, ty), c, font=f, fill=255); x += f.getlength(c) + track
        x -= track
        if i == 0: sx = x + gap / 2; x += gap
    return m, sx, (int(ty + bb[1]), int(ty + bb[3])), total
def background(W, H, name, fallback=(30, 20, 26)):
    p = BG + name + '.jpg'
    if os.path.exists(p):
        im = Image.open(p).convert('RGB'); s = max(W / im.width, H / im.height)   # cover + centre crop, never stretch
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); x, y = (im.width - W) // 2, (im.height - H) // 2
        a = np.asarray(im.crop((x, y, x + W, y + H)), float)
    else:
        yy, xx = np.mgrid[0:H, 0:W]; d = np.sqrt(((xx - W / 2) / (W * .55)) ** 2 + ((yy - H / 2) / (H * .45)) ** 2)
        a = np.clip(1 - d, 0, 1)[..., None] * np.array(fallback) + 4
    yy, xx = np.mgrid[0:H, 0:W]; vig = np.clip(1.25 - np.sqrt(((xx - W / 2) / (W * .62)) ** 2 + ((yy - H / 2) / (H * .62)) ** 2), .15, 1)
    band = 1 - .45 * np.exp(-((yy - H / 2) / (H * .16)) ** 2)        # keep the title band dark
    return a * (vig * band)[..., None] * .8
def flare(W, H, cx, cy, tint, length=.3, core=26, k=1.0):
    yy, xx = np.mgrid[0:H, 0:W]
    f = np.exp(-((yy - cy) / 2.0) ** 2) * np.exp(-((xx - cx) / (W * length)) ** 2) * 255
    f += np.exp(-((yy - cy) / 16) ** 2) * np.exp(-((xx - cx) / (W * length * .4)) ** 2) * 60
    f += np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * core ** 2)) * 220
    return f[..., None] * np.array(tint)[None, None, :] / 255 * k
def screen(a, b): return 255 - (255 - a) * (255 - np.clip(b, 0, 255)) / 255
STY = {
 'A': dict(font=('Cinzel.ttf', 176, 'Black'), track=26, gap=170, mat='gold', star='pink', extrude=16, ext_col=(70, 34, 6), glow=(255, 160, 70),
           bg='tb-a-embers', fl=(255, 215, 170), rules=True, shear=0),
 'B': dict(font=('BebasNeue.ttf', 290, None), track=40, gap=190, mat='chrome', star='pink', extrude=12, ext_col=(14, 22, 40), glow=(120, 170, 255),
           bg='tb-b-steel', fl=(170, 205, 255), rules=False, shear=0),
 'C': dict(font=('Cinzel.ttf', 150, 'Regular'), track=64, gap=300, mat='pearl', star='pink', extrude=0, ext_col=(0, 0, 0), glow=(255, 190, 220),
           bg='tb-c-sakura', fl=(255, 225, 240), rules=True, shear=0, flat=True, vscale=1.18),
}
# C-family: same flat sakura look, other thin elegant serif / display faces (all SIL OFL)
for k, (fn, n, var, tr) in {'C1': ('Marcellus-Regular.ttf', 150, None, 60), 'C2': ('Cormorant.ttf', 170, 'Medium', 60),
                            'C3': ('Forum-Regular.ttf', 170, None, 62), 'C4': ('Italiana-Regular.ttf', 160, None, 66),
                            'C5': ('TenorSans-Regular.ttf', 140, None, 66), 'C6': ('PlayfairDisplaySC-Regular.ttf', 140, None, 50),
                            'C7': ('CinzelDecorative-Regular.ttf', 140, None, 54)}.items():
    STY[k] = dict(STY['C'], font=(fn, n, var), track=tr)
STY.update({
 'D': dict(font=('Orbitron.ttf', 176, 'Black'), track=16, gap=170, mat='chrome', star='pink', extrude=18, ext_col=(60, 0, 34), glow=(255, 60, 160),
           bg='tb-d-drill', fl=(255, 170, 220), rules=False, shear=.18),
})
def card(W=1920, H=1080, style='C2'):
    s = STY[style]; fn, n, var = s['font']; cy = H * .5
    while True:   # fit the whole title inside ~78% of the frame width
        f = font(fn, n, var); k = n / s['font'][1]
        m, sx, (t0, t1), total = layout(W, H, ['MIKIE', 'DRILL'], f, s['track'] * k, s['gap'] * k, cy)
        if total <= W * .78 or n < 60: break
        n -= 4
    sm = Image.new('L', (W, H)); R = (t1 - t0) * .56; ImageDraw.Draw(sm).polygon(star(sx, cy, R, R * .4), fill=255)
    if s.get('vscale'):   # letters a little taller (no 3D): stretch the lettering only, around the title's centre line
        v = s['vscale']; aff = (1, 0, 0, 0, 1 / v, cy - cy / v); m = m.transform((W, H), Image.AFFINE, aff, Image.BICUBIC)
        t0, t1 = int(cy - (cy - t0) * v), int(cy + (t1 - cy) * v)   # the star is NOT stretched (stays a regular star)
    if s['shear']:   # italic action lean
        aff = (1, s['shear'], -s['shear'] * cy, 0, 1, 0); m = m.transform((W, H), Image.AFFINE, aff, Image.BICUBIC); sm = sm.transform((W, H), Image.AFFINE, aff, Image.BICUBIC)
    mk, smk = np.asarray(m, float) / 255, np.asarray(sm, float) / 255
    img = background(W, H, s['bg'])
    # glow behind
    g = blur(np.maximum(mk, smk), 30)[..., None] * np.array(s['glow']) * .55 + blur(smk, 40)[..., None] * np.array([255, 80, 170]) * .6
    img = screen(img, g)
    # extrusion (deepest first)
    for i in range(s['extrude'], 0, -1):
        sh = np.roll(np.maximum(mk, smk), (i, int(i * .35)), axis=(0, 1)); k = .55 + .45 * (1 - i / s['extrude'])
        img = img * (1 - sh[..., None]) + sh[..., None] * np.array(s['ext_col']) * k
    if s.get('flat'):   # flat, elegant lettering: soft pearl-to-champagne fill, no bevel, no outline, no extrusion
        yy = np.arange(H)[:, None]; tt = np.clip((yy - t0) / max(1, t1 - t0), 0, 1)
        fill = np.dstack([255 - 18 * tt, 248 - 40 * tt, 236 - 70 * tt]) * np.ones((1, W, 1))
        img = img * (1 - mk[..., None]) + fill * mk[..., None]
        pinkf = np.array([255, 150, 205]) * np.ones((H, W, 1)); img = img * (1 - smk[..., None]) + pinkf * smk[..., None]
        yy, xx = np.mgrid[0:H, 0:W]
        img = screen(img, flare(W, H, sx, cy, s['fl'], k=.85))
        if s['rules']:
            for yr in (t0 - 72, t1 + 72):
                r = np.exp(-((xx - W / 2) / (total * .42)) ** 2) * np.exp(-((yy - yr) / 1.0) ** 2) * 150
                img = screen(img, r[..., None] * np.array([1, .86, .7]))
        grain = np.random.default_rng(3).normal(0, 2.0, (H, W, 1))
        return Image.fromarray(np.clip(img + grain, 0, 255).astype(np.uint8))
    # dark outline then metal faces
    ol = np.asarray(Image.fromarray((np.maximum(mk, smk) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)), float) / 255
    img = img * (1 - ol[..., None]) + ol[..., None] * np.array([12, 8, 6])
    face = shade(mk, (t0, t1), s['mat'], s.get('bevel', 7), s.get('spec', 60))
    img = img * (1 - mk[..., None]) + face * mk[..., None]
    sb = (int(cy - R), int(cy + R)); sface = shade(smk, sb, s['star'], 9, 40)
    img = img * (1 - smk[..., None]) + sface * smk[..., None]
    # light sweep across the letters + anamorphic flare at the star
    yy, xx = np.mgrid[0:H, 0:W]; sweep = np.exp(-(((xx - W * .36) - (yy - cy) * .7) / 60) ** 2) * mk * 120
    img = screen(img, sweep[..., None] * np.array([1, .97, .9]))
    img = screen(img, flare(W, H, sx, cy, s['fl']))
    if s['rules']:
        for yr in (t0 - 72, t1 + 72):
            r = np.exp(-((xx - W / 2) / (total * .42)) ** 2) * np.exp(-((yy - yr) / 1.1) ** 2) * 190
            img = screen(img, r[..., None] * np.array([1, .82, .6]))
    grain = np.random.default_rng(3).normal(0, 2.5, (H, W, 1))
    return Image.fromarray(np.clip(img + grain, 0, 255).astype(np.uint8))
if __name__ == '__main__':
    st, out = (sys.argv[1] if len(sys.argv) > 1 else 'A'), (sys.argv[2] if len(sys.argv) > 2 else 'title.jpg')
    if st == 'all':
        for k in STY: card(style=k).save(os.path.join(out, f'title_{k}.jpg'), quality=92)
    else: card(style=st).save(out, quality=92)
