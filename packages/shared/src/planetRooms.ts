import { MARS_COLOURS, marsColourOf } from './marsRider';
import { stableHash } from './mercuryShip';

/**
 * Client 2026-12-06: like Mars's theater rooms and Mercury's islands, every planet's PERSONAL ROOM is one of a few room
 * types painted once per member colour (GPT-2.5 Sunburst, in the planet's own home style: pop for Saturn / Jupiter /
 * Uranus, dreamy fantasy anime for Venus / Neptune / Pluto; design/cast/rooms, scripts/planet-home/rooms). A person gets
 * one type per planet (random, fixed per person) in their member colour — their マイレコード, マイアトリエ, マイショップ,
 * マイラジオ局, マイゲームセンター and マイ図書館, the same when someone else visits it. Saturn's has no screen or frame:
 * the floor is a big record their kororins hop on.
 */
export const ROOM_TYPE_PLANETS = ['saturn', 'jupiter', 'uranus', 'venus', 'neptune', 'pluto'] as const;
export type RoomTypePlanet = (typeof ROOM_TYPE_PLANETS)[number];
export const isRoomTypePlanet = (p: string): p is RoomTypePlanet => (ROOM_TYPE_PLANETS as readonly string[]).includes(p);

/** the room types of each planet (public/planets/rooms/<planet>/<type>-<colour>.webp) */
export const PLANET_ROOM_TYPES: Readonly<Record<RoomTypePlanet, readonly string[]>> = {
  saturn: ['a', 'b', 'c', 'd', 'e', 'f'],
  jupiter: ['a', 'b', 'c', 'd', 'e', 'f'],
  uranus: ['a', 'b', 'c', 'd', 'e', 'f'],
  venus: ['a', 'b', 'c', 'd', 'e', 'f'],
  neptune: ['a', 'b', 'c', 'd', 'e', 'f'],
  pluto: ['a', 'b', 'c', 'd', 'e', 'f'],
};

/**
 * a person's room on a planet: `<type>-<colour>` — the type random but fixed per person and planet (a key: their id, or
 * `cast:<key>` for the residents), the colour their member colour (else a stable one)
 */
export function planetRoomOf(planet: RoomTypePlanet, key: string, colour: string | null | undefined): string {
  const types = PLANET_ROOM_TYPES[planet];
  const c = colour && MARS_COLOURS.includes(colour) ? colour : marsColourOf({ id: key });
  return `${types[stableHash(`room|${planet}|${key}`) % types.length]}-${c}`;
}
