import { describe, expect, it } from 'vitest';
import { HALF_MANA, HALF_TRIAL_STEP, HalfArtBody, HalfCutsBody, halfAngleOf } from './halfMake';

describe('半月編 H2: the 中級 makings', () => {
  it('reads an angle from a card or a voice answer', () => {
    expect(halfAngleOf('ローアングル')).toBe('low');
    expect(halfAngleOf('空撮')).toBe('aerial');
    expect(halfAngleOf('引き')).toBe('wide');
    expect(halfAngleOf('アップ')).toBe('close');
    expect(halfAngleOf('なんでも')).toBeNull();
  });
  it('the art takes only the three angles; the cuts one angle each, at most two, no repeats', () => {
    expect(HalfArtBody.safeParse({ place: '夜の遊園地', angle: 'close' }).success).toBe(false);
    expect(HalfCutsBody.safeParse({ scenes: [1, 3], angles: ['low', 'close'] }).success).toBe(true);
    expect(HalfCutsBody.safeParse({ scenes: [1, 3, 4], angles: ['low', 'close', 'wide'] }).success).toBe(false);
    expect(HalfCutsBody.safeParse({ scenes: [1], angles: ['low', 'close'] }).success).toBe(false);
    expect(HalfCutsBody.safeParse({ scenes: [2, 2], angles: ['low', 'low'] }).success).toBe(false);
  });
  it('each making belongs to its magic and is charged (no free tutorial: M-R502)', () => {
    expect(HALF_TRIAL_STEP).toEqual({ voice: 1, song: 3, art: 2, movie: 4, cuts: 4, book: 6, bookpage: 6 });
    for (const v of Object.values(HALF_MANA)) expect(v).toBeGreaterThan(0);
  });
});
