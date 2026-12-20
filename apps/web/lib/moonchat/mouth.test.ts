import { describe, expect, it } from 'vitest';
import { CLOSED, lineTrack, mouthAtTime, shapeOf, speakSeconds } from './mouth';

const sample = (text: string, dur = speakSeconds(text)) => {
  const tr = lineTrack(text, 'm1', dur);
  const xs: number[] = [];
  for (let t = 0; t <= dur + 0.5; t += 1 / 30) xs.push(mouthAtTime(tr, t).open);
  return { tr, xs, dur };
};

describe('mouth timing', () => {
  it('is closed before the line, opens while it is said, and is closed after', () => {
    const { xs, dur } = sample('おはようございます');
    expect(xs[0]).toBeLessThan(0.05);
    expect(Math.max(...xs.slice(0, Math.floor(dur * 30)))).toBeGreaterThan(0.5);
    expect(xs[xs.length - 1]).toBe(0);
  });
  it('an あ is wider open than an い', () => {
    const a = shapeOf({ a: 'a', b: 'a', k: 1, amp: 1 });
    const i = shapeOf({ a: 'i', b: 'i', k: 1, amp: 1 });
    expect(a.open).toBeGreaterThan(i.open);
    expect(shapeOf({ a: 'm', b: 'm', k: 1, amp: 1 }).open).toBe(0);
    expect(shapeOf({ a: 'o', b: 'o', k: 1, amp: 1 }).w).toBeLessThan(a.w + 0.01);
  });
  it('never flaps faster than speech: at most 9 open-close cycles a second', () => {
    const { xs } = sample('あいうえおあいうえおあいうえお', 2);
    let cycles = 0;
    for (let i = 1; i < xs.length; i++) if (xs[i - 1] > 0.3 && xs[i] <= 0.3) cycles++;
    expect(cycles / 2.5).toBeLessThan(9);
  });
  it('the same line and id give the same mouth', () => {
    expect(sample('やったー').xs).toEqual(sample('やったー').xs);
  });
  it('a hold keeps the shape a moment after the words, then closes', () => {
    const tr = lineTrack('えっ', 'h', 0.6);
    const hold = { v: 'o' as const, amp: 1, s: 0.8 };
    expect(mouthAtTime(tr, 0.6 + 0.12 + 0.4, hold).open).toBeGreaterThan(0.5);
    expect(mouthAtTime(tr, 0.6 + 0.12 + 1.2, hold)).toEqual(CLOSED);
  });
  it('reads longer lines for longer, at most 6 s', () => {
    expect(speakSeconds('あ')).toBeLessThan(speakSeconds('あいうえおかきくけこ'));
    expect(speakSeconds('あ'.repeat(200))).toBe(6);
  });
});
