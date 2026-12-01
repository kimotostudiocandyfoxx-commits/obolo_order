import { describe, expect, it } from 'vitest';
import { LIVE, LiveWords, liveLoad, partialDue, readResults, shouldCut, speechPulse, yenPerMinute } from './live';

describe('the near-live recorder: when a segment is cut', () => {
  it('never before a voice, nor while speaking', () => {
    expect(shouldCut({ segMs: 20000, voicedInSeg: false, quietMs: 5000 })).toBe(false);
    expect(shouldCut({ segMs: 5000, voicedInSeg: true, quietMs: 100 })).toBe(false);
  });
  it('at a pause once the segment is long enough', () => {
    expect(shouldCut({ segMs: 2000, voicedInSeg: true, quietMs: 900 })).toBe(false);
    expect(shouldCut({ segMs: LIVE.minSegMs, voicedInSeg: true, quietMs: LIVE.cutQuietMs })).toBe(true);
  });
  it('a long one at the next small dip, a very long one whatever is said', () => {
    expect(shouldCut({ segMs: 9500, voicedInSeg: true, quietMs: 200 })).toBe(true);
    expect(shouldCut({ segMs: 8000, voicedInSeg: true, quietMs: 200 })).toBe(false);
    expect(shouldCut({ segMs: LIVE.hardMaxSegMs, voicedInSeg: true, quietMs: 0 })).toBe(true);
  });
});

describe('the near-live recorder: when a partial goes out', () => {
  const base = { segMs: 2100, sentAtSegMs: 0, voicedSinceMs: 800, inFlight: false, sent: 0, off: false };
  it('every ~2 s of new audio with a voice in it', () => {
    expect(partialDue(base)).toBe(true);
    expect(partialDue({ ...base, segMs: 1500 })).toBe(false);
    expect(partialDue({ ...base, segMs: 3900, sentAtSegMs: 2100 })).toBe(false);
    expect(partialDue({ ...base, segMs: 4200, sentAtSegMs: 2100 })).toBe(true);
  });
  it('not for silence, not while one is on its way, not past the cap, not once switched off (429)', () => {
    expect(partialDue({ ...base, voicedSinceMs: 100 })).toBe(false);
    expect(partialDue({ ...base, inFlight: true })).toBe(false);
    expect(partialDue({ ...base, sent: LIVE.maxPartials })).toBe(false);
    expect(partialDue({ ...base, off: true })).toBe(false);
  });
});

describe('LiveWords: the segments’ words in order', () => {
  it('shows partials lighter, writes finals in order, never twice', () => {
    const out: string[] = [];
    const w = new LiveWords((t) => out.push(t));
    const a = w.open();
    w.partial(a, 'きょうは', 1);
    expect(w.interim()).toBe('きょうは');
    const b = w.open();
    w.partial(b, 'うみに', 1);
    expect(w.interim()).toBe('きょうはうみに');
    // the second segment's final comes first: it waits for the first
    w.final(b, 'うみに行きたい。');
    expect(out).toEqual([]);
    expect(w.interim()).toBe('きょうはうみに行きたい。');
    w.final(a, '今日は、');
    expect(out).toEqual(['今日は、', 'うみに行きたい。']);
    expect(w.interim()).toBe('');
    expect(w.pending).toBe(0);
    w.final(a, 'again');
    expect(out).toHaveLength(2);
  });
  it('an older partial never replaces a newer one, and none after the final', () => {
    const w = new LiveWords(() => undefined);
    const a = w.open();
    w.partial(a, 'ながい ことば', 2);
    w.partial(a, 'なが', 1);
    expect(w.interim()).toBe('ながい ことば');
    w.open();
    w.final(a, '長い言葉');
    w.partial(a, 'x', 9);
    expect(w.interim()).toBe('');
  });
  it('an empty final (nothing heard / failed) adds nothing', () => {
    const out: string[] = [];
    const w = new LiveWords((t) => out.push(t));
    const a = w.open();
    w.final(a, '');
    expect(out).toEqual([]);
  });
});

describe('what the near-live recorder costs', () => {
  it('a segment of 6 s: partials at 2 s and 4 s, then the final', () => {
    expect(liveLoad(6, 6)).toEqual({ audioSec: 12, requests: 3, partials: 2 });
  });
  it('stays linear: a minute is under 3× the audio of one take, a few tenths of a yen', () => {
    const l = liveLoad(60, 6);
    expect(l.audioSec / 60).toBeLessThan(3);
    const y = yenPerMinute(6);
    expect(y.live).toBeLessThan(0.6);
    expect(y.live).toBeGreaterThan(y.before);
    // worst case: no pauses at all (cut at 14 s)
    expect(yenPerMinute(14).live).toBeLessThan(1);
  });
});

describe('the recogniser’s results (iOS sends the whole list again)', () => {
  const ev = (resultIndex: number, rs: [string, boolean][]) => ({ resultIndex, results: rs.map(([t, f]) => ({ isFinal: f, 0: { transcript: t } })) });
  it('Chrome: from resultIndex', () => {
    let r = readResults(ev(0, [['こん', false]]), 0);
    expect(r).toEqual({ fin: '', mid: 'こん', committed: 0 });
    r = readResults(ev(0, [['こんにちは', true]]), 0);
    expect(r).toEqual({ fin: 'こんにちは', mid: '', committed: 1 });
    r = readResults(ev(1, [['こんにちは', true], ['げんき', false]]), 1);
    expect(r).toEqual({ fin: '', mid: 'げんき', committed: 1 });
  });
  it('iOS: resultIndex 0 again with a final already handed on: not twice', () => {
    const r = readResults(ev(0, [['こんにちは', true], ['げんき', false]]), 1);
    expect(r).toEqual({ fin: '', mid: 'げんき', committed: 1 });
  });
});

describe('the recogniser’s level', () => {
  it('rises with words, holds a soft floor during a voice, settles in quiet', () => {
    const p = speechPulse();
    expect(p.level(0)).toBe(0);
    p.voice(true, 0);
    p.words(4, 100);
    expect(p.level(100)).toBeGreaterThan(0.7);
    expect(p.level(3000)).toBeCloseTo(0.22, 2);
    p.voice(false, 3000);
    expect(p.level(6000)).toBeLessThan(0.01);
  });
});
