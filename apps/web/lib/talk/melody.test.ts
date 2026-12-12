import { describe, expect, it } from 'vitest';
import { melodyOf, rootOf, stepToSemi, timbreOf } from './melody';
import { poseLevel } from './poseLevel';

describe('chat melody', () => {
  it('is deterministic and pentatonic', () => {
    const a = melodyOf('ねえ、今日のお昼なに食べた？', 'p1');
    expect(a).toEqual(melodyOf('ねえ、今日のお昼なに食べた？', 'p1'));
    const pc = new Set([0, 2, 4, 7, 9]);
    for (const n of a) expect(pc.has((((n.midi - rootOf('p1')) % 12) + 12) % 12)).toBe(true);
  });
  it('rings about one note per two characters, ends with a cadence, rests on punctuation', () => {
    const n = melodyOf('コンビニのおにぎり。', 'p4');
    expect(n.length).toBeGreaterThanOrEqual(4);
    expect(n.length).toBeLessThanOrEqual(7);
    expect(n.at(-1)!.dur).toBeGreaterThan(0.3);
    expect(melodyOf('……！', 'p4')).toEqual([]);
  });
  it('maps persona types to instruments and steps across octaves', () => {
    expect(timbreOf('bard', 'x')).toBe('lute');
    expect(timbreOf('oracle', 'x')).toBe('bells');
    expect(timbreOf(null, 'abc')).toBeTruthy();
    expect(stepToSemi(5)).toBe(12);
    expect(stepToSemi(-1)).toBe(-3);
  });
});

describe('pose level', () => {
  const base = { cutIn: false, mood: 'calm' as const, textFx: null, gag: null };
  it('elegant for calm talk, dramatic for excitement, special move with a cut-in', () => {
    expect(poseLevel('コンビニのおにぎり。', base)).toBe(1);
    expect(poseLevel('シャケ！', base)).toBe(2);
    expect(poseLevel('渋い', { ...base, mood: 'laugh' })).toBe(2);
    expect(poseLevel('テスト忘れてた！！！', { ...base, cutIn: true })).toBe(3);
  });
});
