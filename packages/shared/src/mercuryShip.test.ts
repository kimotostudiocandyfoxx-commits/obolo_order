import { describe, expect, it } from 'vitest';
import { DAY2_COLOUR_KEY } from './recordColour';
import { MERCURY_MINI_KEY, MERCURY_MINI_TRIES, MERCURY_MINI_VERSION, MERCURY_SHIP_KEY, MERCURY_SHIP_TRIES, SHIP_CATALOG, SHIP_DESIGNS, SHIP_SCENES, mercuryShipRecordOf, mercuryShipToMake, mercuryShipViewOf, mercuryMiniToMake, mercuryMiniViewOf, shipOfLook, shipParts, shipSceneOf, discAboveHead, discClearsHead, DISC_HEAD_GAP, DISC_MIN_D, DISC_TOP_MIN } from './mercuryShip';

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

  it("the home mini (client 2026-12-06: layered): made once per look, the player ship's mini, their own only for that look and ship, painted ones of before made again", () => {
    const v = MERCURY_MINI_VERSION;
    expect(mercuryMiniToMake(null, 'L')).toBe(true);
    expect(mercuryMiniToMake({ of: 'L', ship: 'g01-red', url: 'u', v }, 'L')).toBe(false);
    expect(mercuryMiniToMake({ of: 'L', ship: 'g01-red', tries: MERCURY_MINI_TRIES, v }, 'L')).toBe(false);
    expect(mercuryMiniToMake({ of: 'OLD', ship: 'g01-red', url: 'u', v }, 'L')).toBe(true);
    // a klein-painted mini of before (no version) is made again
    expect(mercuryMiniToMake({ of: 'L', ship: 'g01-red', url: 'u' }, 'L')).toBe(true);
    const ship = shipOfLook('u1', 'L');
    expect(mercuryMiniViewOf('u1', 'L', null)).toEqual({ ship, url: null });
    expect(mercuryMiniViewOf('u1', 'L', { [MERCURY_MINI_KEY]: JSON.stringify({ of: 'L', ship, url: 'm', v }) })).toEqual({ ship, url: 'm' });
    expect(mercuryMiniViewOf('u1', 'L', { [MERCURY_MINI_KEY]: JSON.stringify({ of: 'L', ship, url: 'm' }) }).url).toBeNull();
    // a mini of another look or another ship is not shown
    expect(mercuryMiniViewOf('u1', 'L', { [MERCURY_MINI_KEY]: JSON.stringify({ of: 'X', ship, url: 'm', v }) }).url).toBeNull();
    // the player ship painted for the look decides the mini's ship
    const other = SHIP_CATALOG.find((s) => s !== ship)!;
    expect(mercuryMiniViewOf('u1', 'L', { [MERCURY_SHIP_KEY]: JSON.stringify({ of: 'L', ship: other, url: 's' }), [MERCURY_MINI_KEY]: JSON.stringify({ of: 'L', ship: other, url: 'm', v }) })).toEqual({ ship: other, url: 'm' });
  });

  it('the ship of a look: among the kept ships, the same every time, spread over them, regardless of the planet', () => {
    expect(SHIP_CATALOG).toContain(shipOfLook('u1', 'L1'));
    expect(shipOfLook('u1', 'L1')).toBe(shipOfLook('u1', 'L1'));
    const seen = new Set(Array.from({ length: 400 }, (_, i) => shipOfLook(`user-${i}`, 'look')));
    expect(seen.size).toBeGreaterThan(SHIP_CATALOG.length * 0.8);
  });

  it('client 2026-12-06: the ship is in the member’s day-2 colour, the design random but fixed; no colour → a stable one', () => {
    expect(SHIP_CATALOG).toHaveLength(Object.keys(SHIP_DESIGNS).length * 10);
    expect(shipParts(shipOfLook('u1', 'L', 'sky'))?.colour).toBe('sky');
    expect(shipParts(shipOfLook('u1', 'L', 'omakase'))?.colour).toBe(shipParts(shipOfLook('u1', 'L'))?.colour);
    // the colour changes, the design stays
    expect(shipParts(shipOfLook('u1', 'L', 'red'))?.design).toBe(shipParts(shipOfLook('u1', 'L', 'pink'))?.design);
    expect(mercuryShipViewOf('u1', 'L', { [DAY2_COLOUR_KEY]: 'green' }).ship).toMatch(/^g\d\d-green$/);
    const designs = new Set(Array.from({ length: 300 }, (_, i) => shipParts(shipOfLook(`m-${i}`, 'look', 'red'))?.design));
    expect(designs.size).toBe(Object.keys(SHIP_DESIGNS).length);
    // a record of a retired ship is painted again
    expect(mercuryShipToMake({ of: 'L', ship: '08', url: 'u' }, 'L')).toBe(true);
    expect(shipParts('08')).toBeNull();
  });

  it('the record: made once per look, given up after the tries, read safely', () => {
    expect(mercuryShipToMake(null, 'L')).toBe(true);
    expect(mercuryShipToMake({ of: 'L', ship: 'g01-red', url: 'u' }, 'L')).toBe(false);
    expect(mercuryShipToMake({ of: 'L', ship: 'g01-red', tries: MERCURY_SHIP_TRIES }, 'L')).toBe(false);
    expect(mercuryShipToMake({ of: 'L', ship: 'g01-red', failed: true }, 'L')).toBe(false);
    expect(mercuryShipToMake({ of: 'OLD', ship: 'g01-red', url: 'u' }, 'L')).toBe(true);
    expect(mercuryShipRecordOf({ [MERCURY_SHIP_KEY]: '{bad' })).toBeNull();
  });

  it('the view: the painted scene for the look worn now, else the assigned scene empty', () => {
    const j = { [MERCURY_SHIP_KEY]: JSON.stringify({ of: 'L', ship: 'g03-sky', url: 'https://m/ship.webp' }) };
    expect(mercuryShipViewOf('u', 'L', j)).toEqual({ ship: 'g03-sky', url: 'https://m/ship.webp' });
    expect(mercuryShipViewOf('u', 'L2', j)).toEqual({ ship: shipOfLook('u', 'L2'), url: null });
    expect(mercuryShipViewOf('u', 'L', null)).toEqual({ ship: shipOfLook('u', 'L'), url: null });
    // a ship no longer kept counts as none
    const old = { [MERCURY_SHIP_KEY]: JSON.stringify({ of: 'L', ship: '08', url: 'https://m/x.webp' }) };
    expect(mercuryShipViewOf('u', 'L', old)).toEqual({ ship: shipOfLook('u', 'L'), url: null });
  });
});

describe('the record kept above a member’s head (client 2026-12-06: it covered a DJ’s face)', () => {
  const k = 9 / 16;
  const bottom = (d: readonly [number, number, number]) => d[1] + (d[2] / 2) * k;
  const top = (d: readonly [number, number, number]) => d[1] - (d[2] / 2) * k;
  it('leaves the design’s place when the head is well below it, or nothing was measured', () => {
    expect(discAboveHead([0.5, 0.25, 0.38], 0.5)).toEqual([0.5, 0.25, 0.38]);
    expect(discAboveHead([0.5, 0.25, 0.38], null)).toEqual([0.5, 0.25, 0.38]);
    expect(discAboveHead([0.5, 0.25, 0.38], undefined)).toEqual([0.5, 0.25, 0.38]);
  });
  it('lifts the record so its lower edge stays the gap above a high head', () => {
    const d = discAboveHead([0.5, 0.273, 0.38], 0.36);
    expect(bottom(d)).toBeLessThanOrEqual(0.36 - DISC_HEAD_GAP + 1e-3);
    expect(d[2]).toBe(0.38);
    expect(top(d)).toBeGreaterThanOrEqual(DISC_TOP_MIN - 1e-3);
  });
  it('makes it smaller (never below the minimum) when lifting would hit the header', () => {
    const d = discAboveHead([0.5, 0.273, 0.38], 0.27);
    expect(d[2]).toBeLessThan(0.38);
    expect(d[2]).toBeGreaterThanOrEqual(DISC_MIN_D);
    expect(top(d)).toBeGreaterThanOrEqual(DISC_TOP_MIN - 1e-3);
    expect(bottom(d)).toBeLessThanOrEqual(0.27 - DISC_HEAD_GAP + 1e-3);
    expect(discClearsHead([0.5, 0.273, 0.38], 0.27)).toBe(true);
    // a head so high not even the smallest record fits: the painting check fails it
    expect(discClearsHead([0.5, 0.273, 0.38], 0.15)).toBe(false);
  });
  it('every design still fits a record over the highest head measured on any Flash check or cast scene (top 0.305)', () => {
    for (const d of Object.values(SHIP_DESIGNS)) expect(discClearsHead(d, 0.305)).toBe(true);
  });
  it('passes the measured head on to the app only with the painted picture', () => {
    const rec = (r: object) => ({ [MERCURY_SHIP_KEY]: JSON.stringify({ of: 'L', ship: 'g01-red', ...r }) });
    expect(mercuryShipViewOf('u1', 'L', rec({ url: 'https://x/s.webp', head: 0.41 }))).toEqual({ ship: 'g01-red', url: 'https://x/s.webp', head: 0.41 });
    expect(mercuryShipViewOf('u1', 'L', rec({ head: 0.41 }))).toEqual({ ship: 'g01-red', url: null });
  });
});
