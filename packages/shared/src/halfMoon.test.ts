import { describe, expect, it } from 'vitest';
import { afterLearning, bati2Line, BATI2_VARIANTS, canLearnHalf, effectiveRank, HALF_MAGICS, HALF_WAIT_MS, halfSceneOfStep, halfState } from './halfMoon';

const t0 = new Date('2026-12-12T00:00:00Z');
const member = { orderedAt: t0, rank: null, halfStep: 0, halfNextAt: null, born: true };

describe('半月編: rank and the 88-minute clock (server time)', () => {
  it('a joined member is new moon; not joined: no rank; a kept rank wins', () => {
    expect(effectiveRank({ orderedAt: t0, rank: null })).toBe('new');
    expect(effectiveRank({ orderedAt: null, rank: null })).toBeNull();
    expect(effectiveRank({ orderedAt: t0, rank: 'half' })).toBe('half');
  });
  it('the first magic follows the birth at once; not before the birth', () => {
    expect(canLearnHalf(member, 1, t0)).toEqual({ ok: true });
    expect(canLearnHalf({ ...member, born: false }, 1, t0)).toEqual({ ok: false, why: 'not_born' });
    expect(canLearnHalf({ ...member, orderedAt: null }, 1, t0)).toEqual({ ok: false, why: 'not_member' });
  });
  it('in order only, and the next opens 88 minutes after', () => {
    const a = afterLearning(1, t0);
    const r = { ...member, halfStep: a.halfStep, halfNextAt: a.halfNextAt };
    expect(canLearnHalf(r, 3, t0)).toEqual({ ok: false, why: 'order' });
    expect(canLearnHalf(r, 2, new Date(t0.getTime() + HALF_WAIT_MS - 1000))).toEqual({ ok: false, why: 'wait' });
    expect(canLearnHalf(r, 2, new Date(t0.getTime() + HALF_WAIT_MS))).toEqual({ ok: true });
    const s = halfState(r, new Date(t0.getTime() + 60_000));
    expect(s.open).toBe(false);
    expect(s.nextAt).toBe(new Date(t0.getTime() + HALF_WAIT_MS).toISOString());
  });
  it('the eighth makes ハーフムーン and nothing waits after', () => {
    expect(afterLearning(8, t0)).toEqual({ halfStep: 8, halfNextAt: null, rank: 'half' });
    expect(canLearnHalf({ ...member, halfStep: 8 }, 9 as number, t0)).toEqual({ ok: false, why: 'done' });
    expect(HALF_MAGICS).toEqual(['voice', 'art', 'song', 'movie', 'radio', 'book', 'game', 'craft']);
    expect(halfSceneOfStep(1)).toBe('HALF-S002');
    expect(halfSceneOfStep(8)).toBe('HALF-S009');
  });
});

describe("{bati2}'s winter / summer tones", () => {
  it('a listed line has both tones, same sentence count', () => {
    for (const [k, v] of Object.entries(BATI2_VARIANTS)) {
      const n = (s: string) => (s.match(/[。！？]/g) ?? []).length;
      expect(n(v.winter)).toBe(n(k));
      expect(n(v.summer)).toBe(n(k));
    }
  });
  it('the rule fallback only changes the last mark', () => {
    expect(bati2Line('いいね。', 'summer')).toBe('いいね！');
    expect(bati2Line('いこう！', 'winter')).toBe('いこう。');
    expect(bati2Line('そのまま。', null)).toBe('そのまま。');
  });
});
