# Composite a clean phone UI onto an AC-touch still whose phone screen was painted blank white (M-R513). Imported by build.py.
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
def screen_box(im, th=215):
    from scipy import ndimage
    a = np.asarray(im.convert('RGB')).astype(int); m = ndimage.binary_opening(a.min(axis=2) > th, iterations=2)
    lab, n = ndimage.label(m); sz = ndimage.sum(m, lab, range(1, n + 1)); k = int(np.argmax(sz)) + 1
    ys, xs = np.where(lab == k); return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1, lab == k
def grad(w, h, c0, c1):
    t = np.linspace(0, 1, h)[:, None, None]; a = np.array(c0)[None, None] * (1 - t) + np.array(c1)[None, None] * t
    return Image.fromarray(np.repeat(a, w, 1).astype('uint8'))
def ui_ai(w, h, F):
    im = grad(w, h, (24, 18, 52), (8, 10, 24)); d = ImageDraw.Draw(im); u = w / 100
    d.text((u * 7, h * .05), '12:34', font=F(int(u * 6)), fill=(230, 230, 240))
    d.rounded_rectangle([u * 7, h * .11, u * 19, h * .11 + u * 12], int(u * 3), fill=(124, 84, 240)); d.text((u * 10, h * .11 + u * 1.5), '♪', font=F(int(u * 8)), fill='white')
    d.text((u * 23, h * .115), 'Song AI', font=F(int(u * 7)), fill='white'); d.text((u * 23, h * .115 + u * 8), 'demo_07.wav', font=F(int(u * 5)), fill=(160, 160, 190))
    y0 = h * .25; rng = np.random.default_rng(7)
    for i in range(34):
        x = u * 8 + i * u * 2.5; a = (rng.random() * .8 + .2) * h * .05; d.rounded_rectangle([x, y0 + h * .05 - a, x + u * 1.4, y0 + h * .05 + a], int(u * .7), fill=(124, 84, 240))
    cx, cy, r = w / 2, h * .56, w * .32
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(60, 56, 90), width=int(u * 4))
    d.arc([cx - r, cy - r, cx + r, cy + r], -90, -90 + 360 * .02 + 4, fill=(255, 60, 70), width=int(u * 4))
    t = '2%'; f = F(int(u * 22)); tw = d.textlength(t, font=f); d.text((cx - tw / 2, cy - u * 15), t, font=f, fill=(255, 70, 80))
    t = 'HIT CHANCE'; f = F(int(u * 6)); tw = d.textlength(t, font=f); d.text((cx - tw / 2, cy + u * 11), t, font=f, fill=(200, 200, 220))
    d.rounded_rectangle([u * 8, h * .82, w - u * 8, h * .89], int(u * 3), fill=(40, 36, 70)); t = 'analysis done'; f = F(int(u * 5.5)); tw = d.textlength(t, font=f)
    d.text((w / 2 - tw / 2, h * .835), t, font=f, fill=(220, 220, 235)); return im
def ui_notify(w, h, F, prog):
    im = grad(w, h, (30, 40, 90), (10, 12, 30)); d = ImageDraw.Draw(im); u = w / 100
    t = '23:58'; f = F(int(u * 22)); tw = d.textlength(t, font=f); d.text((w / 2 - tw / 2, h * .1), t, font=f, fill=(240, 244, 255))
    y = h * .38; d.rounded_rectangle([u * 5, y, w - u * 5, y + h * .17], int(u * 5), fill=(245, 245, 250))
    d.rounded_rectangle([u * 10, y + h * .025, u * 38, y + h * .025 + u * 8], int(u * 2), fill=(230, 30, 50)); d.text((u * 12, y + h * .025), '● LIVE', font=F(int(u * 6)), fill='white')
    d.text((u * 10, y + h * .085), prog, font=F(int(u * 6.2)), fill=(20, 20, 30)); return im
def ui_live(w, h, F, FK, shot):
    im = Image.new('RGB', (w, h), (8, 8, 12)); d = ImageDraw.Draw(im); u = w / 100
    sh = shot.convert('RGB'); sh = sh.resize((w, round(w * sh.height / sh.width))); top = int(h * .18); im.paste(sh, (0, top)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([u * 3, top + u * 3, u * 28, top + u * 11], int(u * 2), fill=(230, 30, 50)); d.text((u * 5, top + u * 3), '● LIVE', font=F(int(u * 6)), fill='white')
    yy = top + sh.height + u * 5
    for nm, c in [('mii_22', 'so good'), ('kpop_ok', '대박'), ('yuzu', 'うまっ'), ('neo_k', '!!!')]:
        d.text((u * 5, yy), nm, font=FK(int(u * 4.5)), fill=(140, 200, 255)); d.text((u * 33, yy - u), c, font=FK(int(u * 6)), fill='white'); yy += u * 10
    return im
def composite(base, ui):
    base = base.convert('RGB'); x0, y0, x1, y1, sm = screen_box(base); w, h = x1 - x0, y1 - y0
    m = Image.fromarray((sm * 255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
    mask = Image.new('L', base.size, 0); mask.paste(m.crop((x0, y0, x1, y1)), (x0, y0))
    lay = base.copy(); lay.paste(ui.resize((w, h), Image.LANCZOS), (x0, y0)); out = Image.composite(lay, base, mask)
    # screen glow spilling onto the hands/face, and a slight gloss
    glow = Image.new('RGB', base.size, 0); glow.paste(ui.resize((w, h)).filter(ImageFilter.GaussianBlur(8)), (x0, y0))
    glow = glow.filter(ImageFilter.GaussianBlur(max(20, w // 3)))
    out = Image.fromarray(np.clip(np.asarray(out).astype(int) + np.asarray(glow).astype(int) * .35, 0, 255).astype('uint8'))
    gl = Image.new('L', (w, h), 0); ImageDraw.Draw(gl).polygon([(0, 0), (w * .55, 0), (0, h * .45)], fill=28)
    out.paste(Image.new('RGB', (w, h), (255, 255, 255)), (x0, y0), Image.composite(gl, Image.new('L', (w, h), 0), mask.crop((x0, y0, x1, y1))))
    return out, (x0, y0, x1, y1)
def ui_ai_wide(w, h, F, said=False):
    # landscape screen: result gauge on the left, app info on the right
    im = grad(w, h, (26, 18, 56), (8, 10, 24)); d = ImageDraw.Draw(im); u = h / 100
    cx, cy, r = w * .22, h * .52, h * .36
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(60, 56, 90), width=int(u * 6))
    d.arc([cx - r, cy - r, cx + r, cy + r], -90, -82, fill=(255, 60, 70), width=int(u * 6))
    t = '2%'; f = F(int(u * 30)); tw = d.textlength(t, font=f); d.text((cx - tw / 2, cy - u * 20), t, font=f, fill=(255, 70, 80))
    x = w * .45
    d.rounded_rectangle([x, h * .12, x + u * 16, h * .12 + u * 16], int(u * 4), fill=(124, 84, 240)); d.text((x + u * 3.5, h * .12 + u * 1), '♪', font=F(int(u * 12)), fill='white')
    d.text((x + u * 21, h * .13), 'Song AI', font=F(int(u * 11)), fill='white')
    d.text((x, h * .38), 'demo_07.wav', font=F(int(u * 8)), fill=(170, 170, 200))
    d.text((x, h * .52), 'HIT CHANCE', font=F(int(u * 12)), fill=(235, 235, 245))
    rng = np.random.default_rng(7)
    for i in range(40):
        bx = x + i * u * 3.6; a = (rng.random() * .8 + .2) * u * 6
        if bx > w - u * 6: break
        d.rounded_rectangle([bx, h * .8 - a, bx + u * 2, h * .8 + a], int(u), fill=(124, 84, 240) if i < 30 else (70, 64, 110))
    return im
