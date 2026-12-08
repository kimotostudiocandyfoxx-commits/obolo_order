# MIKIE part animatic: stills + Ken Burns + subtitles + Fish voices + OP segment + sfx. Private, scratchpad only.
import sys; sys.path.insert(0, '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk14'); from haze2 import haze_frames
import json, hashlib, os, subprocess, sys, numpy as np, wave, shutil
from PIL import Image, ImageDraw, ImageFont
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
from p1_board import B as B0
B = B0
INTRO = S0 = '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk13/'
S = '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
D = '/home/user/obolo_order/design/mv-art/out/mikiemv/d/'
FB = S + '/fonts/ZenKakuGothicNew-Bold.ttf'
def F(n): return ImageFont.truetype(FB, n)
SRT_OUT = '/dev/null'
W = 1080; WW, HH = 1920, 1080; FPS = 30; SR = 44100
DH = '/home/user/obolo_order/design/mv-art/out/mikiemv/h/'
from PIL import ImageFilter, ImageEnhance
def wide(im):
    if im.size == (WW, HH): return im
    im = im.convert('RGB'); sq = im.resize((HH, HH), Image.LANCZOS)
    bg = ImageEnhance.Brightness(im.resize((WW, HH)).filter(ImageFilter.GaussianBlur(40))).enhance(0.45)
    bg.paste(sq, ((WW - HH) // 2, 0)); return bg
def widetop(im):
    c = Image.new('RGBA', (WW, HH), (0, 0, 0, 0)); c.paste(im, ((WW - W) // 2, 0)); return c
T = H + '/tmpw1'
if os.environ.get('AUDIO_ONLY') != '1': shutil.rmtree(T, ignore_errors=True)
os.makedirs(T, exist_ok=True)
idx = json.load(open(H + '/vo/index.json'))
def key(sp, tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
NAME = {'Mi': ('ミキエ', (255, 120, 190)), 'S': ('ソウタ', (120, 200, 255)), 'SN': ('ソウタ（ナレーション）', (120, 200, 255)), 'Y': ('ユイ', (255, 200, 120)),
        'T': ('先生', (180, 230, 140)), 'FA': ('友だちA', (220, 200, 255)), 'FB': ('友だちB', (200, 230, 220)), 'MS': ('MISAKO（通信）', (255, 90, 160))}
PROG = 'New Generation K-POP'
def ui(viewers, comments):
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 86], fill=(0, 0, 0, 150))
    d.rounded_rectangle([20, 22, 140, 66], 10, fill=(230, 30, 50, 255)); d.text((34, 24), '● LIVE', font=F(30), fill='white')
    d.text((160, 26), PROG, font=F(30), fill='white')
    t = f'視聴 {viewers:,}'; tw = d.textlength(t, font=F(30)); d.text((W - tw - 24, 26), t, font=F(30), fill='white')
    y = W - 250 - len(comments) * 66
    for name, c in comments:
        f = F(32); w = d.textlength(c, font=f) + d.textlength(name + '  ', font=F(22)) + 40
        d.rounded_rectangle([24, y, 24 + w, y + 54], 27, fill=(0, 0, 0, 150))
        d.text((44, y + 15), name, font=F(22), fill=(160, 220, 255, 255)); d.text((44 + d.textlength(name + '  ', font=F(22)), y + 8), c, font=f, fill='white'); y += 66
    return im
def wrap(t, n=19):
    out, cur = [], ''
    for ch in t:
        cur += ch
        if len(cur) >= n and ch in '、。！？…」』 　' or len(cur) >= n + 4: out.append(cur); cur = ''
    if cur: out.append(cur)
    return out
def subimg(sp, tx, note=''):
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if sp:
        lines = wrap(tx.replace('⭐︎', '☆')); f = F(42); lh = 54
        h = 54 + lh * len(lines) + 24; y0 = W - h - 18
        d.rounded_rectangle([40, y0, W - 40, W - 18], 18, fill=(0, 0, 0, 165))
        nm, col = NAME[sp]; d.text((64, y0 + 12), nm, font=F(28), fill=col)
        for i, l in enumerate(lines): d.text((64, y0 + 50 + i * lh), l, font=f, fill='white')
    elif note:
        f = F(28); tw = d.textlength('（' + note + '）', font=f)
        d.rounded_rectangle([W / 2 - tw / 2 - 18, W - 74, W / 2 + tw / 2 + 18, W - 24], 14, fill=(0, 0, 0, 120))
        d.text((W / 2 - tw / 2, W - 68), '（' + note + '）', font=f, fill=(230, 230, 230))
    return im

SCR = {}
def screen_rect(im):
    a = np.asarray(im).astype(int); m = (a.min(axis=2) > 225); ys, xs = np.where(m)
    return [int(np.percentile(xs, 3)), int(np.percentile(ys, 3)), int(np.percentile(xs, 97)), int(np.percentile(ys, 97))]
def phone_shot(kind):
    im = Image.open(D + 'p1-08-phone.jpg').convert('RGB').resize((W, W)); x0, y0, x1, y1 = screen_rect(im); SCR['r'] = (x0, y0, x1, y1)
    a = np.asarray(im).copy(); mm = a.min(axis=2) > 200; a[mm] = (10, 10, 14); im = Image.fromarray(a)
    x0, y0, x1, y1 = [int(v) for v in (np.percentile(np.where(mm)[1], 1), np.percentile(np.where(mm)[0], 1), np.percentile(np.where(mm)[1], 99), np.percentile(np.where(mm)[0], 99))]; SCR['r'] = (x0, y0, x1, y1)
    w, h = x1 - x0, y1 - y0; d = ImageDraw.Draw(im)
    if kind == 'notify':
        d.rectangle([x0, y0, x1, y1], fill=(12, 14, 24))
        d.rounded_rectangle([x0 + w * .05, y0 + h * .12, x1 - w * .05, y0 + h * .30], int(w * .05), fill=(245, 245, 250))
        d.rounded_rectangle([x0 + w * .09, y0 + h * .15, x0 + w * .30, y0 + h * .20], 6, fill=(230, 30, 50)); d.text((x0 + w * .11, y0 + h * .152), '● LIVE', font=F(max(10, int(w * .055))), fill='white')
        d.text((x0 + w * .09, y0 + h * .225), PROG, font=F(max(10, int(w * .07))), fill=(20, 20, 30))
    else:
        sh = Image.open(D + 'p2-10-02-sing-st.jpg').convert('RGB'); sw = int(w); sh = sh.resize((sw, sw)); top = y0 + int((h - sw) * .3)
        d.rectangle([x0, y0, x1, y1], fill=(10, 10, 14)); im.paste(sh, (x0, top)); d = ImageDraw.Draw(im)
        d.rounded_rectangle([x0 + 8, top + 8, x0 + 8 + w * .26, top + 8 + w * .09], 5, fill=(230, 30, 50)); d.text((x0 + 14, top + 10), '● LIVE', font=F(max(10, int(w * .06))), fill='white')
        yy = top + sw + 10
        for nm, c in [('mii_22', 'うまっ'), ('kpop_ok', 'レベル高すぎ'), ('yuzu', 'これは受かる')]:
            d.text((x0 + 10, yy), nm, font=F(max(9, int(w * .045))), fill=(140, 200, 255)); d.text((x0 + 10 + w * .3, yy - 2), c, font=F(max(10, int(w * .06))), fill='white'); yy += w * .09
    return im
NEWS = [('速報', 'AI、人間の仕事の半分を奪う'), ('芸能', '人気俳優、不倫発覚'), ('経済', '物価、また上昇'), ('国際', '大きな戦争の足音'), ('話題', '"このままだと終わる" 専門家')]
def news(kind):
    im = Image.new('RGB', (W, W), (8, 9, 14)); d = ImageDraw.Draw(im)
    n = 5 if kind == 'fog' else int(kind)
    for i, (tag, t) in enumerate(NEWS[:n]):
        y = 50 + i * 150; x = 60 + (i % 2) * 30
        d.rounded_rectangle([x, y, W - 90 + (i % 2) * 30, y + 128], 20, fill=(34, 36, 46))
        d.rounded_rectangle([x + 24, y + 22, x + 124, y + 62], 8, fill=(220, 40, 50)); d.text((x + 40, y + 24), tag, font=F(28), fill='white')
        d.text((x + 24, y + 68), t, font=F(44), fill=(240, 240, 245))
    if kind == 'fog':
        sm = Image.open(D + 'p1-00-smoke.jpg').convert('RGB').resize((W, W))
        im = Image.blend(im, Image.fromarray(np.maximum(np.asarray(im), np.asarray(sm)).astype('uint8')), 0.75)
        a = np.asarray(im).astype(float); g = np.asarray(sm.convert('L')).astype(float)[..., None] / 255
        im = Image.fromarray((a * (1 - 0.55 * g)).clip(0, 255).astype('uint8'))
    return im

def phone_ui(kind):
    im = Image.new('RGB', (W, W), (14, 15, 22)); d = ImageDraw.Draw(im)
    px0, py0, px1, py1 = 250, 30, 830, 1050
    d.rounded_rectangle([px0 - 14, py0 - 14, px1 + 14, py1 + 14], 70, fill=(30, 30, 36)); d.rounded_rectangle([px0, py0, px1, py1], 58, fill=(248, 248, 250))
    d.rounded_rectangle([490, py0 + 14, 590, py0 + 42], 14, fill=(30, 30, 36))
    d.text((px0 + 40, py0 + 16), '12:34', font=F(26), fill=(30, 30, 40))
    if kind == 'ai':
        d.rectangle([px0, py0 + 60, px1, py1 - 20], fill=(40, 60, 110))
        for i in range(10): d.ellipse([px0 + 60 + i * 50, py0 + 400 + (i % 3) * 30, px0 + 90 + i * 50, py0 + 430 + (i % 3) * 30], fill=(70, 95, 150))
        d.text((px0 + 150, py0 + 150), '12:34', font=F(110), fill=(240, 244, 255))
        d.rounded_rectangle([px0 + 24, py0 + 330, px1 - 24, py0 + 560], 34, fill=(250, 250, 252))
        d.rounded_rectangle([px0 + 50, py0 + 360, px0 + 110, py0 + 420], 14, fill=(120, 80, 230)); d.text((px0 + 64, py0 + 368), '♪', font=F(40), fill='white')
        d.text((px0 + 128, py0 + 366), '作曲アプリ ・ AI診断', font=F(26), fill=(90, 90, 100)); d.text((px1 - 110, py0 + 366), 'いま', font=F(24), fill=(140, 140, 150))
        d.text((px0 + 50, py0 + 438), 'demo_07 の分析が完了しました', font=F(30), fill=(20, 20, 30))
        d.text((px0 + 50, py0 + 486), 'ヒット予測：', font=F(34), fill=(20, 20, 30)); d.text((px0 + 50 + d.textlength('ヒット予測：', font=F(34)), py0 + 480), '2%', font=F(42), fill=(220, 40, 50))
        return im
    if kind == 'msg':
        d.text((px0 + 36, py0 + 70), 'メッセージ', font=F(44), fill=(20, 20, 30))
        rows = [('クラスのグループ', 'ねえ明日の課題って…', 99), ('母', '今日は遅くなるから', 3), ('部活', '【至急】集合時間変更', 12), ('ケンタ', '昨日の動画見た？ｗ', 5),
                ('バイト先', 'シフトの件で', 2), ('ユウキ', 'おーい', 8), ('公式', 'あなたへのおすすめ', 1)]
        y = py0 + 140
        for nm, tx, n in rows:
            d.ellipse([px0 + 30, y + 8, px0 + 100, y + 78], fill=(180, 200, 230)); d.text((px0 + 118, y + 8), nm, font=F(30), fill=(20, 20, 30))
            d.text((px0 + 118, y + 46), tx, font=F(24), fill=(120, 120, 130))
            bx = px1 - 80; d.ellipse([bx, y + 22, bx + 52, y + 74], fill=(230, 40, 50)); t = str(n); tw = d.textlength(t, font=F(24)); d.text((bx + 26 - tw / 2, y + 34), t, font=F(24), fill='white')
            y += 118
    else:
        tag, head, sub = ('芸能', '人気俳優、不倫発覚', '本人が謝罪動画を公開「すべて私の責任です」') if kind == 'furin' else ('速報', '有名社長、逮捕', '「容疑を認めている」関係者')
        d.text((px0 + 36, py0 + 70), 'ニュース', font=F(44), fill=(20, 20, 30))
        d.rectangle([px0 + 30, py0 + 140, px1 - 30, py0 + 460], fill=(60, 64, 80))
        if kind == 'furin':
            d.polygon([(540 - 50, py0 + 250), (540 - 50, py0 + 350), (540 + 60, py0 + 300)], fill=(240, 240, 245))
        d.rounded_rectangle([px0 + 30, py0 + 490, px0 + 130, py0 + 530], 8, fill=(220, 40, 50)); d.text((px0 + 46, py0 + 492), tag, font=F(28), fill='white')
        d.text((px0 + 30, py0 + 550), head, font=F(48), fill=(20, 20, 30))
        for i, l in enumerate(wrap(sub, 12)): d.text((px0 + 30, py0 + 630 + i * 44), l, font=F(30), fill=(90, 90, 100))
        for i in range(3):
            y = py0 + 780 + i * 80; d.rectangle([px0 + 30, y, px0 + 150, y + 64], fill=(200, 204, 214)); d.rectangle([px0 + 170, y + 8, px1 - 60, y + 24], fill=(210, 210, 216)); d.rectangle([px0 + 170, y + 38, px1 - 160, y + 52], fill=(225, 225, 230))
    return im
def base(img):
    if img.startswith('PAN:') and os.path.exists(DH + img[4:] + '.jpg'): return Image.open(DH + img[4:] + '.jpg').convert('RGB').resize((WW, HH))
    if not img.startswith(('UI:', 'PAN:', 'NEWS:', 'PH:')) and img != 'black' and os.path.exists(DH + img + '.jpg'): return Image.open(DH + img + '.jpg').convert('RGB').resize((WW, HH))
    return wide(base0(img))
def base0(img):
    if img.startswith('UI:'): return phone_ui(img[3:])
    if img.startswith('PAN:'): return Image.open(D + img[4:] + '.jpg').convert('RGB')
    if img.startswith('NEWS:'): return news(img[5:])
    if img.startswith('PH:'): return phone_shot(img[3:])
    if img == 'black': return Image.new('RGB', (W, W))
    return Image.open(D + f'{img}.jpg').convert('RGB')
SONG = '/root/.claude/uploads/ac69fdb9-576b-5981-be84-46c5c21bbc54/3e028882-MIKIE____.mp3'
OPV = S + '/MIKIE_DRILL_アニメOP_short_v34.mp4'; OP0 = 0.0; OPEND = 45.93
LYR = json.load(open(S + '/mk3/lyrics_timed.json'))
segs = []; t = 0.0
LEAD, TAIL = 0.08, 0.28
for bi, bt in enumerate(B):
    if bt['img'] == 'intro':
        d0 = float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',INTRO+'intro_full.mp4'],capture_output=True,text=True).stdout)
        segs.append(dict(bi=bi, li=0, img='intro', sp=None, tx=None, note='', t=t, dur=d0, vo=None, shake=False, sfx=None, white=False)); t += d0; continue
    if bt['img'] == 'op':
        segs.append(dict(bi=bi, li=0, img='op', sp=None, tx=None, note='', t=t, dur=OPEND - OP0, vo=None, shake=False, sfx=None, white=False)); t += OPEND - OP0; continue
    lines = bt['lines'] or [(None, None)]
    for li, (sp, tx) in enumerate(lines):
        if sp:
            v = idx[key(sp, tx)]; dur = LEAD + v['dur'] + TAIL; vo = (f'{H}/vo/{key(sp, tx)}.wav', t + LEAD)
        else:
            dur = bt['d'] or 1.5; vo = None
        segs.append(dict(bi=bi, li=li, img=bt['img'], sp=sp, tx=tx, note=bt.get('note', ''), t=t, dur=dur, vo=vo, shake=bt.get('shake', False), zoomin=bt.get('zoomin', False),
                         sfx=bt.get('sfx') if li == 0 else None, white=bt.get('whiteout', False), haze=bt.get('haze')))
        t += dur
print('total', round(t, 1), 'segments', len(segs))

def _ts(x): h=int(x//3600); m=int(x%3600//60); sec=x%60; return f"{h:02d}:{m:02d}:{int(sec):02d},{int(round((sec-int(sec))*1000))%1000:03d}"
with open(SRT_OUT,'w') as _f:
    _n=0
    for _s in segs:
        if _s.get('sp') and _s.get('tx'):
            _n+=1; _f.write(f"{_n}\n{_ts(_s['t'])} --> {_ts(_s['t']+_s['dur'])}\n{NAME[_s['sp']][0]}：{_s['tx'].replace('⭐︎','☆')}\n\n")
json.dump([(round(x['t'],1),x['img'],x.get('sp'),(x.get('tx') or '')[:30]) for x in segs],open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/'+os.path.basename(H)+'_tl.json','w'),ensure_ascii=False); sys.exit(0)
_subimg0 = subimg
def subimg(sp, tx, note=''): return Image.new('RGBA', (W, W), (0, 0, 0, 0))
def lyric_png(tx, p):
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im); f = F(54); tx = tx.replace('⭐︎', '☆')
    tw = d.textlength(tx, font=f)
    if tw > W - 80: f = F(int(54 * (W - 80) / tw)); tw = d.textlength(tx, font=f)
    x = (W - tw) / 2; y = W - 150
    for dx in range(-4, 5, 2):
        for dy in range(-4, 5, 2): d.text((x + dx, y + dy), tx, font=f, fill=(0, 0, 0, 200))
    d.text((x, y), tx, font=f, fill=(255, 255, 255)); im.save(p)
AUDIO_ONLY = os.environ.get('AUDIO_ONLY') == '1'
lst = open(T + '/list.txt', 'w')
for k, s in (enumerate([]) if AUDIO_ONLY else enumerate(segs)):
    out = f'{T}/s{k:03d}.mp4'
    if s['img'] == 'intro':
        subprocess.run(['ffmpeg','-v','error','-y','-i',INTRO+'intro_full.mp4','-vf','scale=1080:1080,split[q1][q2];[q1]scale=1920:1080,boxblur=30,eq=brightness=-0.25[qb];[qb][q2]overlay=420:0,setsar=1','-r',str(FPS),'-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p',out],check=True)
        lst.write(f"file '{out}'\n"); continue
    if s['img'] == 'op':
        ins, chain, last = [], '[0]scale=1080:1080:flags=lanczos,fps=30,split[q1][q2];[q1]scale=1920:1080,boxblur=30,eq=brightness=-0.25[qb];[qb][q2]overlay=420:0,setsar=1[v0]', 'v0'
        L = []
        for j, (a, b, tx) in enumerate(L):
            p = f'{T}/ly{j:02d}.png'; lyric_png(tx, p); ins += ['-i', p]
            chain += f";[{last}][{j + 1}]overlay=0:0:enable='between(t,{max(0, a):.2f},{b:.2f})'[v{j + 1}]"; last = f'v{j + 1}'
        chain += f";[{last}]format=yuv420p[o]"
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(OP0), '-i', OPV] + ins + ['-filter_complex', chain, '-map', '[o]', '-t', str(s['dur']), '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', out], check=True)
        lst.write(f"file '{out}'\n"); continue
    if s['img'].startswith('PAN:') and not os.path.exists(DH + s['img'][4:] + '.jpg'):
        pi = base(s['img']); ph = 1080; pw = round(pi.width * ph / pi.height); pi = pi.resize((pw, ph), Image.LANCZOS); bp = f'{T}/b{k:03d}.jpg'; pi.save(bp, quality=92)
        top = subimg(s['sp'], s['tx'], s['note'] if s['li'] == 0 else ''); tp = f'{T}/t{k:03d}.png'; top.save(tp); n = max(1, round(s['dur'] * FPS))
        vf = f"[0]crop={W}:{W}:'({pw - W})*(1-(0.5-0.5*cos(PI*min(n/{n - 1},1))))':0[bg];[bg][1]overlay=0:0,format=yuv420p"
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-i', bp, '-loop', '1', '-i', tp, '-filter_complex', vf, '-frames:v', str(n), '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', out], check=True)
        lst.write(f"file '{out}'\n"); continue
    im = base(s['img']).resize((2880, 1620), Image.LANCZOS); bp = f'{T}/b{k:03d}.jpg'; im.save(bp, quality=92)
    top = widetop(subimg(s['sp'], s['tx'], s['note'] if s['li'] == 0 else '')); tp = f'{T}/t{k:03d}.png'; top.save(tp)
    n = max(1, round(s['dur'] * FPS))
    beat = [x for x in segs if x['bi'] == s['bi']]; bt0 = beat[0]['t']; btd = sum(x['dur'] for x in beat)
    z0 = 1.0 + 0.07 * (s['t'] - bt0) / btd; z1 = 1.0 + 0.07 * (s['t'] + s['dur'] - bt0) / btd
    vf = f"[0]zoompan=z='{z0}+({z1 - z0})*on/{n}':d={n}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={WW}x{HH}:fps={FPS}"
    if s.get('zoomin'):
        x0, y0, x1, y1 = SCR.get('r') or screen_rect(Image.open(D + 'p1-08-phone.jpg').convert('RGB').resize((W, W)))
        cx, cy = ((x0 + x1) / 2 + (WW - W) / 2) * 1.5, (y0 + y1) / 2 * 1.5; zf = W / (x1 - x0)
        vf = f"[0]zoompan=z='1+({zf}-1)*pow(on/{n},2)':d={n}:x='{cx}-iw/zoom/2':y='{cy}-ih/zoom/2':s={WW}x{HH}:fps={FPS}"
    if s['shake']: vf += f",crop=1880:1040:'20+14*sin(n*2.3)':'20+14*cos(n*1.9)',scale={WW}:{HH}"
    hz_in = []
    if False and s.get('haze'):
        hd = f'{T}/hz{k:03d}'; os.makedirs(hd, exist_ok=True)
        for fi, fr in enumerate(haze_frames(n, *s['haze'], W=W, fps=FPS, rise=-0.07, color=(28, 24, 38), alpha=0.85)): fr.save(f'{hd}/{fi:04d}.png')
        hz_in = ['-framerate', str(FPS), '-i', f'{hd}/%04d.png']; vf += "[zz];[zz][2]overlay=0:0"
    vf += "[bg];[bg][1]overlay=0:0"
    if k == -1: vf += ",fade=t=in:st=0:d=0.5"
    if s['white']: vf += f",fade=t=out:st={max(0, s['dur'] - 1.0)}:d=1.0:color=white"
    vf += ",format=yuv420p"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-i', bp, '-loop', '1', '-i', tp] + hz_in + ['-filter_complex', vf, '-frames:v', str(n), '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', out], check=True)
    lst.write(f"file '{out}'\n")
lst.close()
if not AUDIO_ONLY: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', T + '/list.txt', '-c', 'copy', T + '/video.mp4'], check=True)
VD = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', T + '/video.mp4'], capture_output=True, text=True).stdout)
def load(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768
rng = np.random.default_rng(1)
def env(n, a, dcy): tt = np.arange(n) / SR; return np.minimum(tt / a, 1) * np.exp(-tt / dcy)
def sfx(kind):
    if kind in ('demo', 'demo_soft'):  # Souta's demo: soft lo-fi chords + simple melody
        L = 6.0 if kind == 'demo' else 2.6; n = int(L * SR); tt = np.arange(n) / SR; y = np.zeros(n)
        chords = [(220.0, 277.2, 329.6), (174.6, 220.0, 261.6), (196.0, 246.9, 293.7), (164.8, 207.7, 246.9)]
        for j in range(int(L / 1.2) + 1):
            i0 = int(j * 1.2 * SR); m = min(n - i0, int(1.4 * SR))
            if m <= 0: break
            t2 = np.arange(m) / SR
            for f in chords[j % 4]: y[i0:i0 + m] += np.sin(2 * np.pi * f * t2) * env(m, .02, .9) * .18
        mel = [659.3, 587.3, 523.3, 587.3, 659.3, 784.0, 659.3, 587.3, 523.3, 440.0, 523.3, 587.3]
        for j, f in enumerate(mel):
            i0 = int(j * 0.6 * SR); m = min(n - i0, int(0.55 * SR))
            if m <= 0: break
            t2 = np.arange(m) / SR; y[i0:i0 + m] += np.sin(2 * np.pi * f * t2) * env(m, .01, .25) * .12
        y *= np.clip(tt / 0.4, 0, 1) * np.clip((L - tt) / 0.8, 0, 1)
        if kind == 'demo_soft': y = np.convolve(y, np.ones(40) / 40, 'same') * 0.35
        return y * 0.8
    if kind == 'chime':  # school chime, 4 notes
        y = np.zeros(int(2.6 * SR))
        for j, f in enumerate((659.3, 523.3, 587.3, 392.0)):
            n = int(1.6 * SR); tt = np.arange(n) / SR; x = (np.sin(2 * np.pi * f * tt) + .3 * np.sin(2 * np.pi * 2 * f * tt)) * env(n, .005, .5)
            i = int(j * 0.55 * SR); y[i:i + n] += x[:len(y) - i]
        return y * 0.3
    if kind == 'squish':
        n = int(1.0 * SR); tt = np.arange(n) / SR; ph = np.cumsum(180 + 60 * np.sin(2 * np.pi * 3 * tt)) / SR
        return (np.sin(2 * np.pi * ph) * (rng.normal(0, 1, n) * .3 + .7) * np.sin(np.pi * tt / 1.0) * .25)
    if kind == 'splash':
        n = int(1.0 * SR); tt = np.arange(n) / SR; x = rng.normal(0, 1, n) * env(n, .01, .25)
        x = np.convolve(x, np.ones(6) / 6, 'same'); return x * .5
    if kind == 'zawa': return load(INTRO + 'zawa.wav') * 0.8
    if kind == 'gasha':  # metal clank, twice
        n = int(0.35 * SR); tt = np.arange(n) / SR
        one = (sum(np.sin(2 * np.pi * f * tt) * w for f, w in ((420, .5), (1130, .35), (2370, .25), (3810, .15))) + rng.normal(0, .4, n) * np.exp(-tt / .01)) * env(n, .001, .07)
        x = np.zeros(int(0.9 * SR)); x[:n] += one; i = int(0.42 * SR); x[i:i + n] += one * 0.85; return x * 0.45
    if kind == 'heart':  # two low thumps
        n = int(0.25 * SR); tt = np.arange(n) / SR; th = np.sin(2 * np.pi * 52 * tt) * env(n, .004, .06)
        x = np.zeros(int(0.8 * SR)); x[:n] += th; i = int(0.22 * SR); x[i:i + n] += th * .8; return x * 0.9
    if kind == 'pings':
        one = sfx('ping'); y = np.zeros(int(1.4 * SR))
        for j, st in enumerate([0, .18, .3, .45, .55, .62, .7, .78, .84, .9]):
            i = int(st * SR); y[i:i + len(one)] += one[:len(y) - i] * (0.6 + 0.05 * j)
        return y * 0.6
    if kind == 'ping':
        n = int(0.5 * SR); tt = np.arange(n) / SR; x = (np.sin(2 * np.pi * 1320 * tt) + .5 * np.sin(2 * np.pi * 1980 * tt)) * env(n, .003, .12)
        i = int(0.12 * SR); y = np.zeros(n + i); y[:n] += x; y[i:] += x * .7; return y * .25
    if kind == 'slam':
        n = int(0.6 * SR); tt = np.arange(n) / SR
        return (np.sin(2 * np.pi * 60 * tt * np.exp(-tt * 2)) * env(n, .002, .12) + rng.normal(0, .5, n) * env(n, .001, .03)) * 0.6
sys.path.insert(0, S + '/se'); import sfxlib
_sfx0 = sfx
def sfx(kind):
    if kind not in ('demo', 'demo_soft') and os.path.exists(S + f'/se/use/{kind}.wav'): return sfxlib.get(kind)
    r = _sfx0(kind)
    return r if r is not None else sfxlib.get(kind)
def ambk(img):
    return None
    if not isinstance(img, str) or img == 's1-d15-dream': return None
    if img.startswith('p1-05'): return 'roof'
    if img.startswith(('c6-', 's7-', 'p1-06')): return 'cafe'
    if img.startswith(('s1-d08', 's1-d09', 's1-d1', 's1-d2', 'p1-01', 'p1-03', 'p1-04', 's4-', 'UI:', 'PAN:p1-04')): return 'class'
    return None
N = int(VD * SR) + SR; mix = np.zeros(N, np.float32)
for s in segs:
    if s['vo']:
        x = load(s['vo'][0]); i = int(s['vo'][1] * SR); mix[i:i + len(x)] += x[:N - i] * 0.95
    if s.get('sfx'):
        x = sfx(s['sfx']).astype(np.float32); i = int(s['t'] * SR); mix[i:i + len(x)] += x[:N - i]
    if s['img'] == 'intro':
        x = load(INTRO+'intro_full.wav'); i = int(s['t'] * SR); mix[i:i + len(x)] += x[:N - i]
    if s['img'] == 'op':
        song = load(OPV)[int(OP0 * SR):]; i = int(s['t'] * SR); L = min(len(song), int(s['dur'] * SR))
        fo = np.clip((L - np.arange(L)) / (1.2 * SR), 0, 1); mix[i:i + L] += song[:L] * 1.0 * fo
runs = []
for s in segs:
    k = ambk(s['img'])
    if runs and runs[-1][0] == k and abs(runs[-1][2] - s['t']) < 0.05: runs[-1][2] = s['t'] + s['dur']
    else: runs.append([k, s['t'], s['t'] + s['dur']])
AMB = {k: load(S + f'/se/use/amb_{k}.wav') for k in ('class', 'roof', 'cafe')}
for k, a, b in runs:
    if not k: continue
    i0, L = int(a * SR), int((b - a) * SR); src = AMB[k]; bed = np.tile(src, L // len(src) + 1)[:L]
    f = min(int(0.6 * SR), L // 2); g = np.ones(L); g[:f] = np.linspace(0, 1, f); g[L - f:] = np.linspace(1, 0, f)
    mix[i0:i0 + L] += (bed * g * 1.4)[:N - i0]
mix = np.clip(mix, -1, 1)
with wave.open(T + '/audio.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix[:int(VD * SR)] * 32767).astype(np.int16).tobytes())
out = S + '/MIKIE編_絵コンテ動画_横16x9_字幕なし_v2.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', T + '/video.mp4', '-i', T + '/audio.wav', '-c:v', 'copy', '-aspect', '16:9', '-af', 'volume=-2dB,alimiter=limit=0.89:level=false', '-c:a', 'aac', '-b:a', '192k', '-shortest', out], check=True)
print('done', out, round(VD, 1)); shutil.rmtree(T, ignore_errors=True)
