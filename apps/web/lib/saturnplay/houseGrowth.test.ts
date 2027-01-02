import { describe, expect, it } from 'vitest';
import { GARDEN_R, gardenAt, houseStage } from './houseGrowth';
import { MY_PLATE } from './config';
describe('My Record garden growth', () => {
  it('stages follow the 1-3-6-11-20-33-55-88 thresholds and are clamped', () => { expect([0, 1, 2, 3, 6, 11, 20, 33, 55, 88, 5000].map(houseStage)).toEqual([0, 1, 1, 2, 3, 4, 5, 6, 7, 8, 8]); expect(houseStage(NaN)).toBe(0); expect(houseStage(-4)).toBe(0); });
  it('each stage adds exactly one piece; the first pieces stand well to the sides of the bridge; the ring is inside the plinth', () => { for (let s = 0; s <= 8; s++) expect(gardenAt(s).length).toBe(s); expect(gardenAt(8).every((a) => Math.abs(a) > 0.7)).toBe(true); expect(GARDEN_R).toBeLessThan(MY_PLATE.rLabel); });
});
