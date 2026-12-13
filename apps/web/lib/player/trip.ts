import { TRIP_CHAPTER_PICKS, TRIP_LANE_PLACE, type HomePlanet, type HomeWork, type TripLane } from '@obolo/shared';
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
export const TRIP_T = { approach: 3200, pass: 900, keepMs: 4500, firstDelay: 900, wipe: 1100 } as const;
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

/** the lanes picked on this device (the auto pick counts as the lane you stayed in) — read by the next trip's order */
const LANE_KEY = 'obolo.trip.lanes';
export function noteLane(lane: TripLane): Record<TripLane, number> {
  const blank: Record<TripLane, number> = { trend: 0, recommended: 0, fresh: 0 };
  try {
    const now = { ...blank, ...(JSON.parse(localStorage.getItem(LANE_KEY) ?? '{}') as Partial<Record<TripLane, number>>) };
    now[lane] += 1;
    localStorage.setItem(LANE_KEY, JSON.stringify(now));
    return now;
  } catch {
    return { ...blank, [lane]: 1 };
  }
}
