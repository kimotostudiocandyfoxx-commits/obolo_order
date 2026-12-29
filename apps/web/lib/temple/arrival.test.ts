import { describe, expect, it } from 'vitest';
import { LAND_H, LAND_S, SETTLE_S, landFlame, landHeight, newArrival, stepArrival } from './arrival';
import { rocketEnterGeo } from './boarding';

describe('the arrival (a traveller reaches the Earth Temple)', () => {
  const g = rocketEnterGeo(0.32);
  it('the landing drops from high to the dais with the flame lit, easing out, never below the dais', () => {
    expect(landHeight(0)).toBeCloseTo(LAND_H); expect(landHeight(LAND_S)).toBe(0); expect(landHeight(LAND_S + 1)).toBe(0);
    let prev = 1e9; for (let t = 0; t <= LAND_S; t += 0.05) { const h = landHeight(t); expect(h).toBeLessThanOrEqual(prev + 1e-9); expect(h).toBeGreaterThanOrEqual(0); prev = h; }
    expect(landFlame(0.1)).toBeGreaterThan(0.5); expect(landFlame(LAND_S)).toBe(0);
  });
  it('land -> settle (one puff) -> out (door opens, the hero walks out, the door shuts) -> done', () => {
    let s = newArrival(true), hero = { ...g.inside }, door = 0; const stages: string[] = [s.stage]; let puffs = 0, rise = 99, guard = 0;
    while (s.stage !== 'done' && guard++ < 30 * 40) {
      const o = stepArrival(s, 1 / 30, hero, g, door); s = o.s; if (o.puff) puffs++; if (stages[stages.length - 1] !== s.stage) stages.push(s.stage);
      if (s.stage === 'land') expect(o.rise).toBeGreaterThan(0); else rise = o.rise;
      if (o.out) { if (o.out.door === 'open') door = 1; else if (o.out.door === 'close') door = 0; if (o.out.hold) hero = { ...g.inside }; else if (o.out.steer) { const dx = o.out.steer.x - hero.x, dz = o.out.steer.z - hero.z, l = Math.hypot(dx, dz) || 1; hero = { x: hero.x + (dx / l) * Math.min(l, 0.1), z: hero.z + (dz / l) * Math.min(l, 0.1) }; } }
    }
    expect(stages).toEqual(['land', 'settle', 'out', 'done']); expect(puffs).toBe(1); expect(rise).toBe(0);
    expect(Math.hypot(hero.x - g.stand.x, hero.z - g.stand.z)).toBeLessThan(0.3);
  });
  it('without the landing (the rocket is already there) it starts at the door', () => {
    expect(newArrival(false).stage).toBe('out'); expect(newArrival(true).stage).toBe('land');
    expect(LAND_S + SETTLE_S).toBeLessThan(3);
  });
});
