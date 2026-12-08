# Fish Audio voices for the MISAKO part. Key is injected by the proxy. MISAKO gets the demon effect (#2).
import json, hashlib, os, subprocess, urllib.request, concurrent.futures as cf, sys
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
from p2_board import B
V = {'M': 'cfb617b9470a4eeb9243c1954aa171e6', 'R': '25fe3303d7ce4c90a2e2eedea8f48d9c', 'Rn': '25fe3303d7ce4c90a2e2eedea8f48d9c',
     'A': 'd2759c1fee0f4b5097b4f3b890887f72', 'B': 'dd25aabce1894d94b5c3d1230efaeb68', 'C': '86c3aeb251f4443fb4cf8c0ee7efa60b', 'N5': 'fa749d5fb620486ebe7d476aa66b7059'}
TAG = {'M': '(calm)', 'Rn': '(soft tone)'}
ANGRY = {'なにをしている', 'ふざけるのも', 'そんな屁理屈'}
def key(sp, tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
def say(tx):
    tx = tx.lstrip('…')
    if tx == 'え': tx = 'え……？'
    return tx.replace('MISAKO⭐︎FANFARE・HARD・TRANCE', 'ミサコ・ファンファーレ・ハード・トランス').replace('MISAKO⭐︎Fanfare・HEAD・TRANCE', 'ミサコ・ファンファーレ・ハード・トランス').replace('K-POP', 'ケーポップ').replace('92%', '92パーセント').replace('8%', '8パーセント').replace('obolo', 'オボロ').replace('19番', 'じゅうきゅう番').replace('5番', 'ご番').replace('最後の方', '最後のかた').replace('番の方', '番のかた')
def tts(sp, tx, out):
    tag = TAG.get(sp, '')
    if sp == 'A' and any(tx.startswith(a) for a in ANGRY): tag = '(angry)'
    body = json.dumps({'text': (tag + ' ' + say(tx)).strip(), 'reference_id': V[sp], 'format': 'wav', 'sample_rate': 44100, 'latency': 'normal'}).encode()
    rq = urllib.request.Request('https://api.fish.audio/v1/tts', body, {'Authorization': 'Bearer x', 'Content-Type': 'application/json', 'model': 's1'})
    raw = out + '.raw.wav'
    with urllib.request.urlopen(rq, timeout=180) as r: open(raw, 'wb').write(r.read())
    if sp == 'M':
        fc = ('[0]asplit=3[a][b][c];[a]rubberband=pitch=0.80[m];[b]rubberband=pitch=0.5,volume=0.7[o];[c]rubberband=pitch=0.667,volume=0.3[f];'
              '[m][o][f]amix=inputs=3:normalize=0,aecho=0.8:0.6:70|140:0.35|0.25,highpass=f=60,alimiter=limit=0.9')
    elif sp == 'Rn':
        fc = '[0]aecho=0.8:0.5:40:0.25,lowpass=f=6500,volume=0.95'
    else:
        fc = '[0]anull'
    fc += ',silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-filter_complex', fc, '-ac', '1', '-ar', '44100', out], check=True); os.remove(raw)
jobs, idx = [], {}
for bt in B:
    for sp, tx in bt['lines']:
        k = key(sp, tx); out = f'{H}/vo/{k}.wav'; idx[k] = {'sp': sp, 'text': tx}
        if not os.path.exists(out): jobs.append((sp, tx, out))
with cf.ThreadPoolExecutor(4) as ex:
    fs = [ex.submit(tts, *j) for j in jobs]
    for f in fs: f.result()
for k in idx:
    idx[k]['dur'] = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{H}/vo/{k}.wav'], capture_output=True, text=True).stdout)
json.dump(idx, open(H + '/vo/index.json', 'w'), ensure_ascii=False, indent=1)
print('generated', len(jobs), 'lines', len(idx), 'total sec', round(sum(v['dur'] for v in idx.values()), 1))
