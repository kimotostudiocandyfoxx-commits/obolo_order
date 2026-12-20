import { describe, expect, it } from 'vitest';
import { PLANETS } from '@/lib/planet/planets';
import { DOME_COLORS, DOME_RADIOS, DOME_WORDS, DOME_STAGE_SCALE, radioGeo } from './domeWorld';

/** Venus's Cloud Terrace Radio Town (design/spec/planet-venus.md): the cottages and the word list are data the plaza reads */
describe('dome world (Venus)', () => {
  it('has 8 different radio cottages, each its own colours, each within the triangle budget', () => {
    expect(DOME_RADIOS).toHaveLength(8);
    expect(new Set(DOME_RADIOS).size).toBe(8);
    expect(new Set(DOME_COLORS.map((c) => c[0])).size).toBe(8);
    for (const [i, k] of DOME_RADIOS.entries()) {
      const g = radioGeo(k, DOME_COLORS[i]);
      const tris = g.attributes.position.count / 3;
      expect(tris, k).toBeGreaterThan(300);
      // 8 cottages + their islets + My Dome stay inside the plaza's 65k (design/spec/planet-conformance.md)
      expect(tris, k).toBeLessThan(1100);
      expect(g.attributes.color.count).toBe(g.attributes.position.count);
    }
  });
  it("reads the planet's one word list (the pennants, rooms and seat Showtime)", () => {
    expect(DOME_WORDS).toEqual(PLANETS.venus.oshiWords);
    expect(DOME_WORDS).toHaveLength(8);
  });
  it('My Dome grows by stages 1..8 (scale rises, the last = full size)', () => {
    expect(DOME_STAGE_SCALE).toHaveLength(9);
    for (let s = 2; s <= 8; s++) expect(DOME_STAGE_SCALE[s]).toBeGreaterThan(DOME_STAGE_SCALE[s - 1]);
    expect(DOME_STAGE_SCALE[8]).toBe(1);
  });
});
