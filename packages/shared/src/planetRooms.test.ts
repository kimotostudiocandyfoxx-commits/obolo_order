import { describe, expect, it } from 'vitest';
import { MARS_COLOURS } from './marsRider';
import { PLANET_ROOM_TYPES, ROOM_TYPE_PLANETS, isRoomTypePlanet, planetRoomOf } from './planetRooms';

describe('client 2026-12-06: every planet’s personal room is a type in the member colour', () => {
  it('fixed per person and planet, in their colour (else a stable one)', () => {
    for (const p of ROOM_TYPE_PLANETS) {
      const r = planetRoomOf(p, 'u1', 'pink');
      expect(r).toBe(planetRoomOf(p, 'u1', 'pink'));
      expect(r.endsWith('-pink')).toBe(true);
      expect(PLANET_ROOM_TYPES[p]).toContain(r.split('-')[0]);
      const none = planetRoomOf(p, 'u1', null);
      expect(MARS_COLOURS).toContain(none.split('-')[1]);
      expect(none).toBe(planetRoomOf(p, 'u1', 'おまかせ'));
    }
  });

  it('spreads people over the types, and the type differs between planets for the same person', () => {
    const seen = new Set(Array.from({ length: 60 }, (_, i) => planetRoomOf('pluto', `u${i}`, 'red').split('-')[0]));
    expect(seen.size).toBe(PLANET_ROOM_TYPES.pluto.length);
    const per = new Set(ROOM_TYPE_PLANETS.map((p) => planetRoomOf(p, 'someone', 'red')));
    expect(per.size).toBeGreaterThan(1);
  });

  it('only the six room planets (Mars and Mercury have their own)', () => {
    expect(isRoomTypePlanet('venus')).toBe(true);
    expect(isRoomTypePlanet('mars')).toBe(false);
    expect(isRoomTypePlanet('mercury')).toBe(false);
  });
});
