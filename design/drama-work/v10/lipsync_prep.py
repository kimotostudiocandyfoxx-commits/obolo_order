# Lip sync inputs (M-R519): for each talking beat, write the exact piece of production video the build plays there and
# the beat's own spoken lines placed at their times, then queue a sync-3 lip-sync item (mouths only; camera and motion stay).
#   VIDPREFIX=v1 python3 lipsync_prep.py <img> [<img> ...]
# MIKIE never moves her mouth and narration (SN) is not spoken on screen, so neither is ever lip-synced.
import json, os, subprocess, sys
import numpy as np
os.environ.setdefault('VIDPREFIX', 'v1')
import build as B

REPO = '/home/user/obolo_order'; LS = f'{REPO}/design/mv-art/lipsync'; Q = f'{REPO}/design/mv-video-queue.json'
SILENT = ('SN', 'Mi', 'MN')
os.makedirs(LS, exist_ok=True)

def prep(part, want):
    segs, _ = B.timeline(part); q = json.load(open(Q)); items = {x['id']: x for x in q['items']}; man = {}
    mp = f'{LS}/manifest.json'; seen = set()
    if os.path.exists(mp): man = json.load(open(mp))
    for i, s in enumerate(segs):
        img = s['bt']['img']
        if img not in want or img in seen: continue
        seen.add(img)   # first use only (a still reused later keeps its plain clip)
        lines = [l for l in s['lines'] if l[0] not in SILENT]
        if not lines: print('skip (no on-screen speech)', img); continue
        f0, f1 = round(s['t'] * B.FPS), round((s['t'] + s['dur']) * B.FPS)
        clip = B.beat_clips(s, part, f0, f1, i == 0)
        if not B.vid_of(img): print('skip (no video)', img); continue
        v, a = f'{LS}/{part}-{img}.mp4', f'{LS}/{part}-{img}.mp3'
        B.ff(['-i', clip, '-an', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', v])
        n = int((f1 - f0) / B.FPS * B.SR); x = np.zeros(n, np.float32)
        for sp, tx, t0, du in lines:
            w = B.voice(sp, tx); o = int((t0 - s['t']) * B.SR); w = w[:max(0, n - o)]; x[o:o + len(w)] += w
        wav = v[:-4] + '.wav'
        import wave
        with wave.open(wav, 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(B.SR); f.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
        B.ff(['-i', wav, '-c:a', 'libmp3lame', '-b:a', '160k', a]); os.remove(wav)
        iid = f'ls-{part}-{img}'
        items[iid] = dict(id=iid, kind='lipsync', model='sync:3@0', video=v[len(REPO) + 1:], audio=a[len(REPO) + 1:],
                          settings=dict(mode='lips', syncMode='cut_off', occlusionDetection=True, activeSpeakerDetection=dict(autoDetect=True)))
        man[img] = dict(part=part, frames=f1 - f0, lines=[f'{sp}:{tx}' for sp, tx, *_ in lines])
        print('ok', img, f1 - f0, 'frames', [tx for _, tx, *_ in lines])
    q['items'] = list(items.values()); json.dump(q, open(Q, 'w'), ensure_ascii=False, indent=1)
    json.dump(man, open(mp, 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    prep('p1', set(sys.argv[1:]))
