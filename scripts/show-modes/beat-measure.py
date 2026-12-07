#!/usr/bin/env python3
"""Measure the pilot beats (client 2026-12-07): tempo and downbeat, loudness, true peak, bandwidth, vocal presence,
loopability; and render a ~20 s-per-clip listening reel with a beep between.
  python3 scripts/show-modes/beat-measure.py <beatsDir> <reel.mp3> <list.txt>
Needs ffmpeg and numpy (librosa if present for tempo; a spectral-flux tempo otherwise)."""
import json, os, subprocess, sys
import numpy as np

SR = 22050


def decode(path, sr=SR):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def loudness(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
    tail = r[r.rfind('Summary:'):]
    def grab(key):
        for line in tail.splitlines():
            if line.strip().startswith(key):
                try:
                    return float(line.split(':')[1].split()[0])
                except Exception:
                    return None
        return None
    return grab('I:'), grab('Peak:')


def stft_mag(x, n=2048, hop=512):
    w = np.hanning(n).astype(np.float32)
    frames = 1 + max(0, (len(x) - n) // hop)
    idx = np.arange(n)[None, :] + hop * np.arange(frames)[:, None]
    return np.abs(np.fft.rfft(x[idx] * w, axis=1)), hop


def tempo(x):
    try:
        import librosa  # type: ignore
        t, beats = librosa.beat.beat_track(y=x, sr=SR)
        return float(np.atleast_1d(t)[0]), librosa.frames_to_time(beats, sr=SR)[:1].tolist()
    except Exception:
        mag, hop = stft_mag(x)
        flux = np.maximum(0, np.diff(np.log1p(mag), axis=0)).sum(axis=1)
        flux = (flux - flux.mean()) / (flux.std() + 1e-9)
        fps = SR / hop
        ac = np.correlate(flux, flux, 'full')[len(flux) - 1:]
        lo, hi = int(fps * 60 / 200), int(fps * 60 / 70)
        lag = lo + int(np.argmax(ac[lo:hi]))
        bpm = 60 * fps / lag
        while bpm < 100:
            bpm *= 2
        onset = float(np.argmax(flux[: int(fps * 4)]) / fps)
        return bpm, [onset]


def bandwidth(path):
    """the frequency under which 99% of the energy sits, at 44.1 kHz (a 22 kHz decode caps it at 11 kHz)"""
    x = decode(path, 44100)
    mag, _ = stft_mag(x)
    spec = mag.mean(axis=0)
    freqs = np.linspace(0, 44100 / 2, len(spec))
    cum = np.cumsum(spec) / spec.sum()
    return float(freqs[np.searchsorted(cum, 0.99)])


def vocal_share(x):
    """share of energy in 300–3400 Hz that is harmonic and sustained like a voice — a rough flag, not a detector"""
    mag, _ = stft_mag(x)
    freqs = np.linspace(0, SR / 2, mag.shape[1])
    band = (freqs > 300) & (freqs < 3400)
    vb = mag[:, band]
    # spectral flatness inside the band: voices are peaky (low flatness) and steady over ~0.3 s
    flat = np.exp(np.log(vb + 1e-9).mean(axis=1)) / (vb.mean(axis=1) + 1e-9)
    return float(np.mean(flat < 0.08))


def loop_seam(x, bpm):
    """correlation between the bar after the intro and the last whole bar — near 1 loops cleanly"""
    bar = int(SR * 60 / bpm * 4)
    if len(x) < bar * 6:
        return None
    a = x[bar * 2: bar * 3]
    n_bars = len(x) // bar
    b = x[bar * (n_bars - 2): bar * (n_bars - 1)]
    a = (a - a.mean()) / (a.std() + 1e-9)
    b = (b - b.mean()) / (b.std() + 1e-9)
    return float(np.dot(a, b) / len(a))


def main():
    root, reel, listing = sys.argv[1:4]
    ledger = json.load(open(os.path.join(root, 'ledger.json')))
    # one row per track: the latest entry that has a file (a failed try leaves an entry without one)
    latest = {}
    for r in ledger:
        if r.get('file') or r['name'] not in latest:
            latest[r['name']] = r
    ledger = [r for r in latest.values() if r.get('file')]
    rows = []
    for r in ledger:
        f = os.path.join(root, r['name'], 'track.mp3')
        if not os.path.exists(f):
            continue
        x = decode(f)
        bpm, first = tempo(x)
        lufs, peak = loudness(f)
        rows.append({**{k: r.get(k) for k in ('name', 'model', 'mode', 'bpmAsked', 'yen', 'ms')},
                     'file': f, 'secs': round(len(x) / SR, 1), 'bpm': round(bpm, 1), 'firstBeat': round(first[0], 2) if first else None,
                     'lufs': lufs, 'truePeak': peak, 'bw99': round(bandwidth(f)), 'voiceLike': round(vocal_share(x), 3),
                     'loopSeam': None if loop_seam(x, bpm) is None else round(loop_seam(x, bpm), 2)})
    json.dump(rows, open(os.path.join(root, 'measure.json'), 'w'), ensure_ascii=False, indent=1)
    # the reel: beep, then ~20 s from bar 2 of each, loudness-matched
    tmp = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(reel)), '_beat_reel'))
    os.makedirs(tmp, exist_ok=True)
    parts = []
    beep = os.path.join(tmp, 'beep.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=1000:d=0.25', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo:d=0.5',
                    '-filter_complex', '[0]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.3[a];[a][1]concat=n=2:v=0:a=1', beep], check=True)
    lines = []
    for i, r in enumerate(rows, 1):
        start = max(0.0, (r['firstBeat'] or 0) + 60 / r['bpm'] * 8)
        clip = os.path.join(tmp, f'{i:02d}.wav')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.2f}', '-t', '20', '-i', r['file'],
                        '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=in:d=0.3,afade=t=out:st=19.2:d=0.8',
                        '-ar', '44100', '-ac', '2', clip], check=True)
        parts += [beep, clip]
        lines.append(f"{i}. {r['model']}／{r['mode']}／テンポ 約{r['bpm']} BPM（指定 {r['bpmAsked']}）／{r['yen']}円／長さ {r['secs']}秒")
    lst = os.path.join(tmp, 'list.txt')
    open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c:a', 'libmp3lame', '-b:a', '320k', reel], check=True)
    open(listing, 'w').write('ビートの聞き比べ（ピッのあとに1曲約20秒ずつ）\n\n' + '\n'.join(lines) + '\n')
    for r in rows:
        print(json.dumps(r, ensure_ascii=False))


if __name__ == '__main__':
    main()
