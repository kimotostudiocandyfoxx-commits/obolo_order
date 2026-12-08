import sys, json, hashlib, subprocess, os, concurrent.futures as cf
sys.path.insert(0, '.'); from gtts import gtts
S = '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
VO = S + '/mk9/vo/'
def key(sp, tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
src = open(S + '/mk9/gen_p2_vo.py').read(); exec(src[src.index('def say'):src.index('def tts')])
GV = {'A': ('Algenib', '70代の厳格で威圧的な男性審査員。低く渋い声で。'),
      'B': ('Puck', '40代の気さくな男性プロデューサー。軽くて柔らかい口調で。'),
      'C': ('Charon', '番組の司会も兼ねる40代の男性審査員。はきはきと、少し緊張気味に。'),
      'R': ('Leda', '20歳の女性オーディション参加者。明るく必死で、まっすぐな声で。'),
      'M': ('Gacrux', '98歳の女性。落ち着き払って、静かに、余裕たっぷりに。')}
ANGRYS = '怒鳴るように、激しく怒って。'
FX = {'M': '[0]asplit=3[a][b][c];[a]rubberband=pitch=0.80[m];[b]rubberband=pitch=0.5,volume=0.7[o];[c]rubberband=pitch=0.667,volume=0.3[f];[m][o][f]amix=inputs=3:normalize=0,aecho=0.8:0.6:70|140:0.35|0.25,highpass=f=60,alimiter=limit=0.9'}
L = [('C', 'では、最後の方、どうぞ', ''), ('A', '君の努力は伝わった。期待してるよ', ''), ('A', 'ふざけるのもいい加減にしろ！　みんな、歌もダンスも、朝から晩まで頑張って、努力してきてるんだ！', ANGRYS),
     ('B', 'すごい上手だったよ', ''), ('R', 'ありがとうございます！　毎日朝から晩まで、頑張って頑張って、頑張り続けました！', ''),
     ('M', 'この曲に、歌詞はないわ', ''), ('M', '私は『この人生、楽しんだな』って、そう笑って死ぬの', '')]
def one(i, sp, tx, extra):
    v, st = GV[sp]; raw = f'g{i}.raw.wav'; gtts(say(tx), v, st + extra, raw)
    fc = FX.get(sp, '[0]anull') + ',silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-18'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-filter_complex', fc, '-ac', '1', '-ar', '44100', f'g{i}.wav'], check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', VO + key(sp, tx) + '.wav', '-af', 'loudnorm=I=-18', '-ac', '1', '-ar', '44100', f'f{i}.wav'], check=True)
with cf.ThreadPoolExecutor(4) as ex: list(ex.map(lambda a: one(a[0], *a[1]), enumerate(L)))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '0.7', 'sil.wav'], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=880:d=0.12:r=44100', '-af', 'volume=0.25', '-ac', '1', 'bip.wav'], check=True)
seq = []
for i in range(len(L)): seq += [f'f{i}.wav', 'sil.wav', 'bip.wav', 'sil.wav', f'g{i}.wav', 'sil.wav', 'sil.wav', 'sil.wav']
open('lst.txt', 'w').write(''.join(f"file '{os.path.abspath(p)}'\n" for p in seq))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'lst.txt', '-c:a', 'libmp3lame', '-b:a', '192k', S + '/音声比較_MISAKO編_Fish→Gemini.mp3'], check=True)
print('ok')
