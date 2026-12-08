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
SEGS = [(0.0, A1), (B1, A2), (B2, END)]
def to_edit(t):
    off = 0.0
    for a, b in SEGS:
        if a <= t < b: return t - a + off
        off += b - a
    return None
LEN = sum(b - a for a, b in SEGS)
# --- shot list in EDIT time: (start, kind, src, extra)
E1 = A1; E2 = E1 + (A2 - B1)
def v(t_orig): return ('v24', t_orig)
def im(n, shake=False): return ('img', n, shake)
SHOTS = [
    (0.0, im('p1-00-river')), (2.4, im('p1-04-class-fog')), (4.6, im('p1-00-train')), (6.2, v(5.0)), (8.3, im('s1-d19-drill', True)),
    (9.8, v(9.0)),                                   # title card
    (12.0, im('p1-01-door')), (14.0, im('s1-d25-glasses')), (16.0, im('s1-d20-faces')),
    (17.6, v(17.6)),                                 # v24 from "hook hook hook" to "PartyへGO"
    (E1, v(B1)),                                     # chorus starts (v24 timeline)
    (to_edit(72.9), im('p1-05-07-souta-dream')), (to_edit(74.3), v(74.3)),
    (to_edit(77.9), im('p1-06-yui-laugh')), (to_edit(79.0), v(79.0)),
    (to_edit(81.8), v(81.8)),
    (to_edit(83.6), im('p2-12-01-walk-pk')),
    (to_edit(85.0) + 0.1, im('p1-05-13b-eyes-k')),
    (E2, v(B2)),                                     # ending: rooftop at night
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
        if k[1] != edit_to_orig(st):  # explicit source differs (title card etc.)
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
# --- audio
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', SONG, '-ac', '2', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True).stdout
x = np.frombuffer(raw, np.int16).astype(np.float32).reshape(-1, 2) / 32768
xf = int(0.025 * SR); out = None
for a, b in SEGS:
    seg = x[int(a * SR):int(b * SR)].copy()
    if out is None: out = seg; continue
    r = np.linspace(0, 1, xf)[:, None]
    out = np.concatenate([out[:-xf], out[-xf:] * (1 - r) + seg[:xf] * r, seg[xf:]])
with wave.open(T + '/audio.wav', 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(out, -1, 1) * 32767).astype(np.int16).tobytes())
# --- lyric telops (edit time)
FB = S + '/fonts/ZenKakuGothicNew-Bold.ttf'
LYR = json.load(open(S + '/mk3/lyrics_timed.json'))
L = []
for a, b, tx in LYR:
    ea, eb = to_edit(a), to_edit(min(b, END - .01) - .01)
    if ea is None or eb is None or eb <= ea: continue
    L.append((ea, eb, tx))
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
fin = S + '/MIKIE_DRILL_アニメOP_short_v1.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', T + '/video.mp4', '-i', T + '/audio.wav'] + ins + ['-filter_complex', chain, '-map', '[o]', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-c:a', 'aac', '-b:a', '192k', '-shortest', fin], check=True)
print('done', fin, round(LEN, 2), 'cuts', round(A1, 3), round(B1, 3), round(A2, 3), round(B2, 3))
for s, k in SHOTS: print(round(s, 2), k)
