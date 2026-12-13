import { TRIP_CHAPTER_PICKS, TRIP_LANE_PLACE, type HomePlanet, type HomeWork, type TripLane } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { emptyDiscPicture, marsColourOfWork, marsRiderPicture } from './marsRoom';
import { MARS_LOOP_GRADE, MARS_LOOP_LEVELS, marsLoopMove } from './marsFilm';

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
  colour: (w: HomeWork) => string;
  /** brush colours: the frame, its shadow, the trail */
  ink: { frame: string; deep: string; trail: string; paper: string };
  /** the loops' playback rate */
  rate: number;
}

export const TRIP_PLANETS: Partial<Record<HomePlanet, TripPlanet>> = {
  mars: {
    planet: 'mars',
    mode: 'harvest',
    slotName: '格納庫',
    iconName: 'ムーフォー',
    chapters: MARS_LOOP_LEVELS.map((l) => ({ id: l.id, ja: l.ja, loop: l.loop, poster: l.poster, rim: MARS_LOOP_GRADE[l.id].rim, glow: MARS_LOOP_GRADE[l.id].glow })),
    move: (from, to) => (to === from + 1 ? (marsLoopMove(from, to)?.src ?? null) : null),
    icon: (w) => marsRiderPicture(w.author.id, w),
    colour: (w) => marsColourOfWork(w.author.id, w),
    ink: { frame: '#f2c879', deep: '#5a1a10', trail: '#ffb36b', paper: '#2a0d0a' },
    rate: 1.15,
  },
};

/** the empty disc of a colour (an icon not painted yet) */
export const tripFallbackIcon = (colour: string) => emptyDiscPicture(colour);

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
 * client 2026-12-13 — the trip's speed (a steady medium; the feel of speed comes from the near motes, the speed lines and
 * what passes, not the far loop):
 *  - a short boost as each trio comes close (anticipation), slow while the detail is open (focus), a boost on a new chapter;
 *  - every change eased over TRIP_EASE_S (never a jump); reduced motion: one slow steady speed, no boost.
 * The tester's speed (ゆったり / ふつう / はやい, or the slider) multiplies it all.
 */
export type TripPhaseName = 'load' | 'fly' | 'take' | 'open' | 'move' | 'full' | 'harvest' | 'empty';
export const TRIP_EASE_S = 0.65;
export function tripSpeedTarget(phase: TripPhaseName, flyP: number, less: boolean): number {
  if (less) return 0.8;
  if (phase === 'open' || phase === 'full' || phase === 'harvest' || phase === 'empty') return 0.55;
  if (phase === 'move') return 1.6;
  if (phase === 'fly' && flyP > 0.55) return 1.35; // the trio is close: lean in
  if (phase === 'take') return 1.2;
  return 1;
}
/** one step of the ease toward the target (time constant TRIP_EASE_S / 3: about there in TRIP_EASE_S) */
export function easeSpeed(cur: number, target: number, dtS: number): number {
  const k = 1 - Math.exp(-dtS / (TRIP_EASE_S / 3));
  return cur + (target - cur) * k;
}
/** the far loop moves only a little with the rhythm (a steady background); the near layer takes all of it */
export const farRate = (base: number, spd: number) => Math.max(0.5, Math.min(2, base * (1 + (spd - 1) * 0.3)));
/** the bank into a lane, at most this (degrees; the horizon stays level) */
export const TRIP_BANK_MAX = 6;

export const TRIP_SPEEDS = [
  { id: 'slow', ja: 'ゆったり', v: 0.75 },
  { id: 'normal', ja: 'ふつう', v: 1 },
  { id: 'fast', ja: 'はやい', v: 1.35 },
] as const;
const SPEED_KEY = 'obolo.trip.speed';
export const TRIP_SPEED_EVENT = 'obolo:trip-speed';
/** the tester's speed (0.5–1.8; ふつう 1 when unset or unreadable) */
export function readTripSpeed(): number {
  try {
    const v = Number(localStorage.getItem(SPEED_KEY));
    return Number.isFinite(v) && v >= 0.5 && v <= 1.8 ? v : 1;
  } catch {
    return 1;
  }
}
export function setTripSpeed(v: number): void {
  const c = Math.max(0.5, Math.min(1.8, Math.round(v * 100) / 100));
  try {
    localStorage.setItem(SPEED_KEY, String(c));
  } catch {
    /* blocked storage: this visit only */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(TRIP_SPEED_EVENT, { detail: c }));
}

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
