import { describe, expect, it } from 'vitest';
import { JUPITER_FIG_H, JUPITER_SITE, landingKey, rocketFrame, toLocal, toWorld } from './rocketSite';
import { LANDING_AT, LANDING_FIG_H } from '@/components/meadow/rocketLanding';
describe('the rocket on a planet of another size', () => {
  it('uses the spot and height of Jupiter\'s landing', () => { expect({ x: LANDING_AT.x, z: LANDING_AT.z }).toEqual(JUPITER_SITE); expect(LANDING_FIG_H).toBe(JUPITER_FIG_H); expect(rocketFrame(JUPITER_FIG_H, JUPITER_SITE)).toEqual({ k: 1, dx: 0, dz: 0 }); });
  it('lands on the planet\'s own spot and maps both ways', () => { const f = rocketFrame(2.2, { x: -9, z: 16 }); const w = toWorld(f, JUPITER_SITE.x, JUPITER_SITE.z); expect(w.x).toBeCloseTo(-9); expect(w.z).toBeCloseTo(16); const b = toLocal(f, 3, 21); const c = toWorld(f, b.x, b.z); expect(c.x).toBeCloseTo(3); expect(c.z).toBeCloseTo(21); });
  it('each planet has its own note; Jupiter keeps its old one', () => { expect(landingKey('jupiter')).toBe('jupiter.arrival'); expect(landingKey('uranus')).toBe('uranus.arrival'); });
});
import { landsByRocket } from './rocketSite';
import { landingPlanetIds } from '../registry';
describe('who gets the landing note', () => { it('follows the registry', () => { expect(landsByRocket('jupiter')).toBe(true); expect(landsByRocket('mercury')).toBe(false); expect(landsByRocket('earth')).toBe(false); expect(landingPlanetIds().every(landsByRocket)).toBe(true); }); });
