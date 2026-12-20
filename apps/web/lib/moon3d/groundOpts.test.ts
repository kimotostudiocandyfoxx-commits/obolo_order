import { describe, expect, it } from 'vitest';
import { FLOORS, QUILTS, craterFrom, floorFrom, polarRings } from './groundOpts';

describe('ground options', () => {
  it('floors 1..5 and the quilt family 4, 4a..4g; default 4g', () => { expect(floorFrom(null)).toBe('4g'); expect(floorFrom('quilt')).toBe('4g'); expect(floorFrom('4d')).toBe('4d'); expect(floorFrom('3')).toBe('3'); expect(floorFrom('4c')).toBe('4c'); expect(floorFrom('4z')).toBe('4g'); expect(floorFrom('9')).toBe('4g'); expect(FLOORS.length).toBe(12); expect(QUILTS.length).toBe(8); });
  it('crater a|b|c|none, default none (off)', () => { expect(craterFrom(null)).toBe('none'); expect(craterFrom('a')).toBe('a'); expect(craterFrom('c')).toBe('c'); expect(craterFrom('z')).toBe('none'); });
  it('the polar mesh is dense near the middle and cheap', () => {
    for (const light of [true, false]) { const g = polarRings(light); expect(g.radii[0]).toBe(0); expect(g.radii[g.rings]).toBeCloseTo(g.radius, 6); expect(g.radii[2] - g.radii[1]).toBeLessThan(g.radii[g.rings] - g.radii[g.rings - 1]); expect(g.rings * g.sectors * 2).toBeLessThan(3500); }
  });
});
