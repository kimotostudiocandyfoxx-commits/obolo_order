import { describe, expect, it } from 'vitest';
import { CARD_BEATS, CARD_STYLES, TITLE_DELAY, cardMixOf, pickCardStyle } from './cardStyle';

describe('card styles', () => {
  it('?card parsing', () => {
    expect(cardMixOf('')).toBe('frame');
    expect(cardMixOf('?card=frame')).toBe('frame');
    expect(cardMixOf('?card=4')).toBe(4);
    expect(cardMixOf('?card=9')).toBe('frame');
    expect(cardMixOf('?card=random')).toBe('random');
    expect(cardMixOf('?card=old3')).toBe('old3');
    expect(cardMixOf('?card=old9')).toBe('frame');
  });
  it('a fixed style stays', () => expect(pickCardStyle(3, 3)).toBe(3));
  it('the default is the winged frame', () => expect(pickCardStyle('frame', null)).toBe('frame'));
  it('random never repeats the last and uses the polished three over time', () => {
    const seen = new Set<number>();
    let last: ReturnType<typeof pickCardStyle> | null = null;
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) {
      const s = pickCardStyle('random', last, rand);
      expect(s).not.toBe(last);
      expect(typeof s).toBe('number');
      seen.add(s as number);
      last = s;
    }
    expect([...seen].sort()).toEqual([1, 3, 6]);
  });
  it('every style (new and old) has its sound beats in order and a title delay', () => {
    for (const s of Object.keys(CARD_BEATS) as (keyof typeof CARD_BEATS)[]) {
      expect(TITLE_DELAY[s]).toBeGreaterThan(0);
      const b = CARD_BEATS[s];
      expect(b.length).toBeGreaterThanOrEqual(2);
      expect(b.map((x) => x[0])).toEqual([...b.map((x) => x[0])].sort((a, c) => a - c));
    }
  });
});
