import { describe, expect, it } from 'vitest';
import { visitedPlanets } from './visited';

describe('the Moon home planet selector: the planets visited so far (M-R366)', () => {
  it('none before Saturn; only Saturn at the end of day 3; one more each day', () => {
    expect(visitedPlanets(2)).toEqual([]);
    expect(visitedPlanets(3)).toEqual(['saturn']);
    expect(visitedPlanets(4)).toEqual(['saturn', 'jupiter']);
    expect(visitedPlanets(7)).toEqual(['saturn', 'jupiter', 'mercury', 'mars', 'venus']);
    expect(visitedPlanets(10)).toHaveLength(8);
    expect(visitedPlanets(12)).toHaveLength(8);
  });
});
