import { TRIP_CHAPTER_PICKS, TRIP_LANE_PLACE, type HomePlanet, type HomeWork, type TripLane } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { GACHA_PALETTE, MARS_COLOURS } from '@obolo/shared';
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
/**
 * client 2026-12-13 (neon course): one long flight instead of chapter loops. Polish round 2: ONE film — the whole course
 * joined frame-exactly offline, evened to one constant speed in the export and looped seamlessly (its end flows into its
 * start), played as a single file (design/style-ac/trip/tools/course_build.py). No clip swaps, no paint-over, no speed
 * tricks at runtime. Its stretches are only marks on its timeline: the light on what flies, the neon, the road's end.
 */
export interface TripCourseSeg {
  /** where this stretch starts in the film (seconds) */
  at: number;
  /** the light of this stretch on what flies (rim, glow) and its neon (signs passing at the sides) */
  rim: string;
  glow: string;
  neon: readonly string[];
  /** after dark: stars, stronger neon */
  night?: boolean;
  /** where the road meets the sky at the stretch's start and end (fraction of the height; the flight tilts a little) */
  vy?: readonly [number, number];
}
export interface TripCourse {
  /** the film (faststart MP4, looped) and its first frame */
  film: string;
  /** the same film as HLS (1080p and 720p renditions), tried first where the browser plays HLS itself; else `film` */
  hls?: string;
  poster: string;
  /** its length (seconds) and when the plaza is reached (the arrival's light) */
  duration: number;
  arrive: number;
  /** the film's width / height (the window fills the height and slides a little for a lane) */
  aspect: number;
  segs: readonly TripCourseSeg[];
}
/** the stretch at film time t */
export const courseSegAt = (c: { segs: readonly { at: number }[] }, t: number): number => {
  let i = 0;
  while (i + 1 < c.segs.length && c.segs[i + 1].at <= t) i++;
  return i;
};
/** how far through its stretch film time t is (0…1) */
export const courseSegFrac = (c: { segs: readonly { at: number }[]; duration: number }, t: number): number => {
  const i = courseSegAt(c, t);
  const a = c.segs[i].at;
  const b = i + 1 < c.segs.length ? c.segs[i + 1].at : c.duration;
  return b > a ? Math.max(0, Math.min(1, (t - a) / (b - a))) : 0;
};
export interface TripPlanet {
  planet: HomePlanet;
  /** the neon course (Mars): when set, it replaces the chapter loops */
  course?: TripCourse;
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
  /**
   * client 2026-12-13 (ムーフォー (d)): the icon as a real 3D UFO (glb) with a glass dome, the member's own 2D chibi
   * sitting inside; chibi null → the flat icon is used for that one. tint: their colour on the body.
   */
  dome?: { glb: string; chibi: (w: HomeWork) => string | null; tint: (w: HomeWork) => string | null };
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
/**
 * Mars' neon course (client 2026-12-13; polish round 2: one film): the red-earth outskirts at dusk to the plaza at night —
 * 8 stretches of one flight (n0 → n8, the night corridor repainted open to the road's end), joined and evened offline
 * (design/style-ac/trip/tools/course_build.py writes the marks below: course/course.json).
 */
const NEON = { magenta: '#ff4fd8', cyan: '#4fe8ff', gold: '#ffc46b', violet: '#a56bff' } as const;
const MARS_COURSE_LIGHT: readonly Omit<TripCourseSeg, 'at' | 'vy'>[] = [
  { rim: '#ffb46b', glow: '#ff9a4c', neon: [NEON.cyan, NEON.magenta] },
  { rim: '#ffc46b', glow: '#ff7a6c', neon: [NEON.magenta, NEON.cyan, NEON.gold] },
  { rim: '#ffc46b', glow: '#e86cff', neon: [NEON.cyan, NEON.magenta, NEON.gold] },
  { rim: '#ffd08a', glow: '#b06cff', neon: [NEON.magenta, NEON.cyan, NEON.violet] },
  { rim: '#9fe8ff', glow: '#6c7cff', neon: [NEON.cyan, NEON.magenta, NEON.violet], night: true },
  { rim: '#b8f0ff', glow: '#7c6cff', neon: [NEON.cyan, NEON.magenta, NEON.gold], night: true },
  { rim: '#ffe6a6', glow: '#ff6ce0', neon: [NEON.gold, NEON.magenta, NEON.cyan], night: true },
  { rim: '#ffe6a6', glow: '#ffc46b', neon: [NEON.gold, NEON.magenta, NEON.cyan], night: true },
];
/**
 * the film's marks (seconds): each stretch's start, the road's end at its start and end, and which light it has.
 * Plan A (client 2026-12-13): the portrait course — 8 Seedance stretches n0 → n8, each upscaled to 1080p, joined
 * frame-exactly at one constant speed (course_build.py MASTER=1 writes these numbers to course.json); no dissolve at
 * the night turn, only the plaza flowing back into the outskirts for the loop.
 */
const MARS_COURSE_MARKS = {
  duration: 60.458,
  arrive: 59,
  aspect: 9 / 16,
  at: [0, 2.792, 14.708, 22.875, 32.75, 38.125, 45.167, 58.167],
  vy: [[0.58, 0.55], [0.55, 0.57], [0.57, 0.6], [0.6, 0.62], [0.62, 0.66], [0.66, 0.72], [0.72, 0.66], [0.66, 0.6]],
  light: [0, 1, 2, 3, 4, 5, 6, 7],
} as const;
export const MARS_COURSE: TripCourse = {
  film: `${TRIP_MARS_DIR}/course/course.mp4`,
  hls: `${TRIP_MARS_DIR}/course/course.m3u8`,
  poster: `${TRIP_MARS_DIR}/course/course.webp`,
  duration: MARS_COURSE_MARKS.duration,
  arrive: MARS_COURSE_MARKS.arrive,
  aspect: MARS_COURSE_MARKS.aspect,
  segs: MARS_COURSE_MARKS.at.map((at, i) => ({ ...MARS_COURSE_LIGHT[MARS_COURSE_MARKS.light[i]], at, vy: MARS_COURSE_MARKS.vy[i] })),
};

/**
 * where a trip starts on the course: a hangar already holding n of TRIP_SLOTS starts that far along, so the last pick
 * comes about when the plaza does (8 picks ≈ 60 s ≈ the 6 clips)
 */
export const courseStart = (kept: number, segs: number, slots = 8) => Math.max(0, Math.min(segs - 1, Math.floor((kept * segs) / slots)));
/** the first trio comes only once the flight is visibly under way (client 2026-12-13: not before the course moves) */
export const TRIP_FIRST_AFTER_MOVING_MS = 2600;

const colourHex = (id: string): string | null => GACHA_PALETTE.find((c) => c.id === id)?.hex ?? null;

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
    course: MARS_COURSE,
    // client 2026-12-13 (round 2): one constant speed — a new place comes by the ink bloom, never a climb at another speed
    icon: marsMufo,
    iconRider: (w) => (castOf(w) ? null : (w.author.chibi ?? w.author.pic ?? null)),
    dome: {
      glb: `${TRIP_MARS_DIR}/mufo/dome-ufo.glb`,
      // a cut-out chibi only (a square face photo would show its square behind the glass)
      chibi: (w) => {
        const cast = castOf(w);
        return cast ? `/planets/sample/chibi-${cast}.webp` : (w.author.chibi ?? null);
      },
      tint: (w) => colourHex(marsColourOfWork(w.author.id, w)),
    },
    colour: (w) => marsColourOfWork(w.author.id, w),
    ink: { frame: '#f2c879', deep: '#5a1a10', trail: '#ffb36b', paper: '#2a0d0a' },
    rate: 1,
  },
};

/** the empty disc of a colour (an icon not painted yet) */
export const tripFallbackIcon = (colour: string) => `${TRIP_MARS_DIR}/mufo/empty-${MARS_COLOURS.includes(colour) ? colour : 'red'}.webp`;

/** the trio's timing (ms): fly in from the horizon, arrive (the pick), the others pass; the detail's keep countdown */
export const TRIP_T = { approach: 3000, pass: 900, keepMs: 3200, fadeMs: 4000, firstDelay: 900, wipe: 1100 } as const;
export const TRIP_T_LESS = { approach: 1600, pass: 300, keepMs: 6000, fadeMs: 1500, firstDelay: 300, wipe: 300 } as const;

/** a lane → its x on the screen, as a fraction of the width from the centre */
export const laneX = (lane: TripLane, spread = 0.3) => TRIP_LANE_PLACE[lane] * spread;

/**
 * where one of the trio is at progress p (0 the horizon … 1 arrived). Client 2026-12-13 (round 2 of the polish): it comes
 * head-on from the FAR END of the road, along the road's own perspective — the depth falls at one speed, so it is a dot at
 * the vanishing point (vx, vy), slow and small far off, and rushes in as it nears, sliding out along its lane line exactly
 * as the painted road does (x and y move with the same 1/z as its size). x as a fraction of the width from the centre,
 * y of the height from the top; a little bob that grows as it nears.
 */
export const TRIP_VANISH_Y = 0.32;
const TRIP_FAR = 7; // the depth it starts at, in arrival distances (its first size is 1/TRIP_FAR)
const TRIP_NEAR_Y = 0.6;
export function trioAt(lane: TripLane, p: number, bob = 0, vy = TRIP_VANISH_Y, vx = 0): { x: number; y: number; s: number; o: number } {
  const q = Math.max(0, Math.min(1, p));
  const z = TRIP_FAR + (1 - TRIP_FAR) * q;
  const s = 1 / z;
  const k = (s - 1 / TRIP_FAR) / (1 - 1 / TRIP_FAR); // 0 at the vanishing point … 1 arrived, along the perspective
  const x = vx * (1 - k) + laneX(lane) * k;
  const y = vy + (TRIP_NEAR_Y - vy) * k + Math.sin(bob) * 0.008 * k;
  const o = Math.min(1, q * 5);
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
