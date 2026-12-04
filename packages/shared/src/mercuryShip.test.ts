import { describe, expect, it } from 'vitest';
import { MERCURY_SHIP_KEY, MERCURY_SHIP_TRIES, SHIP_CATALOG, SHIP_SAILS, mercuryShipRecordOf, mercuryShipToMake, mercuryShipViewOf, shipOfLook } from './mercuryShip';

describe('a member’s own Mercury ship (client 2026-12-04)', () => {
  it('every kept ship has its sail patch: four corners inside the picture, a square-ish patch in the upper part', () => {
    expect(SHIP_CATALOG.length).toBeGreaterThanOrEqual(10);
    for (const s of SHIP_CATALOG) {
      const q = SHIP_SAILS[s];
      expect(q, s).toHaveLength(4);
      for (const [x, y] of q) {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(1);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(0.7);
      }
      // the picture is 3:4: a square patch is about 4/3 as wide in fractions as it is tall
      const w = (q[1][0] - q[0][0] + (q[2][0] - q[3][0])) / 2;
      const h = (q[3][1] - q[0][1] + (q[2][1] - q[1][1])) / 2;
      expect((w * 3) / (h * 4), s).toBeGreaterThan(0.75);
      expect((w * 3) / (h * 4), s).toBeLessThan(1.35);
    }
  });

  it('the ship of a look: among the kept ships, the same every time, spread over them, regardless of the planet', () => {
    expect(SHIP_CATALOG).toContain(shipOfLook('u1', 'L1'));
    expect(shipOfLook('u1', 'L1')).toBe(shipOfLook('u1', 'L1'));
    const seen = new Set(Array.from({ length: 300 }, (_, i) => shipOfLook(`user-${i}`, 'look')));
    expect(seen.size).toBeGreaterThan(SHIP_CATALOG.length * 0.8);
  });

  it('the record: made once per look, given up after the tries, read safely', () => {
    expect(mercuryShipToMake(null, 'L')).toBe(true);
    expect(mercuryShipToMake({ of: 'L', ship: '01', url: 'u' }, 'L')).toBe(false);
    expect(mercuryShipToMake({ of: 'L', ship: '01', tries: MERCURY_SHIP_TRIES }, 'L')).toBe(false);
    expect(mercuryShipToMake({ of: 'L', ship: '01', failed: true }, 'L')).toBe(false);
    expect(mercuryShipToMake({ of: 'OLD', ship: '01', url: 'u' }, 'L')).toBe(true);
    expect(mercuryShipRecordOf({ [MERCURY_SHIP_KEY]: '{bad' })).toBeNull();
  });

  it('the view: the painted picture for the look worn now, else the assigned catalog ship empty', () => {
    const j = { [MERCURY_SHIP_KEY]: JSON.stringify({ of: 'L', ship: '03', url: 'https://m/ship.webp' }) };
    expect(mercuryShipViewOf('u', 'L', j)).toEqual({ ship: '03', url: 'https://m/ship.webp' });
    expect(mercuryShipViewOf('u', 'L2', j)).toEqual({ ship: shipOfLook('u', 'L2'), url: null });
    expect(mercuryShipViewOf('u', 'L', null)).toEqual({ ship: shipOfLook('u', 'L'), url: null });
  });
});
