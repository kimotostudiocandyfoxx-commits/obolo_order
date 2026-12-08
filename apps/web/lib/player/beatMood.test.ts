import { describe, expect, it } from 'vitest';
import { BEAT_MOOD, CHILL_BEATS, EMO_BEATS, NEPTUNE_AQUA_BEATS, URANUS_RUNWAY_BEATS, VENUS_BEATS } from './beatPool';
import { moodOfBeat, moodPool, pickBeat } from './beatMood';

describe('client 2026-12-08: the beats by mood (バティに「アゲて」「チルにして」)', () => {
  it('every placeholder track has a mood', () => {
    // 21 ACE placeholders + 8 trial ride BGMs (client 2026-12-08)
    expect(Object.keys(BEAT_MOOD)).toHaveLength(29);
    expect(CHILL_BEATS.every((b) => moodOfBeat(b) === 'chill')).toBe(true);
    expect(EMO_BEATS.every((b) => moodOfBeat(b) === 'chill')).toBe(true);
  });

  it("a show's own beats of that mood first", () => {
    expect(moodPool(VENUS_BEATS, 'chill').every((b) => moodOfBeat(b) === 'chill' && VENUS_BEATS.includes(b))).toBe(true);
    expect(moodPool(VENUS_BEATS, 'up').every((b) => moodOfBeat(b) === 'up' && VENUS_BEATS.includes(b))).toBe(true);
  });

  it('a show with none of that mood borrows them; no mood keeps its own pool', () => {
    const up = moodPool(NEPTUNE_AQUA_BEATS, 'up');
    expect(up.length).toBeGreaterThan(0);
    expect(up.every((b) => moodOfBeat(b) === 'up')).toBe(true);
    expect(moodPool(URANUS_RUNWAY_BEATS, 'chill').every((b) => moodOfBeat(b) === 'chill')).toBe(true);
    expect(moodPool(VENUS_BEATS, null)).toBe(VENUS_BEATS);
  });

  it('never the one playing now when there is another', () => {
    const last = moodPool(VENUS_BEATS, 'chill')[0].src!;
    for (let i = 0; i < 20; i++) expect(pickBeat(VENUS_BEATS, 'chill', last, () => i / 20).src).not.toBe(last);
  });
});
