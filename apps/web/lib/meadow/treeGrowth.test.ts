import { describe, expect, it } from 'vitest';
import { NEUTRAL_STAGE, myTreeStage, stageOf, treeSizeMode } from './treeGrowth';

const at = (search: string, visiting = false, n = 72) => myTreeStage({ search, planet: 'jupiter', visiting, worksInside: () => n });
describe('My Tree growth stage (owner 2026-12-19)', () => {
  it('one source of truth: the thresholds over the works inside, capped at 88', () => {
    expect([0, 1, 3, 6, 11, 20, 33, 55, 88].map((n) => stageOf(n))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(stageOf(500)).toBe(8);
    expect(stageOf(-3)).toBe(0);
    for (let n = 0; n <= 100; n++) expect(at('', false, n)).toBe(stageOf(n));
  });
  it('lab flags: ?mytreestage forces, ?works drives', () => {
    expect(at('?mytreestage=0')).toBe(0);
    expect(at('?mytreestage=8&works=1')).toBe(8);
    expect(at('?works=20')).toBe(5);
    expect(at('?works=0')).toBe(0);
    expect(at('?mytreestage=cycle', false, 6)).toBe(3);
  });
  it("a visited tree shows the host's real stage (owner 12/19); ?treesize=neutral keeps the old neutral stage", () => {
    expect(treeSizeMode('')).toBe('real');
    for (let n = 0; n <= 100; n++) expect(at('', true, n)).toBe(stageOf(n));
    expect(at('?treesize=neutral', true, 88)).toBe(NEUTRAL_STAGE);
    expect(at('?mytreestage=2', true)).toBe(2);
  });
});
