import { describe, expect, it } from 'vitest';
import { COTTAGE_OF_GENRE, COTTAGE_VARIANTS, cottageGroups } from './cottageSet';
import { SATURN_GENRES_LOCAL } from './config';
describe('the 8 favourite cottages (face-free candy set)', () => {
  it('every genre has its own distinct variant and all 8 variants are used', () => {
    const ids = SATURN_GENRES_LOCAL.map((g) => g.id); const vs = ids.map((g) => COTTAGE_OF_GENRE[g]);
    expect(new Set(vs).size).toBe(8); expect([...vs].sort()).toEqual([...COTTAGE_VARIANTS]);
  });
  it('with no GLB shipped every plate falls back; loaded variants take only their own plate', () => {
    const genres = SATURN_GENRES_LOCAL.map((g) => g.id);
    expect(cottageGroups(genres, []).get('fallback')).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const g = cottageGroups(genres, ['a', 'h']); expect(g.get('h')).toEqual([0]); expect(g.get('a')).toEqual([3]); expect(g.get('fallback')!.length).toBe(6);
  });
});
