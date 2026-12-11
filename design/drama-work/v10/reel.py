# Audition reel: one title card per role, then each candidate's takes with a label card. Private output.
import json, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(__file__))
from direction import ROLES, CAND
W = '/tmp/claude-0/s/988217262007/scratchpad/drama'; A = W + '/aud'; T = W + '/reel'; os.makedirs(T, exist_ok=True)
F = lambda n: ImageFont.truetype(W + '/fonts/ZenKakuGothicNew-Bold.ttf', n)
JA = {'S': 'ソウタ（17・男子高校生）', 'Y': 'ユイ（17・女子高校生）', 'T': '先生（40代・男）', 'FA': '友だちA（17・女子）', 'FB': '友だちB（17・女子）',
      'AI': 'AIの音声（スマホ）', 'R': 'リナ（18・練習生）', 'A': '審査員A（70代・男・厳しい）', 'B': '審査員B（50代・プロデューサー）',
      'C': '司会C（70代後半・男・いちばん年上）', 'M': 'MISAKO（98歳・低く太い・迫力）', 'N5': 'エントリーNo.19（19・男）', 'K': '門番（深く・低く・謎）', 'Mi': 'ミキエ（Fish Audio・本人の声から）'}
res = json.load(open(A + '/audition.json'))
pick = json.load(open(A + '/pick.json'))
def card(lines, out):
    im = Image.new('RGB', (1280, 720), (16, 16, 22)); d = ImageDraw.Draw(im); y = 260
    for i, (t, n) in enumerate(lines):
        w = d.textlength(t, font=F(n)); d.text(((1280 - w) / 2, y), t, font=F(n), fill=(255, 255, 255) if i == 0 else (200, 210, 255)); y += n + 30
    im.save(out)
segs = []
def seg(img, audio, out, pad=0.5):
    args = ['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-i', img]
    if audio: args += ['-i', audio, '-filter_complex', f'[1:a]aresample=44100,apad=pad_dur={pad}[a]', '-map', '0:v', '-map', '[a]', '-shortest']
    else: args += ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', '1.6', '-map', '0:v', '-map', '1:a']
    args += ['-r', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-ar', '44100', out]
    subprocess.run(args, check=True); segs.append(out)
order = ['Mi', 'S', 'Y', 'T', 'FA', 'FB', 'AI', 'R', 'A', 'B', 'C', 'M', 'N5', 'K']
n = 0
for r in order:
    card([(JA[r], 54)], f'{T}/c{n}.png'); seg(f'{T}/c{n}.png', None, f'{T}/s{n}.mp4'); n += 1
    if r == 'Mi':
        groups = [('1', [W + '/mikie/t1.wav', W + '/mikie/t2.wav'])]
    else:
        g = {}
        for x in res:
            if x['role'] == r and x.get('file'): g.setdefault(str(x['ci']), []).append(x['file'])
        groups = sorted(g.items())
    for k, (ci, files) in enumerate(groups):
        label = f'候補 {k + 1}' + ('  ← いまの選択' if pick.get(r) == ci else '')
        card([(JA[r], 40), (label, 60)], f'{T}/c{n}.png')
        cat = f'{T}/a{n}.wav'
        subprocess.run(['ffmpeg', '-v', 'error', '-y'] + sum([['-i', f] for f in files], []) + ['-filter_complex',
                        ''.join(f'[{i}:a]aresample=44100,aformat=channel_layouts=mono,atrim=0:22,apad=pad_dur=0.6[x{i}];' for i in range(len(files))) + ''.join(f'[x{i}]' for i in range(len(files))) + f'concat=n={len(files)}:v=0:a=1[a]',
                        '-map', '[a]', cat], check=True)
        seg(f'{T}/c{n}.png', cat, f'{T}/s{n}.mp4'); n += 1
open(T + '/list.txt', 'w').write(''.join(f"file '{s}'\n" for s in segs))
out = W + '/ドラマ_声のオーディション_v1.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', T + '/list.txt', '-c', 'copy', out], check=True); print(out)
