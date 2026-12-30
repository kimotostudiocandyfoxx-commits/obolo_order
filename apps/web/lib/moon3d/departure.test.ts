import { describe, expect, it } from 'vitest';
import { DEPART_WALK, departSite, rocketDepartOn } from './departure';
import { doorDir, enterGeo } from './rocket';
const LIKE = { x: -6.5, z: 14, h: 7.2 }, YAW = Math.PI + 0.3;
describe('where the departing rocket appears', () => {
  it('the door stand spot is DEPART_WALK ahead of the hero, along the way the door faces', () => {
    const hero = { x: 3, z: 20 }, s = departSite(hero, LIKE, YAW), g = enterGeo({ ...LIKE, ...s }, YAW, 0.3, []), d = doorDir(YAW);
    expect(Math.hypot(g.stand.x - hero.x, g.stand.z - hero.z)).toBeCloseTo(DEPART_WALK, 5);
    expect((hero.x - g.stand.x) * d.x + (hero.z - g.stand.z) * d.z).toBeCloseTo(DEPART_WALK, 5); // the hero is on the door's side of the stand spot (the door faces the hero)
  });
  it('moves with the hero', () => { const a = departSite({ x: 0, z: 10 }, LIKE, YAW), b = departSite({ x: 5, z: 12 }, LIKE, YAW); expect(b.x - a.x).toBeCloseTo(5, 6); expect(b.z - a.z).toBeCloseTo(2, 6); });
});

describe('which skies open the rocket card', () => {
  it('Jupiter and Mercury yes (unless ?rocketdepart=0), the others keep the carousel for now', () => { expect(rocketDepartOn('jupiter', '')).toBe(true); expect(rocketDepartOn('jupiter', '?rocketdepart=0')).toBe(false); expect(rocketDepartOn('mercury', '')).toBe(true); expect(rocketDepartOn('mercury', '?rocketdepart=0')).toBe(false); expect(rocketDepartOn('saturn', '')).toBe(false); });
});
