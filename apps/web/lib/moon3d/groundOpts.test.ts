import { describe, expect, it } from 'vitest';
import { FLOORS, craterFrom, floorFrom, polarRings } from './groundOpts';

describe('ground options', () => {
  it('floor 1..5, default 1', () => { expect(floorFrom(null)).toBe(1); expect(floorFrom('3')).toBe(3); expect(floorFrom('9')).toBe(1); expect(floorFrom('x')).toBe(1); expect(FLOORS.length).toBe(5); });
  it('crater a|b|c|none, default c', () => { expect(craterFrom(null)).toBe('c'); expect(craterFrom('a')).toBe('a'); expect(craterFrom('none')).toBe('none'); expect(craterFrom('z')).toBe('c'); });
  it('the polar mesh is dense near the middle and cheap', () => {
    for (const light of [true, false]) { const g = polarRings(light); expect(g.radii[0]).toBe(0); expect(g.radii[g.rings]).toBeCloseTo(g.radius, 6); expect(g.radii[2] - g.radii[1]).toBeLessThan(g.radii[g.rings] - g.radii[g.rings - 1]); expect(g.rings * g.sectors * 2).toBeLessThan(3500); }
  });
});
