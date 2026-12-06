import type { HomePlanet } from '@obolo/shared';

/**
 * M-R412 追記・追記2・追記3 (client 2026-12-04): the rooms on a profile — one per planet whose works are watched in a
 * room — in the trip's order (Mercury → Mars → Venus → Pluto → Neptune). One's own: 〔マイアイランド〕〔マイシアター〕
 * 〔マイラジオ局〕〔マイ図書館〕〔マイゲームセンター〕; someone else's: their name + the room (〔MISAKO⭐︎のシアター〕).
 * A room's button shows only once that person has a work of that kind (counted when it is stored in Bluena).
 */
// client 2026-12-06 (step 3): Jupiter's atelier and Uranus's shop join, after the five (the existing order unchanged)
export const ROOM_PLANETS = ['mercury', 'mars', 'venus', 'pluto', 'neptune', 'jupiter', 'uranus'] as const satisfies readonly HomePlanet[];
export type RoomPlanet = (typeof ROOM_PLANETS)[number];
export const isRoomPlanet = (p: string): p is RoomPlanet => (ROOM_PLANETS as readonly string[]).includes(p);

export const ROOM_NAME: Record<RoomPlanet, string> = {
  mercury: 'アイランド',
  mars: 'シアター',
  venus: 'ラジオ局',
  pluto: '図書館',
  neptune: 'ゲームセンター',
  jupiter: 'アトリエ',
  uranus: 'ショップ',
};

/** client 2026-12-06: drawn icons, no emoji (PillGlyph's kinds) */
export const ROOM_ICON: Record<RoomPlanet, 'island' | 'theater' | 'radio' | 'book' | 'game' | 'art' | 'goods'> = { mercury: 'island', mars: 'theater', venus: 'radio', pluto: 'book', neptune: 'game', jupiter: 'art', uranus: 'goods' };

/** the button's words: 〔マイシアター〕 for one's own, 〔MISAKO⭐︎のシアター〕 for someone else's */
export const roomLabel = (planet: RoomPlanet, name: string, mine: boolean) => (mine ? `マイ${ROOM_NAME[planet]}` : `${name}の${ROOM_NAME[planet]}`);

/** the rooms to show, in the trip's order: only those with at least one work */
export function roomsToShow(counts: Partial<Record<RoomPlanet, number>>): RoomPlanet[] {
  return ROOM_PLANETS.filter((p) => (counts[p] ?? 0) > 0);
}
