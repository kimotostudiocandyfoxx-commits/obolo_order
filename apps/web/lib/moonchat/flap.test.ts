import { describe, expect, it } from 'vitest';
import { FLAP_DWELLS, flapAt, flapSchedule, parseDwell, parseFlap } from './flap';
import { lineTrack, speakSeconds } from './mouth';

const sched = (text: string, ms: number) => flapSchedule(lineTrack(text, 'f', speakSeconds(text)), ms);

describe('mouth flap schedule', () => {
  const T = 'ありがとう、うれしい！やったね、ほんとにうれしいなあ';
  it('opens while the words are said and ends closed', () => {
    const e = sched(T, 140);
    expect(e.length).toBeGreaterThan(2);
    expect(e[0].open).toBe(true);
    expect(e[e.length - 1].open).toBe(false);
    expect(flapAt(e, 0)).toBe(false);
    expect(flapAt(e, speakSeconds(T) + 1)).toBe(false);
  });
  it('alternates, and no picture is shown for less than the dwell (any of 100 / 140 / 200 / 260 ms)', () => {
    for (const ms of FLAP_DWELLS) {
      const e = sched(T, ms);
      for (let i = 1; i < e.length; i++) {
        expect(e[i].open).toBe(!e[i - 1].open);
        expect((e[i].t - e[i - 1].t) * 1000).toBeGreaterThanOrEqual(ms - 1);
      }
    }
  });
  it('a longer dwell means fewer swaps (no frantic flicker)', () => {
    expect(sched(T, 260).length).toBeLessThanOrEqual(sched(T, 100).length);
    const n260 = sched(T, 260).length;
    expect(n260 / speakSeconds(T)).toBeLessThan(2 * (1000 / 260));
  });
  it('empty or silent lines never open', () => {
    expect(sched('', 140)).toEqual([]);
  });
  it('options parse safely', () => {
    expect(parseFlap('raw')).toBe('raw');
    expect(parseFlap('head')).toBe('head');
    expect(parseFlap('zzz')).toBe('none');
    expect(parseFlap(null)).toBe('none');
    expect(parseDwell('200')).toBe(200);
    expect(parseDwell('5')).toBe(140);
    expect(parseDwell('abc')).toBe(140);
  });
});
