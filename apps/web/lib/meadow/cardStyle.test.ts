import { describe, expect, it } from 'vitest';
import { CARD_BEATS, CARD_STYLES, cardMixOf, pickCardStyle } from './cardStyle';

describe('card styles', () => {
  it('?card parsing', () => {
    expect(cardMixOf('')).toBe(1);
    expect(cardMixOf('?card=4')).toBe(4);
    expect(cardMixOf('?card=9')).toBe(1);
    expect(cardMixOf('?card=random')).toBe('random');
  });
  it('a fixed style stays', () => expect(pickCardStyle(3, 3)).toBe(3));
  it('random never repeats the last and uses every style over time', () => {
    const seen = new Set<number>();
    let last: 1 | 2 | 3 | 4 | 5 | 6 | null = null;
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) {
      const s = pickCardStyle('random', last, rand);
      expect(s).not.toBe(last);
      seen.add(s);
      last = s;
    }
    expect(seen.size).toBe(CARD_STYLES.length);
  });
  it('every style has its sound beats in order', () => {
    for (const s of CARD_STYLES) {
      const b = CARD_BEATS[s];
      expect(b.length).toBeGreaterThanOrEqual(2);
      expect(b.map((x) => x[0])).toEqual([...b.map((x) => x[0])].sort((a, c) => a - c));
    }
  });
});
