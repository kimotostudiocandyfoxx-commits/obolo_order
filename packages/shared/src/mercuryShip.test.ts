import { describe, expect, it } from 'vitest';
import { MERCURY_MINI_KEY, MERCURY_MINI_TRIES, MERCURY_SHIP_KEY, MERCURY_SHIP_TRIES, SHIP_CATALOG, SHIP_SCENES, mercuryShipRecordOf, mercuryShipToMake, mercuryShipViewOf, mercuryMiniToMake, mercuryMiniViewOf, shipOfLook, shipSceneOf } from './mercuryShip';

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
      // client 2026-12-05: just a little above the character (the decks are around 0.45–0.55)
      expect(cy + (d / 2) * (9 / 16), s).toBeLessThan(0.5);
      expect(glow, s).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(shipSceneOf('nope').disc).toHaveLength(3);
  });

  it("the home mini (client 2026-12-05): made once per look, the player ship's mini, their painted one only for that look and ship", () => {
    expect(mercuryMiniToMake(null, 'L')).toBe(true);
    expect(mercuryMiniToMake({ of: 'L', ship: '01', url: 'u' }, 'L')).toBe(false);
    expect(mercuryMiniToMake({ of: 'L', ship: '01', tries: MERCURY_MINI_TRIES }, 'L')).toBe(false);
    expect(mercuryMiniToMake({ of: 'OLD', ship: '01', url: 'u' }, 'L')).toBe(true);
    const ship = shipOfLook('u1', 'L');
    expect(mercuryMiniViewOf('u1', 'L', null)).toEqual({ ship, url: null });
    expect(mercuryMiniViewOf('u1', 'L', { [MERCURY_MINI_KEY]: JSON.stringify({ of: 'L', ship, url: 'm' }) })).toEqual({ ship, url: 'm' });
    // a mini of another look or another ship is not shown
    expect(mercuryMiniViewOf('u1', 'L', { [MERCURY_MINI_KEY]: JSON.stringify({ of: 'X', ship, url: 'm' }) }).url).toBeNull();
    // the player ship painted for the look decides the mini's ship
    const other = SHIP_CATALOG.find((s) => s !== ship)!;
    expect(mercuryMiniViewOf('u1', 'L', { [MERCURY_SHIP_KEY]: JSON.stringify({ of: 'L', ship: other, url: 's' }), [MERCURY_MINI_KEY]: JSON.stringify({ of: 'L', ship: other, url: 'm' }) })).toEqual({ ship: other, url: 'm' });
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
