import { describe, expect, it } from 'vitest';
import { HALF_CLOCK_FIRST, HALF_S010 } from './halfEnd';
import { HALF_STORIES } from './half';
import { goldenAt, goldenHalfAt, moonGemAt, silverBookAt } from './storyLayers';

const at = (pred: (s: (typeof HALF_S010)[number]) => boolean) => HALF_S010.findIndex(pred);

describe('HALF-S010 ハーフムーンになった (H6)', () => {
  it('is built, with the clock’s first words', () => {
    expect(HALF_STORIES['HALF-S010']).toBe(HALF_S010);
    expect(HALF_STORIES['HALF-CLOCK']).toBe(HALF_CLOCK_FIRST);
  });
  it('opens the silver pages, then the gem fills to half, then the half-legible golden page', () => {
    const book = at((s) => s.t === 'silverbook' && s.open);
    expect(silverBookAt(HALF_S010, book)).toBe(true);
    const gem = at((s) => s.t === 'moongem');
    expect(silverBookAt(HALF_S010, gem)).toBe(false);
    expect(moonGemAt(HALF_S010, gem)).toEqual({ to: 'half', from: 'new' });
    const page = at((s) => s.t === 'golden' && s.open);
    expect(goldenAt(HALF_S010, page)).toBe(true);
    expect(goldenHalfAt(HALF_S010, page)).toBe(true);
    // the gem gives way to the golden page and does not come back
    expect(moonGemAt(HALF_S010, page)).toBeNull();
    expect(moonGemAt(HALF_S010, HALF_S010.length - 1)).toBeNull();
    const shut = at((s) => s.t === 'golden' && !s.open);
    expect(goldenAt(HALF_S010, shut)).toBe(false);
  });
  it('{bati2} speaks as バティ2, and the done flag is kept', () => {
    expect(HALF_S010.filter((s) => s.t === 'say' && s.who === 'バティ2').length).toBe(3);
    expect(HALF_S010.some((s) => s.t === 'set' && s.key === 'f_half_done')).toBe(true);
  });
  it('says nothing about mana being free (M-R502: the 中級 magics use mana)', () => {
    const words = JSON.stringify([...HALF_S010, ...HALF_CLOCK_FIRST]);
    expect(words).not.toMatch(/マナは使いません|お試し|無料/);
  });
});
