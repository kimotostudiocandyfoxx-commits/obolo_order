# MISAKO part animatic: stills + Ken Burns + live-stream UI + subtitles + Fish voices + MISAKO track. Private, scratchpad only.
import json, hashlib, os, subprocess, sys, numpy as np, wave, shutil
from PIL import Image, ImageDraw, ImageFont
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
from p2_board import B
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
NAME = {'M': ('MISAKO', (255, 90, 160)), 'R': ('リナ', (120, 200, 255)), 'Rn': ('リナ（心の声）', (120, 200, 255)), 'A': ('審査員A', (230, 190, 120)),
        'B': ('審査員B', (180, 230, 140)), 'C': ('審査員C', (255, 220, 90)), 'N5': ('No.5', (200, 200, 255))}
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
def phone():
    im = Image.open(D + 'p2-17-07-phone.jpg').convert('RGB'); a = np.asarray(im).astype(int)
    m = (a.min(axis=2) > 235); ys, xs = np.where(m); x0, x1, y0, y1 = [np.percentile(v, p) for v, p in ((xs, 2), (xs, 98), (ys, 2), (ys, 98))]
    d = ImageDraw.Draw(im); w = x1 - x0
    d.rectangle([x0, y0, x1, y1], fill=(250, 250, 252)); d.text((x0 + 20, y0 + 40), '急上昇', font=F(int(w / 9)), fill=(20, 20, 30))
    d.rounded_rectangle([x0 + 16, y0 + 130, x1 - 16, y0 + 130 + w * 0.62], 16, fill=(30, 20, 45)); d.text((x0 + 30, y0 + 140), '1', font=F(int(w / 5)), fill=(255, 90, 176))
    yy = y0 + 150 + w * 0.62
    for line in ['98歳、歌わず踊らず', '審査員を唸らせる']: d.text((x0 + 20, yy), line, font=F(int(w / 12)), fill=(20, 20, 30)); yy += w / 10
    d.text((x0 + 20, yy + 10), PROG, font=F(int(w / 17)), fill=(120, 120, 140)); return im
def endcard():
    im = Image.new('RGB', (W, W), (8, 8, 12)); d = ImageDraw.Draw(im)
    for t, y, s, c in [('MIKIE☆DRILL', 380, 76, (255, 255, 255)), ('×', 470, 50, (180, 180, 190)), ('MISAKO☆Fanfare・HEAD・TRANCE', 540, 54, (255, 90, 160)), ('obolo', 700, 70, (255, 255, 255))]:
        tw = d.textlength(t, font=F(s)); d.text(((W - tw) / 2, y), t, font=F(s), fill=c)
    return im
def base(img):
    if img == 'graph': return Image.open(S + '/mk8/live/test_graph.jpg').convert('RGB'), None
    if img == 'rank': return Image.open(S + '/mk8/live/test_rank.jpg').convert('RGB'), None
    if img == 'phone': return phone(), None
    if img == 'end': return endcard(), None
    if img == 'black': return Image.new('RGB', (W, W)), None
    if isinstance(img, str) and img.startswith('P1:'): return Image.open(D + img[3:] + '.jpg').convert('RGB'), None
    if isinstance(img, tuple): return Image.open(D + f'p2-{img[1]}.jpg').convert('RGB'), ui(img[2], img[3])
    return Image.open(D + f'p2-{img}.jpg').convert('RGB'), None
# --- timeline
segs = []; t = 0.0; mus = {}
LEAD, TAIL, GAP = 0.12, 0.38, 0.0
for bi, bt in enumerate(B):
    if bt.get('music') == 'start': mus['start'] = t
    if bt.get('music') == 'drop': mus['drop'] = t
    lines = bt['lines'] or [(None, None)]
    for li, (sp, tx) in enumerate(lines):
        if sp:
            v = idx[key(sp, tx)]; dur = LEAD + v['dur'] + TAIL; vo = (f'{H}/vo/{key(sp, tx)}.wav', t + LEAD)
        else:
            dur = bt['d'] or 1.5; vo = None
        segs.append(dict(bi=bi, li=li, nl=len(lines), img=bt['img'], sp=sp, tx=tx, note=bt.get('note', ''), t=t, dur=dur, vo=vo, shake=bt.get('shake', False)))
        t += dur
    if bt.get('music') == 'end': mus['end'] = t
TOTAL = t
print('total', round(TOTAL, 1), 'segments', len(segs))
# --- video segments
AUDIO_ONLY = os.environ.get('AUDIO_ONLY') == '1'
lst = open(T + '/list.txt', 'w')
for k, s in (enumerate([]) if AUDIO_ONLY else enumerate(segs)):
    im, u = base(s['img']); im = im.resize((1620, 1620), Image.LANCZOS); bp = f'{T}/b{k:03d}.jpg'; im.save(bp, quality=92)
    top = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    if u: top = Image.alpha_composite(top, u)
    top = Image.alpha_composite(top, subimg(s['sp'], s['tx'], s['note'] if s['li'] == 0 else ''))
    tp = f'{T}/t{k:03d}.png'; top.save(tp)
    n = max(1, round(s['dur'] * FPS))
    # one continuous zoom across all segments of the same beat
    beat = [x for x in segs if x['bi'] == s['bi']]; bt0 = beat[0]['t']; btd = sum(x['dur'] for x in beat)
    z0 = 1.0 + 0.07 * (s['t'] - bt0) / btd; z1 = 1.0 + 0.07 * (s['t'] + s['dur'] - bt0) / btd
    if s['img'] in ('graph', 'rank', 'end', 'black'): z0 = z1 = 1.0
    zp = f"zoompan=z='{z0}+({z1 - z0})*on/{n}':d={n}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={W}x{W}:fps={FPS}"
    vf = f"[0]{zp}"
    if s['shake']: vf += f",crop=1040:1040:'20+14*sin(n*2.3)':'20+14*cos(n*1.9)',scale={W}:{W}"
    vf += "[bg];[bg][1]overlay=0:0"
    if k == 0: vf += ",fade=t=in:st=0:d=0.6:color=white"
    if s['img'] == 'end': vf += f",fade=t=out:st={max(0, s['dur'] - 0.8)}:d=0.8"
    vf += ",format=yuv420p"
    out = f'{T}/s{k:03d}.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-i', bp, '-loop', '1', '-i', tp, '-filter_complex', vf, '-frames:v', str(n), '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', out], check=True)
    lst.write(f"file '{out}'\n")
lst.close()
if not AUDIO_ONLY: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', T + '/list.txt', '-c', 'copy', T + '/video.mp4'], check=True)
VD = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', T + '/video.mp4'], capture_output=True, text=True).stdout)
# --- audio
def load(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768
N = int(VD * SR) + SR; vox = np.zeros(N, np.float32)
for s in segs:
    if s['vo']:
        x = load(s['vo'][0]); i = int(s['vo'][1] * SR); vox[i:i + len(x)] += x[:N - i] * 0.95
DROP = 223.35
song = load(S + '/misako_track.mp3')
# extend: repeat 8 bars (10.0 s at 192 bpm) inside the loud section 280-290 s
Q, R, xf = int(290.0 * SR), int(280.0 * SR), int(0.05 * SR)
r = np.linspace(0, 1, xf)
song = np.concatenate([song[:Q - xf], song[Q - xf:Q] * (1 - r) + song[R - xf:R] * r, song[R:]])
ms, md, me = mus['start'], mus['drop'], mus['end']
p0 = DROP - (md - ms)
seg = song[int(p0 * SR): int(p0 * SR) + int((me - ms) * SR)]
g = np.ones(len(seg), np.float32) * 0.32
tt = np.arange(len(seg)) / SR + ms
g[tt < md] = 0.42
hot = (tt >= md) & (tt < md + 4.2); g[hot] = 1.0
fade_in = np.clip((tt - ms) / 1.0, 0, 1); fade_out = np.clip((me - tt) / 0.5, 0, 1)
# smooth gain changes
k = int(0.25 * SR); g = np.convolve(g, np.ones(k) / k, mode='same')
seg = seg * g * fade_in * fade_out
mix = vox.copy(); i0 = int(ms * SR); mix[i0:i0 + len(seg)] += seg[:N - i0]
mix = np.clip(mix * 0.98, -1, 1)
with wave.open(T + '/audio.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix[:int(VD * SR)] * 32767).astype(np.int16).tobytes())
out = S + '/MISAKO編_絵コンテ動画_v2.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', T + '/video.mp4', '-i', T + '/audio.wav', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', out], check=True)
print('done', out, round(VD, 1), 'music', round(ms, 1), round(md, 1), round(me, 1), 'track from', round(p0, 1))
