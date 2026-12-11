# Retake specific lines with more seeds until speech-to-text matches the script.
import json, os, sys, subprocess, difflib, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import el
from audition import stt, norm
from direction import TAG, DEFAULT
from voices import role_voice, TRIM, FX, O
def key(sp, tx): return hashlib.md5(f'{sp}|{tx}'.encode()).hexdigest()[:10]
FIX = json.loads(sys.argv[1])  # [[sp, text, spoken, tag_or_null]]
idx = json.load(open(O + '/index.json'))
for sp, tx, say, tag in FIX:
    k = key(sp, tx); tag = tag or TAG.get(tx, DEFAULT[sp]); best = None
    for s in range(6):
        raw = f'{O}/{k}.f{s}.mp3'; el.tts(f'{tag} {say}', role_voice(sp), raw, seed=60 + s)
        t = stt(raw); sc = difflib.SequenceMatcher(None, norm(say), norm(t)).ratio()
        if best is None or sc > best[0]: best = (sc, raw, t)
        if sc >= 0.97: break
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', best[1], '-af', TRIM + (',' + FX[sp] if sp in FX else ''), '-ac', '1', '-ar', '44100', f'{O}/{k}.wav'], check=True)
    d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{O}/{k}.wav'], capture_output=True, text=True).stdout)
    idx.setdefault(k, dict(sp=sp, text=tx)); idx[k].update(dur=d, match=round(best[0], 2), heard=best[2]); print(sp, round(best[0], 2), tx, '|', best[2])
json.dump(idx, open(O + '/index.json', 'w'), ensure_ascii=False, indent=1)
