# Text-free (icons + numbers + Latin names only) wide live-stream graphics for the MISAKO part.
import numpy as np
from PIL import Image, ImageDraw, ImageFont
S = '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
FB = S + '/fonts/ZenKakuGothicNew-Bold.ttf'
EM = ImageFont.truetype('/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf', 109)
HD = '/home/user/obolo_order/design/mv-art/out/mikiemv/h/'
WW, HH = 1920, 1080
def F(n): return ImageFont.truetype(FB, n)
def emoji(ch, size):
    im = Image.new('RGBA', (140 * len(ch), 140), (0, 0, 0, 0)); ImageDraw.Draw(im).text((0, 0), ch, font=EM, embedded_color=True)
    im = im.crop(im.getbbox()); r = size / im.height; return im.resize((max(1, int(im.width * r)), size), Image.LANCZOS)
def paste_emoji(im, ch, xy, size): e = emoji(ch, size); im.paste(e, xy, e); return e.width
BG = (12, 13, 22); CARD = (28, 30, 44); PINK = (255, 90, 176)
def header(d, im, icon, title=''):
    d.text((80, 50), 'New Generation K-POP', font=F(34), fill=(150, 150, 170)); ew = paste_emoji(im, icon, (80, 110), 84)
    if title: d.text((80 + ew + 28, 108), title, font=F(72), fill='white')
def graph():
    im = Image.new('RGB', (WW, HH), BG); d = ImageDraw.Draw(im); header(d, im, '👁', 'VIEWERS')
    x0, y0, x1, y1 = 160, 260, 1780, 900
    for i in range(5):
        y = y1 - (y1 - y0) * i / 4; d.line([x0, y, x1, y], fill=(45, 48, 66), width=2); d.text((80, y - 18), f'{i * 2}0k' if i else '0', font=F(28), fill=(120, 120, 140))
    xs = np.linspace(0, 1, 400)
    def bump(c, w, h): return h * np.exp(-((xs - c) / w) ** 2)
    v = 0.08 + bump(0.18, 0.04, 0.17) + bump(0.36, 0.045, 0.27)
    rise = np.clip((xs - 0.55) / 0.04, 0, 1); fall = np.where(xs > 0.66, np.exp(-(xs - 0.66) / 0.25), 1)
    v = np.where(xs > 0.55, 0.08 + 0.73 * rise * fall + (1 - rise) * 0.0, v)
    pts = [(x0 + (x1 - x0) * x, y1 - (y1 - y0) * min(1, y)) for x, y in zip(xs, v)]
    d.polygon(pts + [(x1, y1), (x0, y1)], fill=(70, 30, 80)); d.line(pts, fill=PINK, width=7)
    for c, lab in [(0.18, 'No.5'), (0.36, 'No.19'), (0.62, 'No.20  MISAKO')]:
        x = x0 + (x1 - x0) * c; d.line([x, y1, x, y1 + 18], fill='white', width=3); tw = d.textlength(lab, font=F(34)); d.text((x - tw / 2, y1 + 26), lab, font=F(34), fill=PINK if 'MISAKO' in lab else 'white')
    xp = x0 + (x1 - x0) * 0.62; yp = y1 - (y1 - y0) * 0.81
    w = paste_emoji(im, '🏆', (int(xp - 150), int(yp - 110)), 70); d.text((xp - 70, yp - 104), '64,812', font=F(60), fill=PINK)
    return im
def ranking(icon, rows, title=''):
    im = Image.new('RGB', (WW, HH), BG); d = ImageDraw.Draw(im); header(d, im, icon, title)
    cols = [(255, 200, 60), (220, 220, 230), (220, 150, 90)]
    for i, (name, val) in enumerate(rows):
        y = 250 + i * 250; d.rounded_rectangle([80, y, WW - 80, y + 210], 28, fill=CARD)
        d.text((130, y + 45), str(i + 1), font=F(120), fill=cols[i]); d.text((330, y + 40), name, font=F(64), fill='white')
        paste_emoji(im, icon, (330, y + 125), 56); d.text((410, y + 120), val, font=F(56), fill=cols[i])
    return im
def comments(): return ranking('💬', [('No.20  MISAKO  (age 98)', '48,920'), ('No.19', '9,310'), ('No.5', '7,604')], 'TOP COMMENTS')
def votes(): return ranking('🗳', [('No.20  MISAKO  (age 98)', '61.4%'), ('No.19', '14.2%'), ('No.5', '9.8%')], 'TOP VOTES')
def phone():
    im = Image.new('RGB', (WW, HH), BG); d = ImageDraw.Draw(im)
    px0, py0, px1, py1 = 700, 40, 1220, 1040
    d.rounded_rectangle([px0 - 14, py0 - 14, px1 + 14, py1 + 14], 70, fill=(34, 34, 40)); d.rounded_rectangle([px0, py0, px1, py1], 58, fill=(248, 248, 250))
    paste_emoji(im, '🔥', (px0 + 40, py0 + 70), 80); d.text((px0 + 140, py0 + 66), '#1', font=F(84), fill=(230, 40, 60)); d.text((px0 + 270, py0 + 98), 'TRENDING', font=F(40), fill=(30, 30, 40))
    th = Image.open(HD + 'p2-13-07-drop-pk.jpg').convert('RGB').resize((px1 - px0 - 60, int((px1 - px0 - 60) * 9 / 16))); im.paste(th, (px0 + 30, py0 + 190))
    y = py0 + 190 + th.height + 30
    paste_emoji(im, '👁', (px0 + 40, y), 48); d.text((px0 + 105, y - 2), '1.2M', font=F(46), fill=(30, 30, 40))
    paste_emoji(im, '💜', (px0 + 300, y), 48); d.text((px0 + 365, y - 2), '384K', font=F(46), fill=(30, 30, 40))
    for i in range(3):
        yy = y + 110 + i * 120; d.rounded_rectangle([px0 + 30, yy, px0 + 190, yy + 90], 10, fill=(205, 208, 218)); d.rounded_rectangle([px0 + 210, yy + 14, px1 - 40, yy + 34], 8, fill=(215, 215, 222)); d.rounded_rectangle([px0 + 210, yy + 54, px1 - 140, yy + 72], 8, fill=(228, 228, 234))
    return im
def endcard():
    im = Image.new('RGB', (WW, HH), (8, 8, 12)); d = ImageDraw.Draw(im)
    for t, y, s, c in [('MIKIE☆DRILL', 330, 96, (255, 255, 255)), ('×', 450, 60, (180, 180, 190)), ('MISAKO☆FANFARE・HARD・TRANCE', 540, 66, (255, 90, 160)), ('obolo', 720, 86, (255, 255, 255))]:
        tw = d.textlength(t, font=F(s)); d.text(((WW - tw) / 2, y), t, font=F(s), fill=c)
    return im
REACT = ['👏', '🔥', '😮', '💜', '✨', '😭', '🙌', '💯']
def ui(viewers, comments_):
    im = Image.new('RGBA', (WW, HH), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, WW, 86], fill=(0, 0, 0, 150))
    d.rounded_rectangle([20, 22, 140, 66], 10, fill=(230, 30, 50, 255)); d.text((34, 24), '● LIVE', font=F(30), fill='white')
    d.text((160, 26), 'New Generation K-POP', font=F(30), fill='white')
    t = f'{viewers:,}  watching'; tw = d.textlength(t, font=F(32)); d.text((WW - tw - 24, 24), t, font=F(32), fill='white'); paste_emoji(im, '👁', (int(WW - tw - 80), 26), 36)
    return im
    y = HH - 120 - len(comments_) * 72
    for k, (name, c) in enumerate(comments_):
        e = REACT[(sum(map(ord, name + c)) % len(REACT))] * (1 + (k % 3))
        nw = d.textlength(name, font=F(24)); ew = emoji(e, 40).width
        d.rounded_rectangle([24, y, 24 + nw + ew + 70, y + 60], 30, fill=(0, 0, 0, 150))
        d.text((46, y + 16), name, font=F(24), fill=(160, 220, 255, 255)); paste_emoji(im, e, (int(46 + nw + 18), y + 10), 40); y += 72
    return im
if __name__ == '__main__':
    for n, f in [('graph', graph), ('rank', comments), ('vote', votes), ('phone', phone), ('end', endcard)]: f().save(S + f'/chk/lw_{n}.jpg', quality=88)
    u = Image.open(HD + 'p2-10-01-wide.jpg').convert('RGBA'); u.alpha_composite(ui(12480, [('mii_22', 'うまっ'), ('kpop_ok', 'x'), ('yuzu', 'y')])); u.convert('RGB').save(S + '/chk/lw_ui.jpg', quality=88)
