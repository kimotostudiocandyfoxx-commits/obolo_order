import { roomOfPerson, ufoOfLook, type HomeWork } from '@obolo/shared';
import { castOfWork } from '../planetTemplate/castWorks';
import { MISAKO_WORK_ID } from './theater';

/**
 * Client 2026-12-05 (火星の作り直し, phase 2). On the Mars home everyone rides their own UFO — a flying stage with them
 * performing on top: the member's painted one (author.ufo.url, packages/shared marsUfo.ts), else their catalog UFO empty
 * (one of sixteen, fixed per member and look); the residents, KIMORIN⭐︎, MIKIE⭐︎ and MISAKO⭐︎ their own painted once
 * (public/planets/mars-ufo/cast-*.webp). Never a demo person's picture.
 *
 * Their theater room (= Mercury's island): one of the painted flying theater rooms (public/planets/mars-room/room-NN.webp,
 * design/cast/mars3, scripts/planet-home/mars3-queue.py), fixed per person. Each room has a big blank square screen
 * facing us (found on the picture: scripts/planet-home/mars-room-measure.py), their works float in front of it as square
 * framed posters along an arc, and their UFO hovers beside it.
 */
export const MARS_UFO_DIR = '/planets/mars-ufo';
export const MARS_ROOM_DIR = '/planets/mars-room';

/** the cast whose UFO was painted (design/cast/mars3 cast-*) */
export const MARS_CAST_UFOS = ['kimorin', 'mikie', 'misako', 'monban', 'croco', 'onimonk', 'freezy', 'kaiser', 'bossg', 'longg', 'hatg', 'hipokin', 'gari', 'ebi', 'uni', 'ika', 'shari', 'kani', 'brother', 'sister', 'sapon'] as const;

export const emptyUfoPicture = (ufo: string) => `${MARS_UFO_DIR}/ufo-${ufo}.webp`;

/** a person's UFO on Mars (with them on it when painted), from one of their works */
export function marsUfoPicture(personId: string, w: Pick<HomeWork, 'id' | 'author'> | null | undefined): string {
  if (w?.id === MISAKO_WORK_ID) return `${MARS_UFO_DIR}/cast-misako.webp`;
  const cast = castOfWork(w)?.cast.key;
  if (cast && (MARS_CAST_UFOS as readonly string[]).includes(cast)) return `${MARS_UFO_DIR}/cast-${cast}.webp`;
  const u = w?.author?.ufo;
  if (u?.url) return u.url;
  return emptyUfoPicture(u?.ufo ?? ufoOfLook(personId, w?.author?.pic ?? null));
}

/** the room's picture of a person */
export const roomPicture = (personId: string) => `${MARS_ROOM_DIR}/room-${roomOfPerson(personId)}.webp`;

/** the rooms' names (shown small under the theater's name; the numbered sheet scratchpad theater-rooms.png) */
export const MARS_ROOM_NAMES: Readonly<Record<string, string>> = {
  '01': '水晶の円形劇場',
  '02': '雲の上の輪のシネマ',
  '03': '星の天文ドーム',
  '04': 'ネオンの空中クラブ',
  '05': '浮かぶ庭のシアター',
  '06': '鏡の湖のステージ',
  '07': '軌道のガラスの泡',
  '08': 'ホログラムのパビリオン',
  '09': '金のオペラ桟敷',
  '10': '赤い砂の峡谷アリーナ',
  '11': '光の花びらの舞台',
  '12': '月の銀細工ホール',
  '13': 'オーロラのテラス',
  '14': '宇宙船の展望デッキ',
  '15': 'プラズマの塔',
  '16': '音の波の円盤',
  '17': '火と黒曜石の神殿',
  '18': 'クラゲの浮遊劇場',
};

/** where things are on a room picture, as fractions of its 9:16 box */
export interface MarsRoomLayout {
  /** the square screen's inside: centre x, centre y (of the height), side (of the width) */
  screen: readonly [number, number, number];
  /** the UFO's hover spot: centre x, centre y, width (of the box width) */
  ufo: readonly [number, number, number];
  /** the posters' arc: the y (of the height) where the poster in front stands; the side ones rise along the arc */
  arc: number;
}

/**
 * measured on the 18 rooms (screens: mars-room-measure.py; the arc and the UFO by eye on a 0.05 grid): the arc sits on
 * the room's light rail / walkway in front of the screen, the UFO in the open air beside the screen's lower corner
 */
export const MARS_ROOM_LAYOUTS: Readonly<Record<string, MarsRoomLayout>> = {
  '01': { screen: [0.512, 0.466, 0.421], ufo: [0.84, 0.62, 0.3], arc: 0.76 },
  '02': { screen: [0.501, 0.438, 0.443], ufo: [0.85, 0.6, 0.3], arc: 0.77 },
  '03': { screen: [0.501, 0.491, 0.433], ufo: [0.84, 0.64, 0.3], arc: 0.78 },
  '04': { screen: [0.5, 0.423, 0.483], ufo: [0.85, 0.6, 0.3], arc: 0.76 },
  '05': { screen: [0.51, 0.429, 0.386], ufo: [0.84, 0.6, 0.3], arc: 0.76 },
  '06': { screen: [0.51, 0.503, 0.499], ufo: [0.85, 0.66, 0.3], arc: 0.79 },
  '07': { screen: [0.501, 0.459, 0.425], ufo: [0.84, 0.62, 0.3], arc: 0.77 },
  '08': { screen: [0.507, 0.386, 0.39], ufo: [0.84, 0.56, 0.3], arc: 0.74 },
  '09': { screen: [0.501, 0.262, 0.339], ufo: [0.83, 0.44, 0.3], arc: 0.62 },
  '10': { screen: [0.511, 0.417, 0.372], ufo: [0.84, 0.58, 0.3], arc: 0.75 },
  '11': { screen: [0.506, 0.489, 0.417], ufo: [0.85, 0.64, 0.3], arc: 0.78 },
  '12': { screen: [0.514, 0.498, 0.412], ufo: [0.85, 0.65, 0.3], arc: 0.79 },
  '13': { screen: [0.504, 0.441, 0.414], ufo: [0.84, 0.6, 0.3], arc: 0.77 },
  '14': { screen: [0.511, 0.395, 0.404], ufo: [0.84, 0.57, 0.3], arc: 0.75 },
  '15': { screen: [0.496, 0.473, 0.376], ufo: [0.84, 0.63, 0.3], arc: 0.78 },
  '16': { screen: [0.501, 0.395, 0.429], ufo: [0.84, 0.57, 0.3], arc: 0.75 },
  '17': { screen: [0.496, 0.441, 0.268], ufo: [0.82, 0.58, 0.28], arc: 0.74 },
  '18': { screen: [0.501, 0.52, 0.442], ufo: [0.85, 0.67, 0.3], arc: 0.8 },
};
export const MARS_ROOM_DEFAULT: MarsRoomLayout = { screen: [0.5, 0.44, 0.44], ufo: [0.84, 0.62, 0.3], arc: 0.77 };
export const marsRoomLayoutOf = (room: string): MarsRoomLayout => MARS_ROOM_LAYOUTS[room] ?? MARS_ROOM_DEFAULT;

/** a poster's side (of the box width) in front; the neighbours are smaller */
export const POSTER_SIZE = 0.24;
/** the poster in front when the room opens: the middle one, so the posters spread both ways */
export const firstPoster = (n: number) => Math.max(0, Math.floor((n - 1) / 2));
/** how far apart neighbouring posters stand along the arc (box widths) */
export const POSTER_STEP = 0.26;

/**
 * a poster `d` places from the one in front (fractional while dragging): along a gentle arc — the one in front in the
 * middle and biggest, the others smaller, curving down toward the sides (under the UFO beside the screen, never on it);
 * a little over two either side, the farther ones fade
 */
export function posterAt(d: number, arc: number): { x: number; y: number; scale: number; opacity: number; z: number } {
  const x = 0.5 + d * POSTER_STEP * (1 - Math.min(0.35, Math.abs(d) * 0.06));
  const y = arc - 0.02 + 0.022 * d * d;
  const scale = Math.max(0.5, 1 - Math.abs(d) * 0.18);
  const far = Math.abs(d);
  const opacity = Math.max(0, Math.min(1, far <= 2.6 ? 1 : 1 - (far - 2.6) / 0.6));
  return { x, y, scale, opacity, z: 10 - Math.round(far) };
}

/** the poster in front after a drag of `steps` posters (fractional; negative = dragged left) from `focus` */
export function posterAfterDrag(focus: number, steps: number, n: number): number {
  if (n <= 0) return 0;
  return Math.min(n - 1, Math.max(0, Math.round(focus - steps)));
}

/** the 9:16 box the room is drawn in: covering a portrait screen; in landscape the room large on the left (cropped top and bottom) */
export const ROOM_LAND_TOP = 0.2;
export const ROOM_LAND_SPAN = 0.66;
export function roomBox(w: number, h: number): { left: number; top: number; width: number; height: number } {
  if (w > h) {
    const width = Math.min((h / ROOM_LAND_SPAN) * (9 / 16), w * 0.6);
    const height = width * (16 / 9);
    return { left: 0, top: -ROOM_LAND_TOP * height, width, height };
  }
  const width = Math.max(w, h * (9 / 16));
  const height = width * (16 / 9);
  return { left: (w - width) / 2, top: (h - height) / 2, width, height };
}

/**
 * the camera move onto the screen while a work plays: the room layer is scaled by `scale` and moved by (x, y) (origin
 * top left, px) so the screen (centre cx, cy, side s, px) lands on the target and the picture still covers the area
 */
export function screenZoom(o: { cx: number; cy: number; s: number; target: { x: number; y: number; s: number }; box: { left: number; top: number; width: number; height: number }; w: number; h: number }): { scale: number; x: number; y: number } {
  const scale = Math.min(3, Math.max(1, o.target.s / Math.max(1, o.s)));
  const fit = (want: number, start: number, len: number, area: number) => {
    const lo = area - scale * (start + len);
    const hi = -scale * start;
    return lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, want));
  };
  return { scale, x: fit(o.target.x - scale * o.cx, o.box.left, o.box.width, o.w), y: fit(o.target.y - scale * o.cy, o.box.top, o.box.height, o.h) };
}

/** ⏭ in the theater: a random work of ANOTHER person (the pool); none: null (the room's own next) */
export function otherWork(pool: readonly { id: string; name: string; works: readonly HomeWork[] }[], personId: string, rnd: () => number = Math.random): { id: string; name: string; work: HomeWork } | null {
  const all = pool.filter((p) => p.id !== personId).flatMap((p) => p.works.map((work) => ({ id: p.id, name: p.name, work })));
  if (!all.length) return null;
  return all[Math.floor(rnd() * all.length) % all.length];
}

/**
 * The Mars home keeps its number like Mercury: the people whose works were watched (the one tapped, and those whose
 * films played in a theater) fly away when it closes, and the ones waiting longest fly in. A window event: the theater
 * and the home's pop-up report who; the Mars hook (useMarsLeave) hands them to the home's rotation.
 */
export const MARS_PLAYED_EVENT = 'obolo:mars-played';
export function reportMarsPlayed(ids: readonly string[]): void {
  if (typeof window === 'undefined' || !ids.length) return;
  window.dispatchEvent(new CustomEvent<string[]>(MARS_PLAYED_EVENT, { detail: [...ids] }));
}
