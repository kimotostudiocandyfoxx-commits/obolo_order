import { describe, expect, it } from 'vitest';
import { HOME_SHIPS, HOME_SHIP_SAILS, MERCURY_SHIP_KEY, MERCURY_SHIP_TRIES, SHIP_CATALOG, SHIP_SCENES, mercuryShipRecordOf, mercuryShipToMake, mercuryShipViewOf, shipOfLook, shipSceneOf } from './mercuryShip';

describe('a member’s own Mercury ship scene (client 2026-12-05)', () => {
  it('every kept scene has its record in the open sky (inside the picture, above the ship) and a glow colour', () => {
    expect(SHIP_CATALOG.length).toBeGreaterThanOrEqual(10);
    for (const s of SHIP_CATALOG) {
      const { disc, glow } = SHIP_SCENES[s];
      const [cx, cy, d] = disc;
      expect(d, s).toBeGreaterThan(0.25);
      expect(cx - d / 2, s).toBeGreaterThan(0.05);
      expect(cx + d / 2, s).toBeLessThan(0.95);
      // the picture is 9:16: the record's radius in fractions of the height is d/2 · 9/16
      expect(cy - (d / 2) * (9 / 16), s).toBeGreaterThan(0.02);
      expect(cy + (d / 2) * (9 / 16), s).toBeLessThan(0.4);
      expect(glow, s).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(shipSceneOf('nope').disc).toHaveLength(3);
  });

  it('the home keeps its ships of before (a sail patch each) until the client picks the home pattern', () => {
    for (const s of HOME_SHIPS) expect(HOME_SHIP_SAILS[s], s).toHaveLength(4);
  });

  it('the ship of a look: among the kept ships, the same every time, spread over them, regardless of the planet', () => {
    expect(SHIP_CATALOG).toContain(shipOfLook('u1', 'L1'));
    expect(shipOfLook('u1', 'L1')).toBe(shipOfLook('u1', 'L1'));
    const seen = new Set(Array.from({ length: 400 }, (_, i) => shipOfLook(`user-${i}`, 'look')));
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

  it('the view: the painted scene for the look worn now, else the assigned scene empty', () => {
    const j = { [MERCURY_SHIP_KEY]: JSON.stringify({ of: 'L', ship: '03', url: 'https://m/ship.webp' }) };
    expect(mercuryShipViewOf('u', 'L', j)).toEqual({ ship: '03', url: 'https://m/ship.webp' });
    expect(mercuryShipViewOf('u', 'L2', j)).toEqual({ ship: shipOfLook('u', 'L2'), url: null });
    expect(mercuryShipViewOf('u', 'L', null)).toEqual({ ship: shipOfLook('u', 'L'), url: null });
    // a ship no longer kept counts as none
    const old = { [MERCURY_SHIP_KEY]: JSON.stringify({ of: 'L', ship: '99', url: 'https://m/x.webp' }) };
    expect(mercuryShipViewOf('u', 'L', old)).toEqual({ ship: shipOfLook('u', 'L'), url: null });
  });
});
