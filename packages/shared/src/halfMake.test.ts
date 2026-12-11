import { describe, expect, it } from 'vitest';
import { DEFAULT_USD_JPY, quoteMana } from './manaPrice';
import { HALF_ANIMATE_USD, HALF_MANA, HALF_TRIAL_STEP, HalfAnimateBody, HalfArtBody, HalfCutsBody, halfAngleOf } from './halfMake';

describe('半月編 H2: the 中級 makings', () => {
  it('reads an angle from a card or a voice answer', () => {
    expect(halfAngleOf('ローアングル')).toBe('low');
    expect(halfAngleOf('空撮')).toBe('aerial');
    expect(halfAngleOf('引き')).toBe('wide');
    expect(halfAngleOf('アップ')).toBe('close');
    expect(halfAngleOf('なんでも')).toBeNull();
  });
  it('the art takes only the three angles; the cut is one (M-D001), with one angle', () => {
    expect(HalfArtBody.safeParse({ place: '夜の遊園地', angle: 'close' }).success).toBe(false);
    expect(HalfCutsBody.safeParse({ scenes: [3], angles: ['close'] }).success).toBe(true);
    expect(HalfCutsBody.safeParse({ scenes: [1, 3], angles: ['low', 'close'] }).success).toBe(false);
    expect(HalfCutsBody.safeParse({ scenes: [1], angles: ['low', 'close'] }).success).toBe(false);
    expect(HalfAnimateBody.safeParse({ scene: 2 }).success).toBe(true);
    expect(HalfAnimateBody.safeParse({ scene: -1 }).success).toBe(false);
  });
  it('each making belongs to its magic and is charged (no free tutorial: M-R502)', () => {
    expect(HALF_TRIAL_STEP).toEqual({ voice: 1, song: 3, art: 2, movie: 4, cuts: 4, animate: 4, book: 6, bookpage: 6 });
    for (const v of Object.values(HALF_MANA)) expect(v).toBeGreaterThan(0);
  });
  it('the 中級ムービー魔法 covers its measured clip (M-D001: Seedance 1.0 Pro Fast, 5 s)', () => {
    // the clip's ~6.5 MB kept 12 months is under ¥0.3
    expect(HALF_MANA.animate).toBeGreaterThanOrEqual(quoteMana(HALF_ANIMATE_USD * DEFAULT_USD_JPY + 0.3));
    expect(HALF_MANA.animate).toBeLessThan(quoteMana(HALF_ANIMATE_USD * DEFAULT_USD_JPY) + 2);
  });
});
