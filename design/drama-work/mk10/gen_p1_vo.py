# Voices for part 1 (draft 10). Reuses ep1 clips when the text matches exactly; Fish key injected by the proxy.
import json, hashlib, os, re, subprocess, urllib.request, msgpack, concurrent.futures as cf, sys, shutil
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
from p1_board import B
S = '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
OLD = S + '/mk6/vo'; oldidx = json.load(open(OLD + '/index.json'))
SPK = {'Mi': 'ミキエ', 'S': 'ソウタ', 'SN': 'ソウタN', 'Y': 'ユイ', 'T': '先生', 'FA': '友だちA', 'FB': '友だちB'}
V = {'S': 'a14c7f4c886747f98e639e58fa4d6761', 'SN': 'a14c7f4c886747f98e639e58fa4d6761', 'Y': 'bf3da65f433a45759b4e07d56fee41fd',
     'T': 'd738c70d206149e69f8e3b6fc8af9d96', 'FA': 'ecb753827aed4baeb7fd6a788493f27e', 'FB': 'cc69299f0d7a4f9eb1374bb449e282db', 'MS': 'cfb617b9470a4eeb9243c1954aa171e6'}
TAG = {'Mi': '(calm)', 'SN': '(calm)', 'MS': '(calm)'}
REF = (open(S + '/mk6/vo/mikie_ref/ref_a.wav', 'rb').read(), 'ラーメン週八、IQ十八、所持金六円、レペゼン地球')
def key(sp, tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
def say(tx): return tx.replace('AI', 'エーアイ').replace('SNS', 'エスエヌエス').replace('obolo', 'オボロ').replace('65歳', '六十五歳').replace('K-POP', 'ケーポップ')
def tts1(sp, text, out):
    if sp == 'Mi':
        body = msgpack.packb({'text': text, 'references': [{'audio': REF[0], 'text': REF[1]}], 'format': 'wav', 'sample_rate': 44100, 'latency': 'normal'}); ct = 'application/msgpack'
    else:
        body = json.dumps({'text': text, 'reference_id': V[sp], 'format': 'wav', 'sample_rate': 44100, 'latency': 'normal'}).encode(); ct = 'application/json'
    rq = urllib.request.Request('https://api.fish.audio/v1/tts', body, {'Authorization': 'Bearer x', 'Content-Type': ct, 'model': 's1'})
    import time
    for a in range(6):
        try:
            with urllib.request.urlopen(rq, timeout=180) as r: open(out, 'wb').write(r.read()); return
        except Exception as e:
            if a == 5: raise
            time.sleep(5 * (a + 1))
TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
def gen(sp, tx, out):
    tg = TAG.get(sp, ''); body = say(tx)
    parts = [body.replace('……', '、').lstrip('、')]
    if len(parts) <= 1: parts = [body]
    pieces = []
    for j, p in enumerate(parts):
        raw = f'{out}.{j}.raw.wav'; tts1(sp, (tg + ' ' + p).strip(), raw)
        cl = f'{out}.{j}.wav'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', TRIM, '-ac', '1', '-ar', '44100', cl], check=True); os.remove(raw); pieces.append(cl)
    if len(pieces) > 1:
        sil = f'{out}.sil.wav'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '0.45', sil], check=True)
        lst = f'{out}.txt'; open(lst, 'w').write(''.join(f"file '{p}'\nfile '{sil}'\n" for p in pieces[:-1]) + f"file '{pieces[-1]}'\n")
        merged = f'{out}.m.wav'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', merged], check=True)
        for p in pieces + [sil, lst]: os.remove(p)
    else:
        merged = pieces[0]
    if sp == 'MS':
        fc = ('[0]asplit=3[a][b][c];[a]rubberband=pitch=0.80[m];[b]rubberband=pitch=0.5,volume=0.7[o];[c]rubberband=pitch=0.667,volume=0.3[f];'
              '[m][o][f]amix=inputs=3:normalize=0,aecho=0.8:0.6:70|140:0.35|0.25,highpass=f=60,alimiter=limit=0.9,highpass=f=300,lowpass=f=4500')  # earpiece
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', merged, '-filter_complex', fc, out], check=True); os.remove(merged)
    else:
        os.replace(merged, out)
oldby = {}
for k, v in oldidx.items():
    if os.path.exists(f'{OLD}/{k}.wav'): oldby[(v['speaker'], v['text'])] = f'{OLD}/{k}.wav'
jobs, idx, reused = [], {}, 0
for bt in B:
    for sp, tx in bt['lines']:
        k = key(sp, tx); out = f'{H}/vo/{k}.wav'; idx[k] = {'sp': sp, 'text': tx}
        if os.path.exists(out): continue
        o = oldby.get((SPK.get(sp), tx))
        if o: shutil.copy(o, out); reused += 1
        else: jobs.append((sp, tx, out))
with cf.ThreadPoolExecutor(3) as ex:
    for f in [ex.submit(gen, *j) for j in jobs]: f.result()
for k in idx: idx[k]['dur'] = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{H}/vo/{k}.wav'], capture_output=True, text=True).stdout)
_tl = json.load(open(H + '/vo/mi_tail.json')) if os.path.exists(H + '/vo/mi_tail.json') else {}
for k in idx: idx[k]['dur'] = round(idx[k]['dur'] - _tl.get(k, 0), 4)  # Mikie echo tails overlap the next shot
json.dump(idx, open(H + '/vo/index.json', 'w'), ensure_ascii=False, indent=1)
print('reused', reused, 'generated', len(jobs), 'lines', len(idx), 'sec', round(sum(v['dur'] for v in idx.values()), 1))
