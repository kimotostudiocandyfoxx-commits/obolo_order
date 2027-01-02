import { describe, expect, it } from 'vitest';
import { FEEL_SAME, PLANET_FEEL, accelOf, animalUnit, camDistOf, cruiseOf, dropPerCentreH, inBand, kOfRadius, radiusOfK, ringWrap, type FeelPlanet } from './feel';

/** the six planets with the one-thumb ride, with the proposed constants and what the running scene measured with them (scripts/planetfeel, dog, 390 x 844, 2027-01-02) */
const PROPOSED: Partial<Record<FeelPlanet, { animal: number; k: number; core?: number; ringR: number; centreH: number; turn: number; cruise: number; accel: number; ride: number; start: number; place?: number; next: number }>> = {
  saturn: { animal: 2.04, k: 0.0021, ringR: 38, centreH: 13, turn: 3, cruise: 13, accel: 15, ride: 11.1, start: 11.8, place: 11.8, next: 5.8 },
  venus: { animal: 2.09, k: 0.006, core: 22, ringR: 52, centreH: 18, turn: 1.6, cruise: 6, accel: 7, ride: 11.4, start: 10.9, /* no place: the visitor lies down and looks up */ next: 5 },
  mars: { animal: 2.43, k: 0.0045, ringR: 32, centreH: 9.1, turn: 1.6, cruise: 5.2, accel: 6, ride: 12.2, start: 11.6, place: 13, next: 4.6 },
  uranus: { animal: 2.09, k: 0.01028, ringR: 40, centreH: 14.4, turn: 1.6, cruise: 5.8, accel: 6.8, ride: 11.6, start: 12.1, place: 11.2, next: 4.5 },
  neptune: { animal: 2.09, k: 0.0032, ringR: 38, centreH: 12.8, turn: 1.6, cruise: 5.2, accel: 6, ride: 12, start: 11.5, place: 11.9, next: 4.7 },
  pluto: { animal: 2.09, k: 0.0095, ringR: 52, centreH: 18.3, turn: 1.6, cruise: 7.4, accel: 8.7, ride: 11.4, start: 11.6, place: 11, next: 5.4 },
};

describe('planet feel: the same body, another character', () => {
  it('ALWAYS THE SAME: the animal on the phone (riding, start, at a place), the ride to the next place, getting to speed', () => {
    for (const [p, m] of Object.entries(PROPOSED)) {
      for (const share of [m.ride, m.start, ...(m.place === undefined ? [] : [m.place])]) expect(inBand(share / 100, FEEL_SAME.animalBand), `${p} animal ${share}`).toBe(true);
      expect(inBand(m.next, FEEL_SAME.neighbourSec), `${p} ride ${m.next}`).toBe(true); expect(inBand(m.cruise / m.accel, FEEL_SAME.fullSpeedBand), `${p} to speed`).toBe(true);
      if (p !== 'saturn') expect(inBand(m.turn, FEEL_SAME.turnBand), `${p} turn`).toBe(true); // Saturn's trike turns at 3 rad/s (drive.ts) on its way points: left as it is
      expect(m.ringR / m.centreH).toBeGreaterThanOrEqual(FEEL_SAME.ringPerCentreH - 1e-3);
    }
  });
  it('DIFFERENT ON PURPOSE: the proposed bend is the planet radius of the table; Pluto is the roundest, then Uranus, Saturn the flattest', () => {
    const wrap: Record<string, number> = {};
    for (const [p, m] of Object.entries(PROPOSED)) { expect(Math.abs(radiusOfK(m.k, m.animal) / PLANET_FEEL[p as FeelPlanet].radiusAnimals - 1), p).toBeLessThan(0.06); wrap[p] = ringWrap(m.k, m.ringR, m.core); }
    expect(wrap.pluto).toBeGreaterThan(wrap.uranus); expect(Math.min(...Object.values(wrap))).toBe(wrap.saturn); for (const p of ['venus', 'mars', 'neptune']) { expect(wrap[p]).toBeGreaterThan(wrap.saturn); expect(wrap[p]).toBeLessThan(wrap.uranus); }
  });
  it('the helpers: k and radius are inverse; Jupiter as it really runs (bend 0.011, animal 2.2, ring 25, tree 9)', () => {
    expect(radiusOfK(kOfRadius(21, 2.2), 2.2)).toBeCloseTo(21, 9); expect(radiusOfK(0.011, 2.2)).toBeCloseTo(20.7, 1); expect(dropPerCentreH(0.011, 25, 9)).toBeCloseTo(0.76, 2); expect(ringWrap(0.011, 25)).toBeCloseTo(0.55, 9);
    expect(animalUnit(2.2)).toBeCloseTo(2.09, 9); expect(camDistOf(2.2, 38, 0.126)).toBeGreaterThan(22); expect(camDistOf(2.2, 38, 0.126)).toBeLessThan(28);
    expect(accelOf(6)).toBeCloseTo(7, 1); for (const [r, place] of [[32, 4.9], [40, 6.5]] as const) expect(inBand(cruiseOf(r, place), [3.5, 6])).toBe(true);
  });
});
