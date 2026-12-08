# MIKIE part animatic: stills + Ken Burns + subtitles + Fish voices + OP segment + sfx. Private, scratchpad only.
import json, hashlib, os, subprocess, sys, numpy as np, wave, shutil
from PIL import Image, ImageDraw, ImageFont
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
from p1_board import B
S = '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
D = '/home/user/obolo_order/design/mv-art/out/mikiemv/d/'
FB = S + '/fonts/ZenKakuGothicNew-Bold.ttf'
def F(n): return ImageFont.truetype(FB, n)
W = 1080; FPS = 30; SR = 44100
T = H + '/tmp'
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
def base(img):
    if img.startswith('NEWS:'): return news(img[5:])
    if img.startswith('PH:'): return phone_shot(img[3:])
    if img == 'black': return Image.new('RGB', (W, W))
    return Image.open(D + f'{img}.jpg').convert('RGB')
SONG = '/root/.claude/uploads/ac69fdb9-576b-5981-be84-46c5c21bbc54/3e028882-MIKIE____.mp3'
OPV = S + '/MIKIE_DRILL_OP_v24_movie.mp4'; OP0 = 0.0; OPEND = 96.9
LYR = json.load(open(S + '/mk3/lyrics_timed.json'))
segs = []; t = 0.0
LEAD, TAIL = 0.12, 0.38
for bi, bt in enumerate(B):
    if bt['img'] == 'op':
        segs.append(dict(bi=bi, li=0, img='op', sp=None, tx=None, note='', t=t, dur=OPEND - OP0, vo=None, shake=False, sfx=None, white=False)); t += OPEND - OP0; continue
    lines = bt['lines'] or [(None, None)]
    for li, (sp, tx) in enumerate(lines):
        if sp:
            v = idx[key(sp, tx)]; dur = LEAD + v['dur'] + TAIL; vo = (f'{H}/vo/{key(sp, tx)}.wav', t + LEAD)
        else:
            dur = bt['d'] or 1.5; vo = None
        segs.append(dict(bi=bi, li=li, img=bt['img'], sp=sp, tx=tx, note=bt.get('note', ''), t=t, dur=dur, vo=vo, shake=bt.get('shake', False), zoomin=bt.get('zoomin', False),
                         sfx=bt.get('sfx') if li == 0 else None, white=bt.get('whiteout', False)))
        t += dur
print('total', round(t, 1), 'segments', len(segs))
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
    if s['img'] == 'op':
        ins, chain, last = [], '[0]scale=1080:1080:flags=lanczos,fps=30[v0]', 'v0'
        L = [(a - OP0, b - OP0, tx) for a, b, tx in LYR if b > OP0]
        for j, (a, b, tx) in enumerate(L):
            p = f'{T}/ly{j:02d}.png'; lyric_png(tx, p); ins += ['-i', p]
            chain += f";[{last}][{j + 1}]overlay=0:0:enable='between(t,{max(0, a):.2f},{b:.2f})'[v{j + 1}]"; last = f'v{j + 1}'
        chain += f";[{last}]format=yuv420p[o]"
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(OP0), '-i', OPV] + ins + ['-filter_complex', chain, '-map', '[o]', '-t', str(s['dur']), '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', out], check=True)
        lst.write(f"file '{out}'\n"); continue
    im = base(s['img']).resize((1620, 1620), Image.LANCZOS); bp = f'{T}/b{k:03d}.jpg'; im.save(bp, quality=92)
    top = subimg(s['sp'], s['tx'], s['note'] if s['li'] == 0 else ''); tp = f'{T}/t{k:03d}.png'; top.save(tp)
    n = max(1, round(s['dur'] * FPS))
    beat = [x for x in segs if x['bi'] == s['bi']]; bt0 = beat[0]['t']; btd = sum(x['dur'] for x in beat)
    z0 = 1.0 + 0.07 * (s['t'] - bt0) / btd; z1 = 1.0 + 0.07 * (s['t'] + s['dur'] - bt0) / btd
    vf = f"[0]zoompan=z='{z0}+({z1 - z0})*on/{n}':d={n}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={W}x{W}:fps={FPS}"
    if s.get('zoomin'):
        x0, y0, x1, y1 = SCR.get('r') or screen_rect(Image.open(D + 'p1-08-phone.jpg').convert('RGB').resize((W, W)))
        cx, cy = (x0 + x1) / 2 * 1.5, (y0 + y1) / 2 * 1.5; zf = W / (x1 - x0)
        vf = f"[0]zoompan=z='1+({zf}-1)*pow(on/{n},2)':d={n}:x='{cx}-iw/zoom/2':y='{cy}-ih/zoom/2':s={W}x{W}:fps={FPS}"
    if s['shake']: vf += f",crop=1040:1040:'20+14*sin(n*2.3)':'20+14*cos(n*1.9)',scale={W}:{W}"
    vf += "[bg];[bg][1]overlay=0:0"
    if k == 0: vf += ",fade=t=in:st=0:d=0.5"
    if s['white']: vf += f",fade=t=out:st={max(0, s['dur'] - 1.0)}:d=1.0:color=white"
    vf += ",format=yuv420p"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-i', bp, '-loop', '1', '-i', tp, '-filter_complex', vf, '-frames:v', str(n), '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', out], check=True)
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
N = int(VD * SR) + SR; mix = np.zeros(N, np.float32)
for s in segs:
    if s['vo']:
        x = load(s['vo'][0]); i = int(s['vo'][1] * SR); mix[i:i + len(x)] += x[:N - i] * 0.95
    if s.get('sfx'):
        x = sfx(s['sfx']).astype(np.float32); i = int(s['t'] * SR); mix[i:i + len(x)] += x[:N - i]
    if s['img'] == 'op':
        song = load(SONG)[int(OP0 * SR):]; i = int(s['t'] * SR); L = min(len(song), int(s['dur'] * SR))
        fo = np.clip((L - np.arange(L)) / (1.2 * SR), 0, 1); mix[i:i + L] += song[:L] * 0.85 * fo
mix = np.clip(mix, -1, 1)
with wave.open(T + '/audio.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix[:int(VD * SR)] * 32767).astype(np.int16).tobytes())
out = S + '/MIKIE編_絵コンテ動画_v6.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', T + '/video.mp4', '-i', T + '/audio.wav', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', out], check=True)
print('done', out, round(VD, 1))
