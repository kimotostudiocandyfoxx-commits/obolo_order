#!/usr/bin/env python3
"""ACE-Step placeholder beats (client 2026-12-07): measure, pick, master, and render a listening reel.
  python3 scripts/show-modes/beat-ace-tools.py measure <aceDir>             → <aceDir>/measure.json
  python3 scripts/show-modes/beat-ace-tools.py master  <aceDir> <ids.json> <outDir>  → mastered mp3s + tracks.json
  python3 scripts/show-modes/beat-ace-tools.py reel    <tracks.json> <publicRoot> <reel.mp3> <list.txt>
Needs ffmpeg and numpy. Tempo is fitted near the asked BPM (ACE-Step takes the BPM as a parameter), the downbeat is the
phase of the kick-band onsets on that grid, and the score favours a strong steady beat, no voice-like sound, full
bandwidth and a short intro."""
import json, os, subprocess, sys
import numpy as np

SR = 22050
HOP = 256


def decode(path, sr=SR, ch=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', str(ch), '-ar', str(sr), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    return x if ch == 1 else x.reshape(-1, ch)


def ebur(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
    tail = r[r.rfind('Summary:'):]
    out = {}
    for key, name in (('I:', 'lufs'), ('LRA:', 'lra'), ('Peak:', 'tp')):
        for line in tail.splitlines():
            if line.strip().startswith(key):
                try:
                    out[name] = float(line.split(':')[1].split()[0])
                except Exception:
                    pass
                break
    return out


def stft(x, n=2048, hop=HOP):
    w = np.hanning(n).astype(np.float32)
    frames = 1 + max(0, (len(x) - n) // hop)
    idx = np.arange(n)[None, :] + hop * np.arange(frames)[:, None]
    return np.abs(np.fft.rfft(x[idx] * w, axis=1))


def onset_env(mag, lo_hz, hi_hz):
    freqs = np.linspace(0, SR / 2, mag.shape[1])
    band = (freqs >= lo_hz) & (freqs < hi_hz)
    f = np.maximum(0, np.diff(np.log1p(mag[:, band] * 50), axis=0)).sum(axis=1)
    return (f - f.mean()) / (f.std() + 1e-9)


def fit_grid(env, bpm_asked):
    """best BPM within ±5% of the asked one (0.05 steps) and the beat phase; strength = mean onset on the grid"""
    fps = SR / HOP
    n = len(env)
    best = (-1e9, bpm_asked, 0.0)
    for bpm in np.arange(bpm_asked * 0.95, bpm_asked * 1.05, 0.05):
        period = fps * 60 / bpm
        beats = np.arange(0, n - 1, period)
        for ph in np.linspace(0, period, 48, endpoint=False):
            idx = np.clip(np.round(beats + ph).astype(int), 0, n - 1)
            s = env[idx].mean()
            if s > best[0]:
                best = (s, bpm, ph / fps)
    return best  # strength, bpm, first beat (s)


def bandwidth(x44):
    mag = stft(x44)
    spec = mag.mean(axis=0)
    freqs = np.linspace(0, 44100 / 2, len(spec))
    cum = np.cumsum(spec) / spec.sum()
    return float(freqs[np.searchsorted(cum, 0.99)])


def voice_like(mag):
    freqs = np.linspace(0, SR / 2, mag.shape[1])
    band = (freqs > 300) & (freqs < 3400)
    vb = mag[:, band]
    flat = np.exp(np.log(vb + 1e-9).mean(axis=1)) / (vb.mean(axis=1) + 1e-9)
    return float(np.mean(flat < 0.08))


def lead_in(x):
    """seconds until the signal first reaches −30 dB of its peak RMS (a long quiet intro is bad for a loop)"""
    w = int(SR * 0.05)
    rms = np.sqrt(np.convolve(x * x, np.ones(w) / w, 'same'))
    thr = rms.max() * 10 ** (-30 / 20)
    return float(np.argmax(rms > thr) / SR)


def downbeat(env_kick, bpm, first):
    """which of the 4 beats starts the bar: the one whose beats carry the most kick-band energy over the track"""
    fps = SR / HOP
    period = fps * 60 / bpm
    sums = []
    for k in range(4):
        idx = np.arange(first * fps + k * period, len(env_kick) - 1, period * 4).round().astype(int)
        sums.append(env_kick[idx].mean() if len(idx) else -1e9)
    k = int(np.argmax(sums))
    return first + k * 60 / bpm


def measure(root):
    ledger = json.load(open(os.path.join(root, 'ledger.json')))
    rows = []
    for r in ledger:
        if not r.get('file'):
            continue
        f = os.path.join(root, r['id'], 'track.mp3')
        if not os.path.exists(f):
            continue
        x = decode(f)
        mag = stft(x)
        env = onset_env(mag, 0, SR / 2)
        kick = onset_env(mag, 30, 150)
        strength, bpm, first = fit_grid(env, r['bpmAsked'])
        db = downbeat(kick, bpm, first)
        st = decode(f, 44100, 2)
        mid, side = (st[:, 0] + st[:, 1]) / 2, (st[:, 0] - st[:, 1]) / 2
        width = float(np.sqrt((side ** 2).mean()) / (np.sqrt((mid ** 2).mean()) + 1e-9))
        e = ebur(f)
        row = {'id': r['id'], 'mode': r['mode'], 'round': r.get('round'), 'bpmAsked': r['bpmAsked'], 'key': r.get('key'),
               'secs': round(len(x) / SR, 2), 'bpm': round(float(bpm), 2), 'downbeat': round(float(db), 3),
               'beatStrength': round(float(strength), 3), 'leadIn': round(lead_in(x), 2), 'bw99': round(bandwidth(st.mean(axis=1))),
               'voiceLike': round(voice_like(mag), 3), 'width': round(width, 3), **e}
        # score: steady strong beat, near the asked tempo, no voice, full bandwidth, short lead-in, some stereo width
        row['score'] = round(row['beatStrength'] * 2 - abs(row['bpm'] - row['bpmAsked']) * 0.3 - row['voiceLike'] * 5
                             + min(row['bw99'], 17000) / 8000 - row['leadIn'] * 0.3 + min(width, 0.5), 3)
        rows.append(row)
        print(json.dumps(row, ensure_ascii=False))
    json.dump(rows, open(os.path.join(root, 'measure.json'), 'w'), ensure_ascii=False, indent=1)


def master(root, ids_path, out):
    meas = {m['id']: m for m in json.load(open(os.path.join(root, 'measure.json')))}
    pick = json.load(open(ids_path))  # {"mode-key": ["id", ...]}
    os.makedirs(out, exist_ok=True)
    tracks = {}
    for mode_key, ids in pick.items():
        tracks[mode_key] = []
        for i, tid in enumerate(ids, 1):
            m = meas[tid]
            bar = 60 / m['bpm'] * 4
            # start on the bar line just before the downbeat (keep any pickup), never before 0
            start = max(0.0, m['downbeat'] - bar) if m['downbeat'] >= bar else 0.0
            total = m['secs'] - start
            bars = int((total - 0.25) // bar)
            length = bars * bar
            src = os.path.join(root, tid, 'track.mp3')
            dst = os.path.join(out, f'{mode_key}-{i}.mp3')
            # gentle master: rumble cut, a touch less mud and harsh top, two-pass loudnorm to about −15 LUFS, −1 dBTP
            chain = ('highpass=f=28,equalizer=f=280:t=q:w=1.0:g=-1.5,equalizer=f=6500:t=q:w=1.2:g=-1.0,'
                     'highshelf=f=12000:g=0.8')
            r1 = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-ss', f'{start:.4f}', '-t', f'{length:.4f}', '-i', src,
                                 '-af', chain + ',loudnorm=I=-15:TP=-1.2:LRA=9:print_format=json', '-f', 'null', '-'],
                                capture_output=True, text=True).stderr
            j = json.loads(r1[r1.rfind('{'):r1.rfind('}') + 1])
            ln = (f"loudnorm=I=-15:TP=-1.2:LRA=9:measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
                  f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.4f}', '-t', f'{length:.4f}', '-i', src,
                            '-af', chain + ',' + ln + ',alimiter=limit=0.89:level=false',
                            '-ar', '44100', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', os.environ.get('ACE_BITRATE', '320k'), dst], check=True)
            dbs = round(m['downbeat'] - start, 3)
            loop_from = round(dbs + bar * 4, 3)  # loop from bar 5 (after the opening), to the last whole bar
            loop_to = round(dbs + int((length - dbs) // bar) * bar, 3)
            e = ebur(dst)
            tracks[mode_key].append({'file': os.path.basename(dst), 'from': tid, 'bpm': m['bpm'], 'key': m['key'],
                                     'downbeat': dbs, 'loop': [loop_from, loop_to], 'secs': round(length, 2), **e})
            print(mode_key, i, tid, json.dumps(tracks[mode_key][-1], ensure_ascii=False))
    json.dump(tracks, open(os.path.join(out, 'tracks.json'), 'w'), ensure_ascii=False, indent=1)


def reel(tracks_path, out_dir, reel_path, listing):
    tracks = json.load(open(tracks_path))
    tmp = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(reel_path)), '_ace_reel'))
    os.makedirs(tmp, exist_ok=True)
    beep = os.path.join(tmp, 'beep.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=1000:d=0.25', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo:d=0.5',
                    '-filter_complex', '[0]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.3[a];[a][1]concat=n=2:v=0:a=1', beep], check=True)
    names = {'ageage': 'アゲアゲ', 'hiphop': 'ラッパー', 'emo': 'エモ', 'chill': 'チル', 'race': 'レース', 'jfly': '木星・森の旅', 'jparty': '木星・パーティー'}
    parts, lines, i = [], [], 0
    for mode_key, ts in tracks.items():
        for t in ts:
            i += 1
            src = os.path.join(out_dir, t['file'])
            start = t['downbeat'] + 60 / t['bpm'] * 16  # from bar 5
            clip = os.path.join(tmp, f'{i:02d}.wav')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.2f}', '-t', '15', '-i', src,
                            '-af', 'afade=t=in:d=0.2,afade=t=out:st=14.2:d=0.8', '-ar', '44100', '-ac', '2', clip], check=True)
            parts += [beep, clip]
            lines.append(f"{i}. {names.get(mode_key, mode_key)}／{t['file']}／テンポ {t['bpm']} BPM／キー {t['key']}／長さ {t['secs']}秒")
    lst = os.path.join(tmp, 'list.txt')
    open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c:a', 'libmp3lame', '-b:a', '320k', reel_path], check=True)
    open(listing, 'w').write('ACE-Step の仮ビート（ピッのあとに1曲15秒ずつ、5小節目から）\n\n' + '\n'.join(lines) + '\n')


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'measure':
        measure(sys.argv[2])
    elif cmd == 'master':
        master(sys.argv[2], sys.argv[3], sys.argv[4])
    elif cmd == 'reel':
        reel(*sys.argv[2:6])
