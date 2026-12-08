# Anime OP (short): edit list over the v24 MV + drama inserts. Private, scratchpad only.
import json, os, subprocess, numpy as np, wave
from PIL import Image, ImageDraw, ImageFont
S = '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
H = S + '/mk11'; T = H + '/tmp'; os.makedirs(T, exist_ok=True)
D = '/home/user/obolo_order/design/mv-art/out/mikiemv/d/'
V24 = S + '/MIKIE_DRILL_OP_v24_movie.mp4'
SONG = '/root/.claude/uploads/ac69fdb9-576b-5981-be84-46c5c21bbc54/3e028882-MIKIE____.mp3'
W, FPS, SR = 1080, 30, 44100
bt = np.load(S + '/mk3/beats.npy')
# --- song edit: [0, A1) + [B1, A2) + [B2, end)
A1, B1 = bt[96], bt[204]          # after "PartyへGO" -> chorus pickup (108 beats = 27 bars)
A2, B2 = bt[250], bt[266]         # outro: drop 16 beats
END = 96.94
NEWSONG = '/root/.claude/uploads/ac69fdb9-576b-5981-be84-46c5c21bbc54/12d9c397-MIKIE___________.mp3'
NMAP = [(0.0, 10.75, 0.0), (10.75, 22.28, 10.97), (22.28, 26.0, None), (26.0, 38.3, 43.9), (38.3, 44.45, 43.82), (44.45, 46.0, 50.73)]
def to_edit(t):
    for a, b, off in NMAP:
        if off is not None and a <= t - off < b: return t - off
    return None
LEN = 45.976
SEGS = [(0, LEN)]
# --- shot list in EDIT time: (start, kind, src, extra)
E1 = A1; E2 = E1 + (A2 - B1)
def v(t_orig): return ('v24', t_orig)
def im(n, shake=False): return ('img', n, shake)
def x(n): return im(n)
SHOTS = [
    (0.0, x('op9-g01-car-aerial')), (2.40, x('op9-g01-car')), (4.43, x('op7-f1-face-crop')), (5.10, x('op7-f2-face-crop')), (5.77, x('op7-f3-face-crop')), (6.37, x('op9-g07-bust')),
    (7.90, v(7.90)),
    (10.75, x('op8-g07-cherry')), (12.20, x('op9-g07-face')), (14.16, x('op6-g05-sit')), (16.63, x('op6-g09-side')),
    (18.93, x('op6-g11-necklace-crop')), (21.36, x('op7-k-car')),
    (23.00, x('op7-k-phone')), (24.00, x('op6-k5-change')), (25.30, x('op8-k6-run')),
    (26.63, x('op6-c4-bust')), (28.10, x('op9-c4-wide')), (29.50, x('op9-c-gym')), (31.30, x('op9-c-field')), (33.10, x('op3-c4b-feet')),
    (34.73, x('op9-c5-kids')), (35.90, x('op9-c6-gym-aerial')), (36.90, x('op9-c6-gym-wide')), (38.28, x('op6-c9-face')), (40.10, x('op9-c10-pose')), (43.20, x('op7-c8-solo')),
]
SHOTS = [(round(s, 3), k) for s, k in SHOTS]
SHOTS.sort(key=lambda x: x[0])
def edit_to_orig(te):
    off = 0.0
    for a, b in SEGS:
        if te < off + (b - a): return a + te - off
        off += b - a
    return END
# --- render segments
lst = open(T + '/list.txt', 'w')
for i, (st, k) in enumerate(SHOTS):
    en = SHOTS[i + 1][0] if i + 1 < len(SHOTS) else LEN
    dur = en - st; n = max(1, round(dur * FPS)); out = f'{T}/s{i:02d}.mp4'
    if k[0] == 'v24':
        # follow the v24 timeline, honoring the song cuts inside this shot
        o0 = k[1]; parts = []; te = st
        while te < en - 1e-3:
            o = edit_to_orig(te) if k[1] == edit_to_orig(st) or True else o0
            # segment boundary in edit time
            off = 0.0; seg_end_edit = LEN
            for a, b in SEGS:
                if te < off + (b - a): seg_end_edit = off + (b - a); break
                off += b - a
            pe = min(en, seg_end_edit); parts.append((edit_to_orig(te), pe - te)); te = pe
        if True:
            parts = [(k[1], dur)]
        fl = ''; ins = []
        for j, (o, d) in enumerate(parts): ins += ['-ss', f'{o:.3f}', '-t', f'{d:.3f}', '-i', V24]
        fc = ''.join(f'[{j}]scale={W}:{W}:flags=lanczos,fps={FPS},setpts=PTS-STARTPTS[p{j}];' for j in range(len(parts)))
        fc += ''.join(f'[p{j}]' for j in range(len(parts))) + f'concat=n={len(parts)}:v=1:a=0,format=yuv420p[o]'
        subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ins + ['-filter_complex', fc, '-map', '[o]', '-frames:v', str(n), '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', out], check=True)
    else:
        img = Image.open(D + k[1] + '.jpg').convert('RGB').resize((1620, 1620), Image.LANCZOS); bp = f'{T}/b{i:02d}.jpg'; img.save(bp, quality=92)
        zp = f"zoompan=z='1.0+0.09*on/{n}':d={n}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={W}x{W}:fps={FPS}"
        if k[2]: zp += f",crop=1030:1030:'25+18*sin(n*2.3)':'25+18*cos(n*1.9)',scale={W}:{W}"
        if i == 0: zp += ",fade=t=in:st=0:d=0.8"
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-i', bp, '-vf', zp + ',format=yuv420p', '-frames:v', str(n), '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', out], check=True)
    lst.write(f"file '{out}'\n")
lst.close()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', T + '/list.txt', '-c', 'copy', T + '/video.mp4'], check=True)
subprocess.run(['ffmpeg','-v','error','-y','-i',NEWSONG,'-ac','2','-ar',str(SR),T+'/audio.wav'],check=True)
# --- lyric telops (edit time)
FB = S + '/fonts/ZenKakuGothicNew-Bold.ttf'
LYR = json.load(open(S + '/mk3/lyrics_timed.json'))
L = [(0.8, 9.1, 'Ayy Ayy Ayy'), (9.2, 10.7, 'MIKIE⭐︎DRILL  Are you ready?'),
     (10.75, 13.38, '北海道生まれで 中身は韓国'), (13.53, 16.28, '一人で子供３人育てゲトったこのFlow'), (16.43, 19.08, '今年65で 年金START'),
     (19.23, 21.08, '年金もジュエリーに変えて'), (21.23, 22.18, 'Partyへ Go'), (22.3, 23.95, 'て思ったら月曜日'), (24.05, 26.4, 'やばい 学校だ'),
     (27.0, 28.05, 'MIKIE⭐︎MIKIE⭐︎'), (28.1, 28.95, 'Run Run Run'), (29.0, 30.35, '遅刻遅刻遅刻'), (30.4, 31.25, 'Go Go Go'),
     (31.3, 33.05, '目にも止まらねぇ速度で'), (33.1, 33.85, 'Run Run Run'), (34.0, 35.75, '泣く子も横揺れ'), (35.9, 37.75, 'One One One'),
     (38.3, 40.1, '間に合ったこれがMIKIE⭐︎Style')]
ins, chain, last = [], '[0:v]null[v0]', 'v0'
for j, (a, b, tx) in enumerate(L):
    im_ = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im_); t2 = tx.replace('⭐︎', '☆'); f = ImageFont.truetype(FB, 56)
    tw = d.textlength(t2, font=f)
    if tw > W - 80: f = ImageFont.truetype(FB, int(56 * (W - 80) / tw)); tw = d.textlength(t2, font=f)
    xx, yy = (W - tw) / 2, W - 150
    for dx in range(-4, 5, 2):
        for dy in range(-4, 5, 2): d.text((xx + dx, yy + dy), t2, font=f, fill=(0, 0, 0, 210))
    d.text((xx, yy), t2, font=f, fill=(255, 255, 255)); p = f'{T}/ly{j:02d}.png'; im_.save(p); ins += ['-i', p]
    chain += f";[{last}][{j + 2}:v]overlay=0:0:enable='between(t,{a:.2f},{b:.2f})'[v{j + 1}]"; last = f'v{j + 1}'
chain += f";[{last}]fade=t=out:st={LEN - 1.0:.2f}:d=1.0,format=yuv420p[o]"
fin = S + '/MIKIE_DRILL_アニメOP_short_v23.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', T + '/video.mp4', '-i', T + '/audio.wav'] + ins + ['-filter_complex', chain, '-map', '[o]', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-c:a', 'aac', '-b:a', '192k', '-shortest', fin], check=True)
print('done', fin)
for s, k in SHOTS: print(round(s, 2), k)
