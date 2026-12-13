import { TRIP_CHAPTER_PICKS, TRIP_LANE_PLACE, type HomePlanet, type HomeWork, type TripLane } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { MARS_COLOURS } from '@obolo/shared';
import { MARS_CAST_COLOURS, marsColourOfWork, marsRiderPicture } from './marsRoom';
import { MARS_LOOP_GRADE } from './marsFilm';

/**
 * 旅 (client 2026-12-13) — the template every planet reuses (design/style-ac/trip/notes.md). A planet only gives:
 *  - chapters: its background loops (one shared by all three lanes; wider than the screen, panned for a lane change),
 *    each with a colour grade, and the reward move between two chapters (a climb clip), if it has one;
 *  - icon: the maker's planet icon that flies in (Mars: their ムーフォー — them on their movie UFO);
 *  - palette: the brush colours of the frames, the trails and the wipe.
 * Everything else — lanes, the trio, the auto pick, the open detail, 「今日の収穫」 — is the same on every planet.
 */
export interface TripChapter {
  id: string;
  ja: string;
  loop: string;
  poster: string;
  /** light of this chapter on what flies (rim, glow) */
  rim: string;
  glow: string;
}
export interface TripPlanet {
  planet: HomePlanet;
  /**
   * client 2026-12-13 — how what you take is had:
   *  - 'harvest' (films, radio, anything long): kept into the trip's TRIP_SLOTS slots (Mars: a hangar of 8 ムーフォー),
   *    watched later; all full, the trip ends with 「今日の収穫」 and 〔まとめて観る〕;
   *  - 'instant' (a kororin, an art: had in a moment): it opens full size at once — ♡, 〔お気に入り〕 (a light keep,
   *    no slot), the maker's page; flicked away = いらない — then the trip goes on. No slots, no 今日の収穫.
   */
  mode: 'harvest' | 'instant';
  /** the slots' name (harvest): 「格納庫」 */
  slotName?: string;
  /** what flies in: 「ムーフォー」 */
  iconName: string;
  chapters: readonly TripChapter[];
  /** the climb clip from chapter i to i+1 (the reward between two chapters); none: a brush wipe */
  move?: (from: number, to: number) => string | null;
  icon: (w: HomeWork) => string;
  /**
   * who rides the icon when the icon is an empty one of their colour (Mars: an empty ムーフォー — their chibi, else their
   * face, sits on its seat); null: the icon already shows them (a painted one), or nobody to show
   */
  iconRider?: (w: HomeWork) => string | null;
  colour: (w: HomeWork) => string;
  /** brush colours: the frame, its shadow, the trail */
  ink: { frame: string; deep: string; trail: string; paper: string };
  /** the loops' playback rate */
  rate: number;
}

/**
 * Mars (client 2026-12-13, round 2): the trip's own key frames and loops (design/style-ac/tripq — painted in the AC look,
 * repainted twice, made into constant-speed loops); the ムーフォー are the chibi-on-a-little-movie-UFO (the cast painted,
 * a member: an empty ムーフォー of their colour with their chibi on the seat).
 */
export const TRIP_MARS_DIR = '/planets/mars-trip';
const MARS_TRIP_CHAPTERS: readonly TripChapter[] = [
  { id: 'canyon', ja: '峡谷', grade: 'low' },
  { id: 'mesa', ja: '台地の上', grade: 'mid' },
  { id: 'cloud', ja: '雲の上', grade: 'high' },
].map((c) => ({
  id: c.id,
  ja: c.ja,
  // until the trip's own constant-speed loops are made (waiting on the client's OK of the new key frames): the film mode's
  // loops, re-cut at one constant speed (tools/loopify.py)
  loop: `${TRIP_MARS_DIR}/loop-${c.id}.mp4`,
  poster: `${TRIP_MARS_DIR}/loop-${c.id}.webp`,
  rim: MARS_LOOP_GRADE[c.grade as 'low'].rim,
  glow: MARS_LOOP_GRADE[c.grade as 'low'].glow,
}));
const castOf = (w: HomeWork): string | null => {
  const u = marsRiderPicture(w.author.id, w);
  const m = /\/cast-([a-z]+)\.webp$/.exec(u);
  return m && m[1] in MARS_CAST_COLOURS ? m[1] : null;
};
/** a ムーフォー: the cast's painted one, else the empty one of their colour (their chibi rides it: iconRider) */
export function marsMufo(w: HomeWork): string {
  const cast = castOf(w);
  if (cast) return `${TRIP_MARS_DIR}/mufo/cast-${cast}.webp`;
  const c = marsColourOfWork(w.author.id, w);
  return `${TRIP_MARS_DIR}/mufo/empty-${MARS_COLOURS.includes(c) ? c : 'red'}.webp`;
}

export const TRIP_PLANETS: Partial<Record<HomePlanet, TripPlanet>> = {
  mars: {
    planet: 'mars',
    mode: 'harvest',
    slotName: '格納庫',
    iconName: 'ムーフォー',
    chapters: MARS_TRIP_CHAPTERS,
    // client 2026-12-13 (round 2): one constant speed — a new place comes by the ink bloom, never a climb at another speed
    icon: marsMufo,
    iconRider: (w) => (castOf(w) ? null : (w.author.chibi ?? w.author.pic ?? null)),
    colour: (w) => marsColourOfWork(w.author.id, w),
    ink: { frame: '#f2c879', deep: '#5a1a10', trail: '#ffb36b', paper: '#2a0d0a' },
    rate: 1,
  },
};

/** the empty disc of a colour (an icon not painted yet) */
export const tripFallbackIcon = (colour: string) => `${TRIP_MARS_DIR}/mufo/empty-${MARS_COLOURS.includes(colour) ? colour : 'red'}.webp`;

/** the trio's timing (ms): fly in from the horizon, arrive (the pick), the others pass; the detail's keep countdown */
export const TRIP_T = { approach: 3000, pass: 900, keepMs: 4000, firstDelay: 900, wipe: 1100 } as const;
export const TRIP_T_LESS = { approach: 1600, pass: 300, keepMs: 6000, firstDelay: 300, wipe: 300 } as const;

/** a lane → its x on the screen, as a fraction of the width from the centre */
export const laneX = (lane: TripLane, spread = 0.3) => TRIP_LANE_PLACE[lane] * spread;

/**
 * where one of the trio is at progress p (0 the horizon … 1 arrived): it comes from the vanishing point, grows, and
 * swings out to its lane; a little bob. x as a fraction of the width from the centre, y of the height from the top.
 */
export function trioAt(lane: TripLane, p: number, bob = 0): { x: number; y: number; s: number; o: number } {
  const e = 1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 2.2);
  const x = laneX(lane) * e;
  const y = 0.36 + 0.24 * e + Math.sin(bob) * 0.008 * e;
  const s = 0.12 + 0.88 * Math.pow(e, 1.4);
  const o = Math.min(1, p * 4);
  return { x, y, s, o };
}

/** the chapter after `picks` picks (TRIP_CHAPTER_PICKS a chapter), going round */
export const chapterOf = (picks: number, n: number) => (n <= 0 ? 0 : Math.floor(picks / TRIP_CHAPTER_PICKS) % n);

/** a real stored work (a uuid): only these are kept in Bluena or hidden on the server; the show's samples are not */
export const isStoredWork = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

/** the words read aloud when one is taken */
export function tripSpoken(w: HomeWork): string {
  const title = (w.title || w.text || '').trim();
  return title ? `「${title.slice(0, 40)}」。${w.author.name}さんの作品。` : `${w.author.name}さんの作品。`;
}

/**
 * client 2026-12-13 (round 2): the trip moves at ONE constant speed — no boost, no slowing, no speed choice. The loops are
 * made constant (design/style-ac/tripq/tools/loopify.py: measured optical flow evened out, the seam a crossfade, never a
 * pinned frame that eases) and played at the planet's `rate`; the near motes run at one speed too.
 */
export type TripPhaseName = 'load' | 'fly' | 'take' | 'open' | 'move' | 'full' | 'harvest' | 'empty';
/** the bank into a lane, at most this (degrees; the horizon stays level) */
export const TRIP_BANK_MAX = 5;
/** reduced motion: the loop a little slower, still steady */
export const tripRate = (base: number, less: boolean) => (less ? base * 0.7 : base);

/** the slots as small icons: filled count of TRIP_SLOTS (for the 8 marks drawn during the trip) */
export const slotMarks = (n: number, of: number) => Array.from({ length: of }, (_, i) => i < n);

/** instant's ♡: the work's own like (a Saturn / Jupiter post's ☆, else the planet post's) — the new state */
export async function likeWork(w: HomeWork, planet: HomePlanet, on: boolean): Promise<boolean> {
  if (!isStoredWork(w.id)) return on;
  const api = getApi();
  if (w.kind === 'saturn_post') return (await api.starSaturnPost(w.id, on)).starredByMe;
  if (w.kind === 'jupiter_post') return (await api.starJupiterPost(w.id, on)).starredByMe;
  if (w.kind === 'planet_post' && (planet === 'mercury' || planet === 'mars')) return (await api.starPlanetPost(planet, w.id, on)).starredByMe;
  return on;
}
