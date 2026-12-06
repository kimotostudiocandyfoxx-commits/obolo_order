import { planetRoomOf, type HomeWork, type RoomTypePlanet } from '@obolo/shared';
import { castOfWork } from '../planetTemplate/castWorks';
import { memberColourOfWork, roomBox } from './marsRoom';
import RIG from './planetRoomsRig.json';
import NAMES from './planetRoomsNames.json';

/**
 * Client 2026-12-06: every planet's personal room (Saturn マイレコード, Jupiter マイアトリエ, Uranus マイショップ, Venus
 * マイラジオ局, Neptune マイゲームセンター, Pluto マイ図書館) is one of 6 room types painted once per member colour
 * (design/cast/rooms → public/planets/rooms/<planet>/<type>-<colour>.webp, scripts/planet-home/rooms/export.py), fixed per
 * person like Mars's theater rooms and Mercury's islands. Each picture's display (the blank screen, frame, case or open
 * book) is measured into planetRoomsRig.json, so their newest work sits right in it; Saturn's has none — a flat record
 * floor their kororins hop on.
 */
export const PLANET_ROOM_DIR = '/planets/rooms';

/** where a work goes on a room picture: centre x, centre y, width, height — fractions of its 9:16 box */
export type RoomArea = readonly [number, number, number, number];
export interface PersonRoom {
  room: string;
  src: string;
  /** the display (null on Saturn: the record floor, `floor`) */
  area: RoomArea | null;
  /** Saturn: the record floor the kororins hop on — the top of it (fraction of the height) */
  floor: number | null;
  name: string;
}

const rig = RIG as unknown as { areas: Record<string, RoomArea>; floors: Record<string, number>; have: string[] };
const have = new Set(rig.have);
const names = NAMES as unknown as Record<string, string>;

/** the key a person's room is picked by: the residents' cast key (fixed picks), else their id */
const keyOf = (personId: string, w: Pick<HomeWork, 'id' | 'author'> | null | undefined) => {
  const cast = castOfWork(w)?.cast.key;
  return cast ? `cast:${cast}` : personId;
};

/** a person's room on a planet, from one of their works (their member colour; the residents their fixed one) */
export function personRoom(planet: RoomTypePlanet, personId: string, w: Pick<HomeWork, 'id' | 'author'> | null | undefined): PersonRoom {
  const picked = planetRoomOf(planet, keyOf(personId, w), memberColourOfWork(w));
  const type = picked.split('-')[0];
  // a colour not painted (yet): the type's sky one
  const room = have.has(`${planet}-${picked}`) || !have.has(`${planet}-${type}-sky`) ? picked : `${type}-sky`;
  const id = `${planet}-${room}`;
  return {
    room,
    src: `${PLANET_ROOM_DIR}/${planet}/${room}.webp`,
    area: planet === 'saturn' ? null : (rig.areas[id] ?? rig.areas[`${planet}-${type}`] ?? [0.5, 0.3, 0.46, 0.26]),
    floor: planet === 'saturn' ? (rig.floors[id] ?? rig.floors[`${planet}-${type}`] ?? 0.58) : null,
    name: names[`${planet}-${type}`] ?? '',
  };
}

/**
 * the 9:16 box a room picture is drawn in on a w×h screen: like Mars's theater (upright: covering; sideways: large on the
 * left, the rest of the screen the works' panel); Saturn's record floor always covers the screen, the floor kept in view
 */
export function planetRoomBox(planet: RoomTypePlanet, w: number, h: number, floor: number | null = null): { left: number; top: number; width: number; height: number } {
  if (planet !== 'saturn') return roomBox(w, h);
  const width = Math.max(w, h * (9 / 16));
  const height = width * (16 / 9);
  const top = Math.min(0, Math.max(h - height, h * 0.45 - (floor ?? 0.55) * height));
  return { left: (w - width) / 2, top, width, height };
}

/** a room area on screen (px) inside the box the picture is drawn in */
export function areaOnScreen(area: RoomArea, box: { left: number; top: number; width: number; height: number }): { left: number; top: number; width: number; height: number } {
  const [cx, cy, w, h] = area;
  return { left: box.left + (cx - w / 2) * box.width, top: box.top + (cy - h / 2) * box.height, width: w * box.width, height: h * box.height };
}
