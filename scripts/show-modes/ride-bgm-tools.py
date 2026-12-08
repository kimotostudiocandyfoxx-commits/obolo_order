#!/usr/bin/env python3
"""Trial ride BGMs (client 2026-12-08): measure and master the ACE-Step / MiniMax takes made by ride-bgm.mjs.
  python3 scripts/show-modes/ride-bgm-tools.py <rawDir> <outDir> [bitrate]
Uses beat-ace-tools.py's measuring and mastering. ACE-Step takes the BPM as a parameter, so its grid is fitted near the
asked tempo; MiniMax picks its own tempo, so a MiniMax take is first fitted over 100–160 BPM (and its double/half),
then refined. Writes <outDir>/<ride>-<engine>.mp3 and <outDir>/tracks.json ({ ride: [track, …] }, mood 'up')."""
import importlib.util, json, os, sys
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('acetools', os.path.join(here, 'beat-ace-tools.py'))
T = importlib.util.module_from_spec(spec)
spec.loader.exec_module(T)


def wide_tempo(env, asked):
    """coarse search 100–160 BPM, then prefer the octave (×2, ×½) nearest the asked tempo"""
    best = (-1e9, asked)
    for bpm in np.arange(100, 160.01, 0.5):
        s, b, _ = T.fit_grid(env, bpm)
        if s > best[0]:
            best = (s, b)
    bpm = best[1]
    cands = [bpm, bpm * 2, bpm / 2]
    return min(cands, key=lambda c: abs(c - asked))


def main(raw, out, bitrate='160k'):
    ledger = json.load(open(os.path.join(raw, 'ledger.json')))
    rows = [r for r in ledger if r.get('file') and os.path.exists(os.path.join(raw, r['id'], 'track.mp3'))]
    for r in rows:
        if r.get('engine') == 'minimax':
            x = T.decode(os.path.join(raw, r['id'], 'track.mp3'))
            env = T.onset_env(T.stft(x), 0, T.SR / 2)
            r['bpmAsked'] = round(float(wide_tempo(env, r['bpmAsked'])), 2)
            print('minimax tempo', r['id'], r['bpmAsked'])
    # measure() reads ledger.json from the raw dir: hand it the rows with the MiniMax tempi folded in
    json.dump(rows, open(os.path.join(raw, 'ledger.json'), 'w'), ensure_ascii=False, indent=1)
    T.measure(raw)
    meas = {m['id']: m for m in json.load(open(os.path.join(raw, 'measure.json')))}
    # one group per take, so each master is named <ride>-<engine>-1.mp3 by T.master; renamed below
    pick = {r['id']: [r['id']] for r in rows if r['id'] in meas}
    os.makedirs(out, exist_ok=True)
    tmp_pick = os.path.join(raw, 'pick.json')
    json.dump(pick, open(tmp_pick, 'w'))
    os.environ['ACE_BITRATE'] = bitrate
    T.master(raw, tmp_pick, out)
    flat = json.load(open(os.path.join(out, 'tracks.json')))
    tracks = {}
    for tid, ts in flat.items():
        t = ts[0]
        src = os.path.join(out, t['file'])
        name = f'{tid}.mp3'
        os.replace(src, os.path.join(out, name))
        t['file'] = name
        t['mood'] = 'up'
        row = next(r for r in rows if r['id'] == tid)
        t['engine'] = row.get('engine')
        t['bpmAsked'] = next((q for q in [row.get('bpmAsked')]), None)
        tracks.setdefault(row['ride'], []).append(t)
    json.dump(tracks, open(os.path.join(out, 'tracks.json'), 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(tracks, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main(*sys.argv[1:4])
