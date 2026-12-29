# Drama animatic builder (16:9, no burned subtitles, SRT beside it). Private outputs in the scratchpad only.
# usage: python3 build.py p1|p2|all
# Edit by chat: change the boards (p1_board.py / p2_board.py), direction.py (acting), cast.json (voices) or the
# tables below (SE gains, BGM levels, screen texts), regenerate any changed line with fixlines.py, then re-run.
# Beat clips are cached by content, so only changed beats are re-rendered.
import json, hashlib, os, subprocess, sys, wave, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
R = '/tmp/claude-0/s/988217262007/scratchpad/drama'
D = '/home/user/obolo_order/design/mv-art/out/mikiemv/d/'; DH = '/home/user/obolo_order/design/mv-art/out/mikiemv/h/'; DA = '/home/user/obolo_order/design/mv-art/out/mikiemv/ac/'
VO, SE, BGM, SONG, OUT, CACHE = (R + x for x in ('/vo', '/se', '/bgm', '/song', '/out', '/cache'))
for x in (OUT, CACHE, SONG): os.makedirs(x, exist_ok=True)
WW, HH, SQ, FPS, SR = 1920, 1080, 1080, 30, 44100
LEAD, TAIL = 0.10, 0.32
def F(n): return ImageFont.truetype(R + '/fonts/ZenKakuGothicNew-Bold.ttf', n)
def FK(n): return ImageFont.truetype(R + '/fonts/NotoSansKR-Bold.ttf', n)
def key(sp, tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
NAME = {'Mi': 'ミキエ', 'S': 'ソウタ', 'SN': 'ソウタ（ナレーション）', 'Y': 'ユイ', 'T': '先生', 'FA': '友だちA', 'FB': '友だちB', 'AI': 'AI音声',
        'MS': 'MISAKO（通信）', 'M': 'MISAKO', 'R': 'リナ', 'Rn': 'リナ（心の声）', 'A': '審査員A', 'B': '審査員B', 'C': '司会（審査員C）', 'N5': 'No.19', 'K': '門番'}
PROG = 'New Generation K-POP'
# ---------- levels (edit here)
VGAIN = {'Rn': 1.15, 'K': 1.2, 'MS': 1.05, 'AI': 1.1}
SEGAIN = {'deskdrop': 1.3, 'drone': 0.55, 'hall': 0.45, 'notifs': 0.9, 'news': 0.75, 'shutter': 0.7, 'whisper': 0.7, 'zawa': 0.8, 'heart': 1.1, 'slam': 1.2, 'zun': 1.2,
          'applause': 0.7, 'murmur': 0.7, 'gasha': 0.8, 'chime': 0.7, 'pop': 0.8, 'whoosh': 0.8, 'glasses': 0.8}
BGMGAIN = {'run': 0.4, 'intro': 0.55, 'demo': 0.42, 'roof': 0.34, 'songx': 0.7, 'cafe': 0.34, 'gate': 0.42, 'stage_rina': 0.6, 'stage_n19': 0.65}
# ---------- live comments in 4 languages (JP / EN / KO / ES), rotated per comment
TR = {'うまっ': ('so good', '대박', 'qué bien'), 'この子推せる': ('stan her', '최애 확정', 'la amo'), '声きれい': ('that voice', '목소리 미쳤다', 'qué voz'),
      'がんばれ！': ('go girl!', '화이팅!', '¡vamos!'), '応援してる': ('rooting for you', '응원해요', 'te apoyo'), '顔面国宝': ('visual king', '얼굴 천재', 'guapísimo'),
      '優勝': ('winner', '우승', 'ganador'), 'レベチ': ('next level', '클라스 다름', 'otro nivel'), 'え？': ('wait what', '뭐야?', '¿qué?'),
      'おばあちゃん？？': ('grandma??', '할머니??', '¿abuela??'), 'スタッフさん？': ('staff?', '스태프?', '¿staff?'), '98歳！？': ('98?!', '98세?!', '¿98?!'),
      '放送事故？': ('is this live??', '방송사고?', '¿error?'), '名前強すぎww': ('that NAME lol', '이름 뭐야ㅋㅋ', 'ese nombre jaja'), '鳥肌': ('chills', '소름', 'escalofríos'),
      'なにこれ': ('what is this', '이게 뭐야', '¿qué es esto?'), '音やばい': ('this sound!!', '사운드 미쳤다', 'qué sonido'), 'イヤホン推奨': ('use headphones', '이어폰 필수', 'usa audífonos'),
      '……': ('...', '...', '...'), '拍手': ('👏', '👏', '👏'), '拍手拍手拍手': ('👏👏👏', '👏👏👏', '👏👏👏'), '92%ｗｗｗ': ('92% lol', '92%ㅋㅋㅋ', '92% jaja'),
      '強すぎる': ('too strong', '너무 세다', 'demasiado fuerte'), '恋愛は自由': ('dating is free', '연애는 자유', 'amor libre'), 'おめでとう！': ('congrats!', '축하해!', '¡felicidades!'),
      'この2人は納得': ('these two, fair', '인정', 'merecido'), 'この子好き': ('love her', '이 사람 좋아', 'me encanta'), '応援する': ('supporting her', '응원할게', 'la apoyo')}
_ci = [0]
def lang(t):
    i = _ci[0] % 4; _ci[0] += 1
    return t if i == 0 or t not in TR else TR[t][i - 1]
# ---------- images
def wide(im):
    im = im.convert('RGB')
    if im.size == (WW, HH): return im
    if abs(im.width / im.height - 16 / 9) < 0.02: return im.resize((WW, HH), Image.LANCZOS)
    sq = im.resize((round(HH * im.width / im.height), HH), Image.LANCZOS)
    bg = ImageEnhance.Brightness(im.resize((WW, HH)).filter(ImageFilter.GaussianBlur(40))).enhance(0.45)
    bg.paste(sq, ((WW - sq.width) // 2, 0)); return bg
HWCLS = {'p1-01-door-i': 'p1-01-door-i-c', 'p1-03-teacher-scold': 'p1-03-teacher-scold', 'p1-04-pan': 'p1-04-pan',
         's1-d17-teacher-turn': 's1-d17-teacher-turn-f',
         'p1-03-gap-g3': 'p1-03-gap-g3-k',
         'p1-03-my-bust': 'p1-03-my-bust',
         'p1-03-sm-bust': 'p1-03-sm-bust',
         'p1-03-souta-startled': 'p1-03-souta-startled',
         'p1-03-teacher': 'p1-03-teacher',
         'p1-04-haze-side-c': 'p1-04-haze-side-c',
         'p1-04-leave': 'p1-04-leave',
         'p1-04-panic': 'p1-04-panic',
         'p1-04-whisper': 'p1-04-whisper-b2',
         'p1-04-yui-stop': 'p1-04-yui-stop',
         's1-d08-sit': 's1-d08-sit-z',
         's1-d11-teacher-in': 's1-d11-teacher-in-c',
         's1-d12-teacher': 's1-d12-teacher-k',
         's1-d12b-teacher-call': 's1-d12b-teacher-call-c',
         's1-d13-yui-pov-c': 's1-d13-yui-pov-c-z',
         's1-d15-dream': 's1-d15-dream',
         's1-d16-meh': 's1-d16-meh2-b',
         's1-d20-faces': 's1-d20-faces-k',
         's1-d21-doorway': 's1-d21-doorway',
         's1-d22c-backs': 's1-d22c-backs',
         's1-d23-walk': 's1-d23-walk-c',
         's1-d24-calm2': 's1-d24-calm2-z'}
def find(name, part):
    X = __import__('p2_board').X if part == 'p2' else {}
    names = [name[3:]] if name.startswith('P1:') else ([name, 'p2-' + name] if part == 'p2' else [name])
    if name in X: names = ['p2-x-' + X[name]] + names
    if part != 'p2':  # M-R523: adopted classroom Hollywood stills (cut name -> ac/hw-<still>)
        names = [('hw-' + HWCLS[n]) if n in HWCLS else n for n in names] + names
    for n in names:
        if os.path.exists(DA + n + '-arm.jpg'): return DA + n + '-arm.jpg'   # Mikie arm-length fix (gen_r533)
        for d in (DA, DH, D):
            if os.path.exists(d + n + '.jpg'): return d + n + '.jpg'
    raise FileNotFoundError(name)
def screen_rect(im, th=200):
    a = np.asarray(im).astype(int); m = a.min(axis=2) > th; ys, xs = np.where(m)
    return [int(np.percentile(v, p)) for v, p in ((xs, 1), (ys, 1), (xs, 99), (ys, 99))], m
def phone_ui(kind):
    im = Image.new('RGB', (SQ, SQ), (14, 15, 22)); d = ImageDraw.Draw(im)
    px0, py0, px1, py1 = 250, 30, 830, 1050
    d.rounded_rectangle([px0 - 14, py0 - 14, px1 + 14, py1 + 14], 70, fill=(30, 30, 36)); d.rounded_rectangle([px0, py0, px1, py1], 58, fill=(248, 248, 250))
    d.rounded_rectangle([490, py0 + 14, 590, py0 + 42], 14, fill=(30, 30, 36)); d.text((px0 + 40, py0 + 16), '12:34', font=F(26), fill=(30, 30, 40))
    if kind == 'ai':
        d.rectangle([px0, py0 + 60, px1, py1 - 20], fill=(40, 60, 110))
        d.text((px0 + 150, py0 + 150), '12:34', font=F(110), fill=(240, 244, 255))
        d.rounded_rectangle([px0 + 24, py0 + 330, px1 - 24, py0 + 560], 34, fill=(250, 250, 252))
        d.rounded_rectangle([px0 + 50, py0 + 360, px0 + 110, py0 + 420], 14, fill=(120, 80, 230)); d.text((px0 + 64, py0 + 368), '♪', font=F(40), fill='white')
        d.text((px0 + 128, py0 + 366), 'Song AI', font=F(28), fill=(90, 90, 100)); d.text((px1 - 110, py0 + 366), 'now', font=F(24), fill=(140, 140, 150))
        d.text((px0 + 50, py0 + 438), 'demo_07: analysis done', font=F(32), fill=(20, 20, 30))
        d.text((px0 + 50, py0 + 486), 'Hit chance', font=F(36), fill=(20, 20, 30)); d.text((px0 + 260, py0 + 476), '2%', font=F(50), fill=(220, 40, 50))
    elif kind == 'msg':
        d.text((px0 + 36, py0 + 70), 'Messages', font=F(44), fill=(20, 20, 30))
        y = py0 + 140
        for nm, tx, n in [('Class', 'did you see the news?', 99), ('Mom', 'running late', 3), ('Club', 'URGENT: time changed', 12), ('Kenta', 'lol watch this', 5),
                          ('Work', 'about your shift', 2), ('Yuki', 'hey', 8), ('News', 'BREAKING', 1)]:
            d.ellipse([px0 + 30, y + 8, px0 + 100, y + 78], fill=(180, 200, 230)); d.text((px0 + 118, y + 8), nm, font=F(30), fill=(20, 20, 30))
            d.text((px0 + 118, y + 46), tx, font=F(24), fill=(120, 120, 130))
            bx = px1 - 80; d.ellipse([bx, y + 22, bx + 52, y + 74], fill=(230, 40, 50)); t = str(n); tw = d.textlength(t, font=F(24)); d.text((bx + 26 - tw / 2, y + 34), t, font=F(24), fill='white')
            y += 118
    return im
def phone_shot(kind):
    im = Image.open(D + 'p1-08-phone.jpg').convert('RGB').resize((SQ, SQ)); (x0, y0, x1, y1), m = screen_rect(im)
    a = np.asarray(im).copy(); a[m] = (10, 10, 14); im = Image.fromarray(a); d = ImageDraw.Draw(im); w, h = x1 - x0, y1 - y0
    if kind == 'notify':
        d.rounded_rectangle([x0 + w * .05, y0 + h * .12, x1 - w * .05, y0 + h * .30], int(w * .05), fill=(245, 245, 250))
        d.rounded_rectangle([x0 + w * .09, y0 + h * .15, x0 + w * .32, y0 + h * .20], 6, fill=(230, 30, 50)); d.text((x0 + w * .11, y0 + h * .152), '● LIVE', font=F(max(10, int(w * .055))), fill='white')
        d.text((x0 + w * .09, y0 + h * .225), PROG, font=F(max(10, int(w * .07))), fill=(20, 20, 30))
    else:
        sh = Image.open(find('10-02-sing-st', 'p2')).convert('RGB'); sh = sh.resize((w, round(w * sh.height / sh.width))); top = y0 + int((h - sh.height) * .3)
        im.paste(sh, (x0, top)); d = ImageDraw.Draw(im)
        d.rounded_rectangle([x0 + 8, top + 8, x0 + 8 + w * .26, top + 8 + w * .09], 5, fill=(230, 30, 50)); d.text((x0 + 14, top + 10), '● LIVE', font=F(max(10, int(w * .06))), fill='white')
        yy = top + sh.height + 10
        for nm, c in [('mii_22', 'so good'), ('kpop_ok', '대박'), ('yuzu', 'うまっ')]:
            d.text((x0 + 10, yy), nm, font=FK(max(9, int(w * .045))), fill=(140, 200, 255)); d.text((x0 + 10 + w * .3, yy - 2), c, font=FK(max(10, int(w * .06))), fill='white'); yy += w * .09
    return im
def phone_ac(kind):
    # M-R513: the UI sits inside an AC-touch still whose phone screen was painted blank white
    import phone_scene as P
    base = Image.open(DA + ('p1-04-ai-pov.jpg' if kind == 'ai' else 'p1-08-pov.jpg')); x0, y0, x1, y1, _ = P.screen_box(base); w, h = x1 - x0, y1 - y0
    ui = (P.ui_ai_wide(w, h, F) if w > h else P.ui_ai(w, h, F)) if kind == 'ai' else P.ui_notify(w, h, F, PROG) if kind == 'notify' else P.ui_live(w, h, F, FK, Image.open(find('10-02-sing-st', 'p2')))
    return P.composite(base, ui)[0]
def live_ui(viewers, comments):
    im = Image.new('RGBA', (WW, HH), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, WW, 86], fill=(0, 0, 0, 150))
    d.rounded_rectangle([20, 22, 150, 66], 10, fill=(230, 30, 50, 255)); d.text((34, 24), '● LIVE', font=F(30), fill='white')
    d.text((172, 26), PROG, font=F(30), fill='white')
    t = f'{viewers:,} watching'; tw = d.textlength(t, font=F(30)); d.text((WW - tw - 24, 26), t, font=F(30), fill='white')
    y = HH - 120 - len(comments) * 66
    for name, c in comments:
        c = lang(c); w = d.textlength(c, font=FK(32)) + d.textlength(name + '  ', font=FK(22)) + 40
        d.rounded_rectangle([24, y, 24 + w, y + 54], 27, fill=(0, 0, 0, 150))
        d.text((44, y + 14), name, font=FK(22), fill=(160, 220, 255, 255)); d.text((44 + d.textlength(name + '  ', font=FK(22)), y + 5), c, font=FK(32), fill='white'); y += 66
    return im
def results(kind):
    im = Image.new('RGB', (WW, HH), (12, 10, 20)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, WW, 110], fill=(24, 20, 38)); d.text((60, 28), PROG + '  ·  LIVE RESULTS', font=F(46), fill='white')
    ppl = [('MISAKO', (255, 90, 160)), ('No.19', (150, 160, 255)), ('No.5', (120, 200, 255))]
    if kind == 'graph':
        for gi, (lab, vals) in enumerate([('Views', (64812, 31020, 18420)), ('Comments', (28430, 9210, 6105)), ('Votes', (41220, 12010, 7330))]):
            x = 120 + gi * 590; d.text((x, 170), lab, font=F(44), fill=(220, 220, 230)); mx = max(vals)
            for i, ((nm, col), v) in enumerate(zip(ppl, vals)):
                bh = int(620 * v / mx); bx = x + i * 150; d.rectangle([bx, 900 - bh, bx + 110, 900], fill=col)
                d.text((bx, 910), nm, font=F(28), fill='white'); d.text((bx, 900 - bh - 44), f'{v:,}', font=F(28), fill=col)
    elif kind == 'rank':
        d.text((120, 160), 'Ranking', font=F(56), fill='white')
        for i, (nm, col) in enumerate(ppl):
            y = 280 + i * 220; d.rounded_rectangle([120, y, 1800, y + 180], 24, fill=(30, 26, 46))
            d.text((170, y + 40), f'#{i + 1}', font=F(90), fill=col); d.text((420, y + 50), nm, font=F(80), fill='white')
    else:
        d.text((120, 160), 'Viewer vote', font=F(56), fill='white')
        for i, ((nm, col), p) in enumerate(zip(ppl, (71, 18, 11))):
            y = 300 + i * 200; d.text((120, y + 30), nm, font=F(56), fill='white')
            d.rounded_rectangle([520, y + 20, 1780, y + 120], 18, fill=(40, 36, 58)); d.rounded_rectangle([520, y + 20, 520 + int(1260 * p / 100), y + 120], 18, fill=col)
            d.text((540 + int(1260 * p / 100), y + 36), f'{p}%', font=F(60), fill='white')
    return im
def trending():
    im = Image.open(find('17-07-phone', 'p2')).convert('RGB'); (x0, y0, x1, y1), m = screen_rect(im, 235)
    d = ImageDraw.Draw(im); w = x1 - x0
    d.rectangle([x0, y0, x1, y1], fill=(250, 250, 252)); d.text((x0 + 20, y0 + 30), 'TRENDING', font=F(int(w / 9)), fill=(20, 20, 30))
    d.rounded_rectangle([x0 + 16, y0 + 130, x1 - 16, y0 + 130 + w * 0.62], 16, fill=(30, 20, 45)); d.text((x0 + 30, y0 + 140), '#1', font=F(int(w / 5)), fill=(255, 90, 176))
    yy = y0 + 150 + w * 0.62
    for line in ['MISAKO, 98', 'No singing. No dancing.']: d.text((x0 + 20, yy), line, font=F(int(w / 12)), fill=(20, 20, 30)); yy += w / 10
    d.text((x0 + 20, yy + 10), PROG, font=F(int(w / 17)), fill=(120, 120, 140)); return im
def endcard():
    im = Image.new('RGB', (WW, HH), (8, 8, 12)); d = ImageDraw.Draw(im)
    for t, y, s, c in [('MIKIE☆DRILL', 330, 90, (255, 255, 255)), ('×', 450, 54, (180, 180, 190)), ('MISAKO☆FANFARE・HARD・TRANCE', 530, 66, (255, 90, 160)), ('obolo', 700, 84, (255, 255, 255))]:
        tw = d.textlength(t, font=F(s)); d.text(((WW - tw) / 2, y), t, font=F(s), fill=c)
    return im
def base(img, part):
    if img == 'black': return Image.new('RGB', (WW, HH)), None
    if img == 'end': return endcard(), None
    if img in ('graph', 'rank', 'vote'): return results(img), None
    if img == 'phone': return wide(trending()), None
    if isinstance(img, tuple): return wide(Image.open(find(img[1], part))), live_ui(img[2], img[3])
    if img.startswith('UI:'): return wide(phone_ac(img[3:])), None
    if img.startswith('PH:'): return wide(phone_ac(img[3:])), None
    if img.startswith('PAN:'): img = img[4:]
    return wide(Image.open(find(img, part))), None
# ---------- OP shot list (edit time, 16:9 stills h/op-*)
OPLEN = 45.976
# times follow the approved OP edit (mk11 build_anime_op_OK), cut changes sit on the lyric lines; HERO slots = Mikie hero shots (M-R513)
HERO = {7.50: 'op-hero-snow', 10.40: 'op-neon-b-aerial', 11.80: 'op-neon-c-wide', 16.63: 'op-op6-g09-side', 35.90: 'op-hero-6-gym', 38.28: 'op-hero-4-drill'}
OPSHOTS = [(0.0, 'op9-g01-car-aerial'), (2.40, 'op9-g01-car'), (4.43, 'op7-f1-face-crop'), (5.10, 'op7-f2-face-crop'), (5.77, 'op7-f3-face-crop'), (6.37, 'op9-g07-bust-qa'),
           (7.50, HERO[7.50]), (10.40, HERO[10.40]), (11.80, HERO[11.80]), (14.16, 'op6-g05-sit'), (16.63, HERO[16.63]),
           (18.93, 'op6-g11-necklace-crop'), (21.36, 'op7-k-car'), (23.00, 'op7-k-phone'), (24.00, 'op6-k5-change'), (25.30, 'op8-k6-run'),
           (26.63, 'op6-c4-bust'), (28.10, 'op9-c4-wide'), (29.50, 'op9-c-gym'), (31.30, 'op9-c-field'), (33.10, 'op3-c4b-feet'),
           (34.73, 'op9-c5-park-kids'), (35.90, HERO[35.90]), (36.90, 'op9-c6-gym-wide-b'), (38.28, HERO[38.28]), (40.10, 'op9-c10-pose-b'), (43.20, 'op7-c8-solo')]
# M-R522 Hollywood OP pass: one re-shot still per OPSHOTS slot (gen_r525). Used when OPHW=1 (default once approved).
OPHW = ['op-hw-01-estate', 'op-hw-02-gate', 'op-hw-03-silhouette', 'op-hw-04-tracking', 'op-hw-05-hero-walk', 'op-hw-06-waist', 'op-hw-07-hokkaido',
        'op-hw-08-neon-crane', 'op-hw-09-neon-low', 'op-hw-10-pond', 'op-hw-11-profile', 'op-hw-12-necklace', 'op-hw-13-drive', 'op-hw-14-phone',
        'op-hw-15-leap', 'op-hw-16-run', 'op-hw-17-lead', 'op-hw-18-charge', 'op-hw-19-gym-top', 'op-hw-20-field', 'op-hw-21-impact', 'op-hw-22-park',
        'op-hw-23-gym-hero', 'op-hw-24-line', 'op-hw-25-drill', 'op-hw-26-pose', 'op-hw-27-gate']
if os.environ.get('OPHW', '0') == '1': OPSHOTS = [(st, hw[3:]) for (st, _), hw in zip(OPSHOTS, OPHW)]
# M-R524 one-story MV (night garden -> Hokkaido -> neon -> ballroom -> Monday -> dawn run -> crowd), default on; OPSTORY=0 = old list
OPSTORY = [(0.0,'hw2-01-aerial'),(2.40,'hw2-02-car-n'),(4.43,'hw2-04-tracking-n3-arm'),
  (7.25,'TITLE'),(8.70,'hw2-02-gate-n-arm'),(11.40,'hw2-07-hokkaido'),(13.90,'hw-09-neon-low-arm'),(16.70,'hw-08-neon-crane-arm'),
  (19.50,'hw-12-necklace-party'),(21.40,'hw2-16-party-in-arm'),(22.56,'hw2-19-monday-a-k2'),(23.30,'hw2-19-monday-bust2'),(24.20,'hw-13-drive'),(25.22,'hw2-14-leap-k'),
  (26.50,'hw-16-run-k'),(27.90,'hw2-26-run3'),(29.20,'hw2-28-run4-k'),
  (30.50,'hw-24-line-arm'),(34.44,'hw-22-park-arm'),(36.50,'hw2-38-lead-arm'),(37.10,'hw-26-bust'),(38.10,'hw-26-pose-arm'),(44.10,'hw-27-gate-arm')]
# M-R526: cuts placed on the sung words (title on the first "MIKIE DRILL", Hokkaido on the birthplace line, party on "party e GO",
# Monday on "getsuyoubi", kids' dance on "naku ko mo yokoyure", school gate on "maniatta")
if os.environ.get('OPSTORY', '1') == '1': OPSHOTS = OPSTORY
_OPN = ['hw2-01-aerial','hw2-02-car-n','hw2-04-tracking-n3-arm','hw2-05-hero-walk-n-arm','hw2-02-gate-n-arm','hw-08-neon-crane-arm','hw2-07-hokkaido','hw-09-neon-low-arm','hw-13-drive','hw-12-necklace-party','hw2-party-b-k-arm','hw2-16-party-in-arm','hw2-19-monday-a-k2','hw2-14-leap-k','hw-16-run-k','hw2-26-run3','hw-19-gym-top-arm','hw2-28-run4-k','hw-24-line-arm','hw-22-park-arm','hw2-38-lead-arm','hw-26-pose-arm','hw-27-gate-arm']
OPVID = {n: '/home/user/obolo_order/design/mv-art/video/O%02d.mp4' % (i + 1) for i, n in enumerate(_OPN)}
OPVID['hw-09-neon-low-arm'] = '/home/user/obolo_order/design/mv-art/video/O08b.mp4'
OPVID['hw-26-bust'] = '/home/user/obolo_order/design/mv-art/video/O23b.mp4'
OPVID['hw2-19-monday-bust2'] = '/home/user/obolo_order/design/mv-art/video/O13b.mp4'   # M-R603 ソファ寄り（油絵版）
for _n, _i in (('hw-22-park-arm', 'O20c'), ('hw-24-line-arm', 'O19c'), ('hw-26-pose-arm', 'O22c')): OPVID[_n] = f'/home/user/obolo_order/design/mv-art/video/{_i}.mp4'   # ミキエは棒立ち、周りが踊る版（M-R556）
for _n in ('hw-09-neon-low-arm', 'hw-22-park-arm', 'hw-24-line-arm', 'hw-26-pose-arm'):   # 作り直した版がまだ無いときは、元のクリップを使う
    if not os.path.exists(OPVID[_n]): OPVID[_n] = '/home/user/obolo_order/design/mv-art/video/O%02d.mp4' % (_OPN.index(_n) + 1)
def opimg(nm):
    if nm == 'TITLE': return os.path.join(os.path.dirname(os.path.abspath(__file__)), 'title_card.py')  # title card is drawn (title_card.py), not a picture file
    try: return find('op-' + nm, 'op')
    except FileNotFoundError: return find(nm, 'op')
# ---------- pacing (M-R514): the silence before each line depends on what came before it
HOLD = 0.18  # picture holds this long after the last line of a beat
def pace(prev, cur, same_beat):
    sp, tx = cur; body = tx.lstrip('…')
    if prev is None: return 0.35
    psp, ptx = prev; short = len(body.rstrip('…？！。')) <= 4
    if tx.startswith('……'): g = 0.75 if psp != sp else 0.6       # a held breath before the line
    elif short and psp != sp: g = 0.12                              # quick reaction: "え？" "な……"
    elif ptx.endswith('！') and psp != sp: g = 0.15                 # heated back-and-forth
    elif ptx.endswith('？') and psp != sp: g = 0.3                  # answer to a question
    elif psp == sp: g = 0.45 if same_beat else 0.4                  # same speaker goes on
    else: g = 0.35
    if psp != sp and len(ptx) > 28 and ptx.endswith(('。', 'わ', 'よ', 'の', '？')) and not tx.startswith('……'): g += 0.3  # let a long speech land
    if ptx.endswith('……'): g += 0.2
    # M-R542: narration and scene changes need air (the user found the lines packed too tightly)
    NAR = ('K', 'SN')
    if sp in NAR and psp != sp: g = max(g, 0.8)
    elif sp in NAR and psp == sp: g = max(g, 0.65)
    elif psp in NAR and sp != psp: g = max(g, 0.8)
    elif psp != sp and not short and not ptx.endswith('！'): g = max(g, 0.5)
    elif psp != sp: g = max(g, 0.22)
    if sp in ('M', 'Mi') and psp != sp and not short: g = max(g, 0.5)    # MISAKO and MIKIE never rush an answer
    return g
# ---------- timeline
def timeline(part):
    B = __import__(f'{part}_board').B; idx = json.load(open(VO + '/index.json')); segs = []; t = 0.0; prev = None
    for bi, bt in enumerate(B):
        if bt['img'] == 'op':
            segs.append(dict(bi=bi, bt=bt, t=t, dur=OPLEN, lines=[])); t += OPLEN; continue
        lines = []; d = 0.0
        for j, (sp, tx) in enumerate(bt['lines']):
            v = idx[key(sp, tx)]; g = bt.get('pre', pace(prev, (sp, tx), j > 0)) if j == 0 else pace(prev, (sp, tx), True)
            g = max(0.0, g - (HOLD if j == 0 and prev else 0.0))
            lines.append((sp, tx, t + d + g, v['dur'])); d += g + v['dur']; prev = (sp, tx)
        if lines: d += HOLD
        else: prev = prev if (bt['d'] or 1.5) < 2.5 else None
        if not lines: d = bt['d'] or 1.5
        segs.append(dict(bi=bi, bt=bt, t=t, dur=d, lines=lines)); t += d
    return segs, t
# ---------- video
def ff(args): subprocess.run(['ffmpeg', '-v', 'error', '-y'] + args, check=True)
def still_clip(im, ov, n, out, shake=False, zoomin=None, fadein=False, fadeout=False, zoom=0.07):
    bp = out[:-4] + '.jpg'; im.resize((2880, 1620), Image.LANCZOS).save(bp, quality=92); ins = ['-loop', '1', '-i', bp]
    vf = f"[0]zoompan=z='1+{zoom}*on/{n}':d={n}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={WW}x{HH}:fps={FPS}"
    if zoomin:
        cx, cy, zf = zoomin; vf = f"[0]zoompan=z='1+({zf}-1)*pow(on/{n},2)':d={n}:x='{cx}-iw/zoom/2':y='{cy}-ih/zoom/2':s={WW}x{HH}:fps={FPS}"
    if shake: vf += f",crop=1880:1040:'20+14*sin(n*2.3)':'20+14*cos(n*1.9)',scale={WW}:{HH}"
    if ov is not None:
        op = out[:-4] + '.png'; ov.save(op); ins += ['-loop', '1', '-i', op]; vf += "[bg];[bg][1]overlay=0:0"
    if fadein: vf += ",fade=t=in:st=0:d=0.6"
    if fadeout: vf += f",fade=t=out:st={max(0, n / FPS - 1.0)}:d=1.0"
    ff(ins + ['-filter_complex', vf + ',format=yuv420p', '-frames:v', str(n), '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', out])
VIDD = '/home/user/obolo_order/design/mv-art/video/'; VPOS = {}
VSTART = {'s1-eyes-souta-oneF': 0.15, 's1-eyes-yui-one': 0.5, 's1-eyes-yui-c': 0.5, 's0-09-eyes': 2.2, 'p1-01-wake': 0.3, 'p1-01-wake-r': 0.3, 'p1-05-s-play': 0.2, 'p1-05-e-notice3': 0.0, 'p1-05-e-notice2': 2.3}
_MS = {}
def motion_start(v):
    # AI clips ease in: the first 0.5-1 s look frozen next to hand-drawn animation. Cut the head: 0.5 s, or 1.0 s when the
    # first half second moves much less than the second after it (user note, M-R517).
    if v in _MS: return _MS[v]
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', v, '-t', '2.5', '-vf', 'scale=160:90,format=gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
    f = np.frombuffer(raw, np.uint8).reshape(-1, 90, 160).astype(np.float32); d = np.abs(np.diff(f, axis=0)).mean(axis=(1, 2)); d = d[d > 0.05]
    fps = len(d) / 2.5 if len(d) else 24
    # M-R551: skip the eased-in head for real: start where the (0.3 s smoothed) motion first reaches 75% of the clip's steady motion
    k = max(1, int(.3 * fps)); sm = np.convolve(d, np.ones(k) / k, mode='valid') if len(d) > k else d; ref = np.median(d[int(1 * fps):int(2.5 * fps)]) if len(d) > int(1.2 * fps) else d.mean()
    hit = np.nonzero(sm >= 0.75 * ref)[0]; st = (hit[0] / fps) if len(hit) else 0.5
    st = min(1.4, max(0.8, st + 0.1))   # never start on the first 0.8 s: the eased-in start-from-rest looks unnatural (user note)
    _MS[v] = round(st, 2); return _MS[v]  # where the action starts inside a clip (production video, M-R517)
def vid_of(img):
    if not isinstance(img, str): return None
    v = VIDD + os.environ.get('VIDPREFIX', 'sd25') + '-' + img + '.mp4'; return v if os.path.exists(v) else None
LSD = '/home/user/obolo_order/design/mv-art/lipsync/'
def lipsynced(part, img, frames):
    # a lip-synced piece is cut for one beat length: use it only while that beat still has the same length and lines
    v = VIDD + f'ls-{part}-{img}.mp4'
    if os.environ.get('LIPSYNC', '1') == '0' or not isinstance(img, str) or not os.path.exists(v): return None
    try: m = json.load(open(LSD + 'manifest.json'))[img]
    except Exception: return None
    return v if abs(m['frames'] - frames) <= 1 else None
def vlen(v): return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', v], capture_output=True, text=True).stdout)
REVERSE = {'p1-05-e-notice2'}
SPEEDUP = {'p1-05-e-nod': 1.6, 'p1-05-e-groove': 1.5, 'p1-05-e-stand': 1.3, 'p1-05-e-dance-a': 1.4, 'p1-05-e-dance-b': 1.5, 'p1-05-e-dance-c': 1.5, 'p1-05-e-door-bg': 1.2, 'c6-n-draw-a3': 1.4, 'c6-n-draw-b2': 1.4, 'c6-n-draw-b4': 1.4, 'c6-n-pov2': 1.5, 'c6-n-pov4': 1.5, 'c6-n-pov5': 1.5, 'c6-n-behind3': 1.3}
def video_clip(v, n, out, start=0.0, fadein=False):
    # a moving shot: play from `start`; if it runs short, slow it a little (up to 1.4x) and then hold the last frame
    bn = os.path.basename(v); sp = SPEEDUP.get(bn[3:-4], 1.0) if bn.startswith('cl-') else 1.0
    dur = n / FPS; avail = max(0.1, (vlen(v) - start - 0.05) / sp); k = min(1.4, max(1.0, dur / avail))
    vf = ('reverse,' if bn[3:-4] in REVERSE else '') + f"trim=start={start:.3f},setpts=(PTS-STARTPTS)*{k / sp:.4f},fps={FPS},scale={WW}:{HH}:flags=lanczos,setsar=1,tpad=stop_mode=clone:stop_duration={dur + 1:.2f}"
    if fadein: vf += ",fade=t=in:st=0:d=0.6"
    ff(['-i', v, '-vf', vf + ',format=yuv420p', '-frames:v', str(n), '-r', str(FPS), '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', out])
    return start + min(avail, dur / k) * sp
def beat_clips(s, part, f0, f1, first):
    bt = s['bt']
    vid = vid_of(bt['img']) if not bt.get('seq') else None
    key = bt['img'] if isinstance(bt['img'], str) else None   # overlay beats carry a list, not a name
    vstart = VPOS.get(key, 0.0) if (vid and VPOS.get('_last') == key) else VSTART.get(key, motion_start(vid) if vid else 0.0)
    ls = lipsynced(part, bt['img'], f1 - f0) if vid else None
    if ls: vid, vstart = ls, 0.0   # the same piece with mouths synced to the line (M-R519): plays from its first frame
    def src(nm):
        if isinstance(nm, tuple): nm = nm[1]
        if isinstance(nm, str) and nm.startswith('PAN:'): nm = nm[4:]
        if isinstance(nm, str) and nm[:3] in ('UI:', 'PH:'): nm = 'p1-04-ai-pov' if nm == 'UI:ai' else 'p1-08-pov'
        try: f = find(nm, part); return [f, os.path.getmtime(f), 'ph2']
        except Exception: return None
    srcs = [src(n) for n in [bt['img']] + list(bt.get('seq') or [])] + ([vid, os.path.getmtime(vid), round(vstart, 3)] if vid else [])
    spec = json.dumps([bt['img'], bt.get('seq'), bt.get('shake'), bt.get('zoomin'), f1 - f0, first, part, [(st, nm, os.path.getmtime(opimg(nm))) for st, nm in OPSHOTS] if bt['img'] == 'op' else 0, 4, srcs, os.environ.get('OPVIDEO', '0')], ensure_ascii=False)
    h = hashlib.md5(spec.encode()).hexdigest()[:12]; out = f'{CACHE}/{h}.mp4'
    VPOS['_last'] = bt['img']
    if vid:
        VPOS[bt['img']] = vstart + min(max(0.1, vlen(vid) - vstart - 0.05), (f1 - f0) / FPS)
        if not os.path.exists(out): video_clip(vid, f1 - f0, out, vstart, fadein=first)
        return out
    if os.path.exists(out): return out
    if bt['img'] == 'op':
        parts = []
        for i, (st, nm) in enumerate(OPSHOTS):
            en = OPSHOTS[i + 1][0] if i + 1 < len(OPSHOTS) else OPLEN; n = round(en * FPS) - round(st * FPS); p = f'{CACHE}/{h}_{i}.mp4'
            ov = OPVID.get(nm) if os.environ.get('OPVIDEO', '0') == '1' else None
            if ov and os.path.exists(ov):
                # M-R557: do not start a shot on the eased-in first second (dancing/running looks frozen there): use the clip's lively part;
                # the pose clip (first frame = standing, last = final pose) must play from its first frame
                dur = n / FPS; L = vlen(ov); mx = 0.0 if ov.endswith('O22b.mp4') else (1.0 if ov.endswith(('O19b.mp4', 'O20b.mp4', 'O19c.mp4', 'O20c.mp4')) else motion_start(ov))
                st0 = mx if (L - mx) * 1.4 >= dur else max(0.0, L - dur / 1.4)
                video_clip(ov, n, p, st0); parts.append(p); continue
            im = __import__('title_card').card(WW, HH) if nm == 'TITLE' else wide(Image.open(opimg(nm)))
            still_clip(im, None, n, p, zoom=0.05); parts.append(p)
        concat(parts, out); return out
    imgs = [bt['img']] + list(bt.get('seq') or []); n = f1 - f0; parts = []
    for i, img in enumerate(imgs):
        a, b = round(n * i / len(imgs)), round(n * (i + 1) / len(imgs)); im, ov = base(img, part); p = f'{CACHE}/{h}_{i}.mp4'; zi = None
        if bt.get('zoomin'):
            import phone_scene as P; x0, y0, x1, y1, _ = P.screen_box(Image.open(DA + 'p1-08-pov.jpg'))
            zi = ((x0 + x1) / 2 * 1.5, (y0 + y1) / 2 * 1.5, min(3.0, HH * 0.8 / (y1 - y0)))
        still_clip(im, ov, b - a, p, shake=bt.get('shake', False), zoomin=zi, fadein=first and i == 0, fadeout=bt['img'] == 'end',
                   zoom=0.0 if img in ('graph', 'rank', 'vote', 'end', 'black') else 0.07)
        parts.append(p)
    concat(parts, out); return out
def concat(parts, out):
    lst = out + '.txt'; open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
    ff(['-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', out])
# ---------- audio
def load(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768
def rmsnorm(x, target):
    a = x[np.abs(x) > 0.01]; r = np.sqrt((a ** 2).mean()) if len(a) else 1
    y = x * (target / (r + 1e-9)); pk = np.abs(y).max() + 1e-9
    return y * (0.95 / pk) if pk > 0.95 else y
# MIKIE's Fish voice carries the reverb of her reference recording, but each take stops while the reverb is still
# ringing. Continue it: reverb the last 0.5 s with the same decay (RT60 measured on the reference, about 0.9 s),
# overlap it at the cut and let it decay to silence.
TAILS = {'Mi': 1.4}
def add_tail(x, rt60):
    n, ov = int(0.5 * SR), int(0.04 * SR); L = int(rt60 * 1.6 * SR)
    t = np.arange(L) / SR; ir = np.random.default_rng(7).standard_normal(L) * 10 ** (-3 * t / rt60)
    ir = np.convolve(ir, np.ones(8) / 8, 'same')  # darker tail
    from scipy.signal import fftconvolve
    w = fftconvolve(x[-n:], ir)[n - ov:n - ov + L]
    ref = np.sqrt((x[-int(0.15 * SR):] ** 2).mean()) * 0.8; w *= ref / (np.sqrt((w[:ov] ** 2).mean()) + 1e-9)
    w *= np.clip((L - np.arange(L)) / (0.25 * SR), 0, 1); w[:ov] *= np.linspace(0, 1, ov)
    y = np.concatenate([x, np.zeros(L - ov, np.float32)]).astype(np.float32); y[len(x) - ov:len(x)] *= np.linspace(1, 0, ov)
    y[len(x) - ov:] += w.astype(np.float32); return y
VOTRIM = {('Mi', 'あそこが、いい'): 0.07}   # M-R587: TTSの頭にあるプチ音（約50ms）を切る
def voice(sp, tx):
    x = load(f'{VO}/{key(sp, tx)}.wav')
    if (sp, tx) in VOTRIM:
        k = int(VOTRIM[(sp, tx)] * SR); x = x[k:].copy(); x[:int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))
    return add_tail(x, TAILS[sp]) if sp in TAILS else x
def add(mix, x, t, g=1.0):
    i = max(0, int(t * SR)); x = x[:max(0, len(mix) - i)]; mix[i:i + len(x)] += x * g
def reverb(x, sec=1.8, dec=0.45):
    from scipy.signal import fftconvolve
    x = np.concatenate([x, np.zeros(SR * 2, np.float32)])
    ir = np.random.default_rng(5).standard_normal(int(sec * SR)) * np.exp(-np.arange(int(sec * SR)) / SR / dec); ir /= np.sqrt((ir ** 2).sum())
    w = fftconvolve(x, ir)[:len(x)]; w = np.convolve(w, np.ones(6) / 6, 'same'); return x * .25 + w * .75
def misako_track():
    p = SONG + '/misako.mp3'
    if os.path.exists(p): return load(p), 223.35
    x = load(BGM + '/misako_temp.mp3'); hop = SR // 10; r = np.array([np.sqrt((x[i * hop:(i + 1) * hop] ** 2).mean()) for i in range(len(x) // hop)])
    return x, float(np.argmax((np.arange(len(r)) > 250) & (r > 0.8 * r.max())) / 10)
def bt_cut(s): return s['bt'].get('cutat', 0.9)
def audio(part, segs, total):
    N = int(total * SR) + SR; vox = np.zeros(N, np.float32); fx = np.zeros(N, np.float32); mus = np.zeros(N, np.float32)
    for s in segs:
        for sp, tx, t0, du in s['lines']: add(vox, rmsnorm(voice(sp, tx), 0.11), t0, VGAIN.get(sp, 1.0))
        bt = s['bt']; sf = bt.get('sfx') or []
        for k in ([sf] if isinstance(sf, str) else sf):
            if os.path.exists(f'{SE}/{k}.mp3'): add(fx, rmsnorm(load(f'{SE}/{k}.mp3'), 0.07), s['t'] + bt.get('sfxdelay', 0.0), SEGAIN.get(k, 0.6))
            else: print('missing se', k)
        if bt.get('nagare'):  # NAGARE crowd-voice bed (nagare_se.py, M-R527): faded slice of the given length
            L = bt['nagare']; y = rmsnorm(load(f'{SE}/nagare.mp3'), 0.07); o = int((0.5 + (s['bi'] % 3) * 0.7) * SR); y = y[o:o + int(L * SR)]
            tt = np.arange(len(y)) / SR; add(fx, y * np.clip(tt / 1.0, 0, 1) * np.clip((len(y) / SR - tt) / 1.2, 0, 1), s['t'], SEGAIN.get('nagare', 0.55))
        if bt.get('echo'):
            y = reverb(voice(*bt['echo'])); add(vox, y * 0.42 / (np.abs(y).max() + 1e-6), s['t'] + 0.1)
        if bt['img'] == 'op' and os.path.exists(SONG + '/op.mp3'):
            y = load(SONG + '/op.mp3')[:int(OPLEN * SR)]; y = y * np.clip((len(y) - np.arange(len(y))) / (1.2 * SR), 0, 1); add(mus, y, s['t'])
    # BGM cues
    state = {}
    def place(cue, a, b, off, g, fi=0.5, fo=0.5):
        x = load(f'{BGM}/{cue}.mp3'); x = rmsnorm(x, 0.1); L = int((b - a) * SR); y = x[int(off * SR):int(off * SR) + L]
        tt = np.arange(len(y)) / SR; env = np.clip(tt / fi, 0, 1) * np.clip((len(y) / SR - tt) / fo, 0, 1); add(mus, y * env, a, g)
    for s in segs:
        c = s['bt'].get('bgm')
        if not c: continue
        cue, act = c[0], c[1]; g = (c[2] if len(c) > 2 else 1.0) * BGMGAIN.get(cue, 0.4); st = state.setdefault(cue, {})
        if act == 'start': st.update(t=s['t'], off=0.0, g=g, fi=0.8)
        elif act == 'resume': st.update(t=s['t'], fi=1.2)
        elif act in ('pause', 'stop', 'duck', 'cut'):
            end = s['t'] + (min(s['dur'], 1.5) if act == 'stop' else 0.4)
            if act == 'cut': end = s['t'] + bt_cut(s)
            if act == 'stop': end = s['t'] + s['dur']
            place(cue, st['t'], end, st['off'], st['g'], st.get('fi', 0.5), 1.5 if act == 'stop' else (0.1 if act == 'cut' else 0.4))
            st['off'] += end - st['t']; st['t'] = end
            if act == 'duck': st.update(g=st['g'] * 0.3, fi=0.4)
    # MISAKO track markers
    mk = {s['bt'].get('music'): s for s in segs if s['bt'].get('music')}
    if 'start' in mk:
        song, DROP = misako_track(); ms, md, me = mk['start']['t'], mk['drop']['t'], mk['end']['t'] + mk['end']['dur']
        p0 = max(0.0, DROP - (md - ms)); L = int((me - ms) * SR); seg = song[int(p0 * SR):int(p0 * SR) + L]
        if len(seg) < L: seg = np.concatenate([seg, np.tile(song[int(DROP * SR):], L // max(1, len(song) - int(DROP * SR)) + 1)])[:L]
        seg = rmsnorm(seg, 0.12); tt = np.arange(L) / SR + ms; g = np.where(tt < md, 0.42, 0.32).astype(np.float32); g[(tt >= md) & (tt < md + 4.2)] = 1.0
        k = int(0.25 * SR); g = np.convolve(g, np.ones(k) / k, 'same'); g *= np.clip((tt - ms) / 1.0, 0, 1) * np.clip((me - tt) / 0.6, 0, 1); add(mus, seg * g, ms)
    # duck music + ambience under voices
    e = np.convolve(np.abs(vox), np.ones(int(0.3 * SR)) / (0.3 * SR), 'same'); duck = 1 - 0.45 * np.clip(e / 0.03, 0, 1)
    mix = vox + fx * (0.6 + 0.4 * duck) + mus * duck
    pk = np.abs(mix).max(); mix = mix * (0.98 / pk) if pk > 0.98 else mix
    return mix
# ---------- main
def ts(x): return f"{int(x // 3600):02d}:{int(x % 3600 // 60):02d}:{int(x % 60):02d},{int(round((x % 1) * 1000)) % 1000:03d}"
def build(part):
    segs, total = timeline(part); print(part, 'total', round(total, 1), 'beats', len(segs), flush=True)
    clips = []
    for i, s in enumerate(segs):
        f0, f1 = round(s['t'] * FPS), round((s['t'] + s['dur']) * FPS); clips.append(beat_clips(s, part, f0, f1, i == 0))
    tag = {'p1': 'MIKIE編', 'p2': 'MISAKO編'}[part]; v = f'{CACHE}/{part}_video.mp4'; concat(clips, v)
    VD = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', v], capture_output=True, text=True).stdout)
    mix = audio(part, segs, total); a = f'{CACHE}/{part}_audio.wav'
    with wave.open(a, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix[:int(VD * SR)] * 32767).astype(np.int16).tobytes())
    out = f'{OUT}/{tag}_絵コンテ動画_v10.mp4'
    ff(['-i', v, '-i', a, '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100', '-c:a', 'aac', '-b:a', '192k', '-shortest', out])
    with open(out[:-4] + '.srt', 'w') as f:
        n = 0
        for s in segs:
            for sp, tx, t0, du in s['lines']:
                n += 1; f.write(f"{n}\n{ts(t0)} --> {ts(t0 + du + 0.15)}\n{NAME[sp]}：{tx.replace('⭐︎', '☆')}\n\n")
    json.dump([dict(t=round(s['t'], 2), beat=s['bi'], img=s['bt']['img'] if isinstance(s['bt']['img'], str) else s['bt']['img'][1],
                    lines=[f'{sp}:{tx}' for sp, tx, *_ in s['lines']]) for s in segs], open(out[:-4] + '_timeline.json', 'w'), ensure_ascii=False, indent=0)
    print('done', out, round(VD, 1), flush=True); return out
if __name__ == '__main__':
    for p in (['p1', 'p2'] if sys.argv[1] == 'all' else [sys.argv[1]]): build(p)
