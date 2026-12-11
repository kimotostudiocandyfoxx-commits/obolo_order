# Render audition takes for every role and candidate; check readings with ElevenLabs speech-to-text.
import json, os, sys, subprocess, difflib, re, concurrent.futures as cf, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
import el
from direction import ROLES, CAND, DESIGN, AUD, SAY, TAG, DEFAULT
W = '/tmp/claude-0/s/988217262007/scratchpad/drama/aud'; os.makedirs(W, exist_ok=True)
def stt(p):
    out = subprocess.run(['curl', '-s', '-m', '120', 'https://api.elevenlabs.io/v1/speech-to-text', '-H', 'xi-api-key: x', '-F', 'model_id=scribe_v1',
                          '-F', 'language_code=jpn', '-F', f'file=@{p}'], capture_output=True, text=True).stdout
    try: return json.loads(out).get('text', '')
    except Exception: return ''
def norm(s): return re.sub(r'[\s、。！？…「」『』"\'・,.!?〜ー―⭐︎]', '', s)
def f0(p):
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.int16).astype(float) / 32768; fr = 640; vals = []
    for i in range(0, len(x) - fr, 320):
        s = x[i:i + fr]
        if np.sqrt((s ** 2).mean()) < 0.02: continue
        s = s - s.mean(); c = np.correlate(s, s, 'full')[fr - 1:]; lo, hi = 16000 // 400, 16000 // 60
        k = lo + int(np.argmax(c[lo:hi]))
        if c[k] > 0.3 * c[0]: vals.append(16000 / k)
    return round(float(np.median(vals)), 1) if vals else 0
if __name__ == '__main__':
    designed = json.load(open(W + '/designed.json')) if os.path.exists(W + '/designed.json') else {}
    # 1) designed voices: 3 previews each, keep all as candidates
    for r, desc in DESIGN.items():
        if r in designed: continue
        sys.path.insert(0, os.path.dirname(__file__) + '/../mk9'); from p2_board import B as B2
        txt = '。'.join(SAY.get(t, t) for bt in B2 for sp, t in bt['lines'] if sp == r)
        while len(txt) < 110: txt += '。' + txt
        prev = el.design(desc, txt[:400], W, f'design-{r}')
        designed[r] = [dict(gid=g, preview=p) for g, p in prev]
        json.dump(designed, open(W + '/designed.json', 'w'), ensure_ascii=False, indent=1)
    jobs = []
    for r, cands in CAND.items():
        for ci, v in enumerate(cands):
            if v.startswith('design:'): continue
            for li, line in enumerate(AUD[r]):
                jobs.append((r, ci, v, li, line))
    def one(j):
        r, ci, v, li, line = j; o = f'{W}/{r}-c{ci}-l{li}.mp3'
        tag = TAG.get(line, DEFAULT[r])
        if not os.path.exists(o):
            try: el.tts(f'{tag} {SAY.get(line, line)}', v, o, seed=7)
            except Exception as e: return dict(role=r, ci=ci, voice=v, li=li, err=str(e)[:200])
        t = stt(o); sc = difflib.SequenceMatcher(None, norm(SAY.get(line, line)), norm(t)).ratio()
        return dict(role=r, ci=ci, voice=v, li=li, file=o, stt=t, match=round(sc, 2), f0=f0(o))
    with cf.ThreadPoolExecutor(4) as ex: res = list(ex.map(one, jobs))
    for r, lst in designed.items():
        for pi, d in enumerate(lst): res.append(dict(role=r, ci=f'd{pi}', voice='design', gid=d['gid'], file=d['preview'], stt=stt(d['preview']), f0=f0(d['preview'])))
    json.dump(res, open(W + '/audition.json', 'w'), ensure_ascii=False, indent=1)
    for x in res: print(x['role'], x['ci'], x.get('li', ''), x.get('match', ''), x.get('f0', ''), (x.get('stt') or x.get('err', ''))[:40])
