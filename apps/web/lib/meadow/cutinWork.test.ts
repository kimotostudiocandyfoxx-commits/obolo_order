import { describe, expect, it } from 'vitest';
import { mockPriceOf } from '@/lib/work/sale';
import { friendIsSale, friendPriceOf, idleCellOf, workNo } from './cutinWork';

describe('one source of truth for the for-sale shape', () => {
  const sample: [number, number][] = [];
  for (let id = 0; id < 300; id++) for (let who = 0; who < 6; who++) sample.push([id, who]);
  it('the idle frame shape equals the card shape for every sampled friend work', () => {
    for (const [id, who] of sample) expect(idleCellOf(id, who) >= 12).toBe(friendIsSale(id, who));
  });
  it('Showtime reads the same rule (same work number, same state)', () => {
    for (const [id, who] of sample) expect(mockPriceOf(workNo(id, who)) === 8).toBe(friendIsSale(id, who));
  });
  it('only about 1 in 6 are for sale (not all), and a real work price overrides the mock rule', () => {
    const k = sample.filter(([id, who]) => friendPriceOf(id, who) === 8).length / sample.length;
    expect(k).toBeGreaterThan(0.12);
    expect(k).toBeLessThan(0.22);
    expect(friendIsSale(1, 1, 8)).toBe(true);
    expect(friendIsSale(1, 1, null)).toBe(false);
    for (const [id, who] of sample.slice(0, 80)) expect(friendIsSale(id, who, undefined)).toBe(friendIsSale(id, who));
  });
  it('the same id gives the same answer every time (no re-roll)', () => {
    for (const [id, who] of sample.slice(0, 50)) expect(idleCellOf(id, who)).toBe(idleCellOf(id, who));
  });
});

import { setCurrentPlanet } from '@/lib/planet/current';
import { friendFrameWork, idleCellOf as idleCell, workNo as wno, workSrcOf as srcOf } from './cutinWork';
describe('idle art === card art (single cover source, R131)', () => {
  for (const planet of ['jupiter', 'mercury']) {
    it(`${planet}: the atlas cell a friend's frame reads holds the picture its card opens`, () => {
      setCurrentPlanet(planet);
      for (let id = 0; id < 200; id++) for (let who = 0; who < 9; who++) {
        const cell = idleCell(id, who, 12) % 12; // the atlas picture (workSrcOf(cell)) is what the idle frame draws
        expect(srcOf(cell)).toBe(friendFrameWork(id, who).src);
        expect(srcOf(cell)).toBe(srcOf(wno(id, who)));
      }
      setCurrentPlanet('jupiter');
    });
  }
});
