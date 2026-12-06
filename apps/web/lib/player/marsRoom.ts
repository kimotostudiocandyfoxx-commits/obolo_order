import { MARS_COLOURS, MARS_ROOM_DESIGNS, marsColourOf, roomOfPerson, type HomeWork } from '@obolo/shared';
import { castOfWork } from '../planetTemplate/castWorks';
import SCREENS from './marsRoomScreens.json';
import { MISAKO_WORK_ID } from './theater';

/**
 * Client 2026-12-06 (火星を GPT-Image-2.5 Sunburst で一から). On the Mars home everyone is a RIDER — drawn near-realistic on a
 * thin semi-transparent disc glowing in their member colour, seen from below: the member's painted one (author.rider.url,
 * packages/shared marsRider.ts), else an empty glowing disc of their colour (public/planets/mars-rider/disc-<colour>.webp);
 * the residents, KIMORIN⭐︎, MIKIE⭐︎ and MISAKO⭐︎ their own painted once (public/planets/mars-rider/cast-*.webp,
 * design/cast/mars4). Never a demo person's picture. (Phase 2's 16 UFOs and the klein UFO are retired.)
 *
 * Their theater room (= Mercury's island): one of the 8 room designs, fixed per person, painted in their colour
 * (public/planets/mars-room/room-<design>-<colour>.webp, scripts/planet-home/mars4-queue.py). Each room has a big blank
 * square screen facing us (measured on each picture: mars4-export.py → marsRoomScreens.json), their works float in front
 * of it as square framed posters along an arc, and their rider hovers beside it.
 */
export const MARS_RIDER_DIR = '/planets/mars-rider';
export const MARS_ROOM_DIR = '/planets/mars-room';

/** the cast's riders (design/cast/mars4 rider-*) and their fixed colours (the disc's glow) */
export const MARS_CAST_COLOURS: Readonly<Record<string, string>> = {
  kimorin: 'yellow', mikie: 'pink', misako: 'red', monban: 'purple', croco: 'yellow', onimonk: 'orange', freezy: 'sky', kaiser: 'green', bossg: 'orange', longg: 'blue',
  hatg: 'pink', hipokin: 'purple', gari: 'pink', ebi: 'red', uni: 'orange', ika: 'white', shari: 'white', kani: 'red', brother: 'orange', sister: 'pink', sapon: 'sky',
};
export const MARS_CAST_RIDERS = Object.keys(MARS_CAST_COLOURS);

export const emptyDiscPicture = (colour: string) => `${MARS_RIDER_DIR}/disc-${MARS_COLOURS.includes(colour) ? colour : 'red'}.webp`;

const castKeyOf = (w: Pick<HomeWork, 'id' | 'author'> | null | undefined): string | null => {
  if (w?.id === MISAKO_WORK_ID) return 'misako';
  const cast = castOfWork(w)?.cast.key;
  return cast && cast in MARS_CAST_COLOURS ? cast : null;
};

/**
 * client 2026-12-06: a person's member colour on ANY planet (the pop-up's main button, their place's glow on Venus,
 * Neptune and Pluto — the same as Mars): the cast's fixed one, else the home's author.colour (or their Mars rider's);
 * null when the home did not say (then the planet's own light is used)
 */
export function memberColourOfWork(w: Pick<HomeWork, 'id' | 'author'> | null | undefined): string | null {
  const cast = castKeyOf(w);
  if (cast) return MARS_CAST_COLOURS[cast];
  const c = w?.author?.colour ?? w?.author?.rider?.colour ?? null;
  return c && MARS_COLOURS.includes(c) ? c : null;
}

/** a person's colour on Mars (the disc's glow, their room's colour), from one of their works */
export function marsColourOfWork(personId: string, w: Pick<HomeWork, 'id' | 'author'> | null | undefined): string {
  const cast = castKeyOf(w);
  if (cast) return MARS_CAST_COLOURS[cast];
  return w?.author?.rider?.colour ?? marsColourOf({ id: personId });
}

/** a person's rider on Mars (an empty glowing disc of their colour until painted), from one of their works */
export function marsRiderPicture(personId: string, w: Pick<HomeWork, 'id' | 'author'> | null | undefined): string {
  const cast = castKeyOf(w);
  if (cast) return `${MARS_RIDER_DIR}/cast-${cast}.webp`;
  const r = w?.author?.rider;
  if (r?.url) return r.url;
  return emptyDiscPicture(marsColourOfWork(personId, w));
}

/** a person's room (design-colour) and its picture */
export const roomOf = (personId: string, colour: string) => roomOfPerson(personId, colour);
export const roomPicture = (room: string) => `${MARS_ROOM_DIR}/room-${room}.webp`;

/** the room designs' names (shown small under the theater's name) */
export const MARS_ROOM_NAMES: Readonly<Record<string, string>> = {
  a: '水晶の円形劇場',
  b: 'ガラスの軌道ラウンジ',
  c: '星の天文ドーム',
  d: '光の輪のステージ',
  e: '黒曜石の神殿',
  f: '鏡の湖のテラス',
  g: '空中庭園のシアター',
  h: 'ネオンのスカイデッキ',
};

/** where things are on a room picture, as fractions of its 9:16 box */
export interface MarsRoomLayout {
  /** the square screen's inside: centre x, centre y (of the height), side (of the width) */
  screen: readonly [number, number, number];
  /** the rider's hover spot: centre x, centre y, width (of the box width) */
  rider: readonly [number, number, number];
  /** the posters' arc: the y (of the height) where the poster in front stands; the side ones rise along the arc */
  arc: number;
}

/** per design (by eye on its 10 colours, a 0.05 grid): the rider's x and width in the open air right of the screen, the arc on the walkway */
export const MARS_ROOM_DESIGN_LAYOUT: Readonly<Record<string, Pick<MarsRoomLayout, 'rider' | 'arc'>>> = {
  a: { rider: [0.85, 0.6, 0.26], arc: 0.76 },
  b: { rider: [0.85, 0.6, 0.26], arc: 0.76 },
  c: { rider: [0.85, 0.6, 0.26], arc: 0.76 },
  d: { rider: [0.85, 0.6, 0.26], arc: 0.76 },
  e: { rider: [0.85, 0.6, 0.26], arc: 0.76 },
  f: { rider: [0.85, 0.6, 0.26], arc: 0.76 },
  g: { rider: [0.85, 0.6, 0.26], arc: 0.76 },
  h: { rider: [0.85, 0.6, 0.26], arc: 0.76 },
};
/** each picture's screen, measured (mars4-export.py measure_screen) */
export const MARS_ROOM_SCREENS = SCREENS as unknown as Readonly<Record<string, readonly [number, number, number]>>;
export const MARS_ROOM_DEFAULT: MarsRoomLayout = { screen: [0.5, 0.3, 0.5], rider: [0.85, 0.6, 0.26], arc: 0.76 };
/** the rider's box (fractions of the 9:16 box's width / height): 2:3, its spot 3/4 of its width above the centre y (TheaterRoom) */
export function riderBoxOf(rider: readonly [number, number, number]): { left: number; right: number; top: number; bottom: number } {
  const [x, y, w] = rider;
  const top = y - (w * 0.75 * 9) / 16;
  return { left: x - w / 2, right: x + w / 2, top, bottom: top + (w * 1.5 * 9) / 16 };
}
/** how far (of the height) the rider keeps clear of the screen's bottom edge, on top of its hover (6% of its height) */
const RIDER_CLEAR = 0.012;
export function marsRoomLayoutOf(room: string): MarsRoomLayout {
  const d = MARS_ROOM_DESIGN_LAYOUT[room.split('-')[0]] ?? MARS_ROOM_DEFAULT;
  const screen = MARS_ROOM_SCREENS[room] ?? MARS_ROOM_DEFAULT.screen;
  // client 2026-12-06 (mars5): the rider never covers the screen (it overlapped its bottom corner, plainly in
  // landscape) — when it would reach in beside it, it hovers just under the screen's bottom edge instead
  const [x, , w] = d.rider;
  const screenRight = screen[0] + screen[2] / 2;
  const screenBottom = screen[1] + (screen[2] * 9) / 16 / 2;
  const hover = 0.06 * ((w * 1.5 * 9) / 16);
  const y = x - w / 2 < screenRight ? Math.max(d.rider[1], screenBottom + hover + RIDER_CLEAR + (w * 0.75 * 9) / 16) : d.rider[1];
  return { screen, rider: [x, y, w], arc: d.arc };
}
export { MARS_ROOM_DESIGNS };

/** a poster's side (of the box width) in front; the neighbours are smaller */
export const POSTER_SIZE = 0.24;
/** the poster in front when the room opens: the middle one, so the posters spread both ways */
export const firstPoster = (n: number) => Math.max(0, Math.floor((n - 1) / 2));
/** how far apart neighbouring posters stand along the arc (box widths) */
export const POSTER_STEP = 0.26;

/**
 * a poster `d` places from the one in front (fractional while dragging): along a gentle arc — the one in front in the
 * middle and biggest, the others smaller, curving down toward the sides (under the rider beside the screen, never on it);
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
export const ROOM_LAND_TOP = 0.08;
export const ROOM_LAND_SPAN = 0.8;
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
