# Generate every line: ElevenLabs for all roles except MIKIE (Fish Audio). Two takes each, keep the one whose
# speech-to-text matches the script best. Output: scratchpad/drama/vo/<key>.wav + index.json (same keys as the boards).
import json, os, sys, hashlib, subprocess, difflib, concurrent.futures as cf
H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, H + '/../mk10', H + '/../mk9']
import el, fish
from audition import stt, norm
from direction import SAY, TAG, DEFAULT, ROLES
from p1_board import B as B1
from p2_board import B as B2
W = '/tmp/claude-0/s/988217262007/scratchpad/drama'; O = W + '/vo'; os.makedirs(O, exist_ok=True)
CAST = json.load(open(W + '/cast.json'))  # role -> voice id ('fish' for Mi)
def key(sp, tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
def role_voice(sp): return CAST[ROLES[sp].get('same', sp)] if sp in ROLES else CAST[sp]
lines = {}
for B in (B1, B2):
    for bt in B:
        for sp, tx in bt['lines']: lines[key(sp, tx)] = (sp, tx)
    for bt in B:
        if bt.get('echo'): sp, tx = bt['echo']; lines[key(sp, tx)] = (sp, tx)
TRIM = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse'
FX = {  # post effects
 'Rn': 'aecho=0.8:0.7:40:0.25,lowpass=f=6000',
 'MS': 'highpass=f=300,lowpass=f=4000,acompressor=threshold=-18dB:ratio=4',
 'AI': 'highpass=f=250,lowpass=f=6500,acrusher=bits=12:mix=0.15',
 'K':  'aecho=0.8:0.6:90:0.2',
}
def one(k):
    sp, tx = lines[k]; out = f'{O}/{k}.wav'
    if os.path.exists(out): return k, None
    say = SAY.get(tx, tx).replace('ミキエドリル', 'ミキエ、ドリル'); best = None
    for s in range(int(os.environ.get('TAKES', 2))):
        raw = f'{O}/{k}.t{s}.raw'
        if sp == 'Mi':
            fish.tts('(calm) ' + say, W + '/mikie/ref_a.wav', raw + '.wav', temp=0.7 + 0.05 * s); src = raw + '.wav'
        else:
            tag = TAG.get(tx, DEFAULT.get(sp, ''))
            import re; txt = tag if re.search(r'\][^\[]*[ぁ-んァ-ン一-龥]', tag) else f'{tag} {say}'
            el.tts(txt, role_voice(sp), raw + '.mp3', seed=int(os.environ.get('SEED', 11)) + s); src = raw + '.mp3'
        t = stt(src); sc = difflib.SequenceMatcher(None, norm(say), norm(t)).ratio()
        if best is None or sc > best[0]: best = (sc, src, t)
        if sc >= 0.97: break
    af = TRIM + (',' + FX[sp] if sp in FX else '')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', best[1], '-af', af, '-ac', '1', '-ar', '44100', out], check=True)
    return k, best
if __name__ == '__main__':
    idx = json.load(open(O + '/index.json')) if os.path.exists(O + '/index.json') else {}
    with cf.ThreadPoolExecutor(3) as ex:
        for k, best in ex.map(one, list(lines)):
            sp, tx = lines[k]
            d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{O}/{k}.wav'], capture_output=True, text=True).stdout)
            e = idx.get(k, {}); e.update(sp=sp, text=tx, dur=d)
            if best: e.update(match=round(best[0], 2), heard=best[2])
            idx[k] = e; print(sp, e.get('match'), tx[:24], '|', (e.get('heard') or '')[:24], flush=True)
    json.dump(idx, open(O + '/index.json', 'w'), ensure_ascii=False, indent=1)
