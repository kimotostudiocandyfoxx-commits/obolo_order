import { describe, expect, it } from 'vitest';
import { NEUTRAL_STAGE, myTreeStage, treeSizeMode } from './treeGrowth';

const at = (search: string, visiting = false, n = 72) => myTreeStage({ search, planet: 'jupiter', visiting, worksInside: () => n });
describe('My Tree growth stage (owner 2026-12-19)', () => {
  it('follows the works displayed inside the own tree', () => {
    expect([0, 1, 3, 6, 11, 20, 33, 55, 88].map((n) => at('', false, n))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('lab flags: ?mytreestage forces, ?works drives', () => {
    expect(at('?mytreestage=0')).toBe(0);
    expect(at('?mytreestage=8&works=1')).toBe(8);
    expect(at('?works=20')).toBe(5);
    expect(at('?works=0')).toBe(0);
    expect(at('?mytreestage=cycle', false, 6)).toBe(3);
  });
  it("hides a visited friend's size by default (neutral mid stage); ?treesize=visit shows it", () => {
    expect(treeSizeMode('')).toBe('own');
    expect(at('', true, 88)).toBe(NEUTRAL_STAGE);
    expect(at('?works=1', true)).toBe(NEUTRAL_STAGE);
    expect(at('?treesize=visit', true, 14)).toBe(4);
    expect(at('?treesize=visit', true, 88)).toBe(8);
    expect(at('?mytreestage=2', true)).toBe(2);
  });
});
