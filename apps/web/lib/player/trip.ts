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
  /**
   * round 3: the road's end measured on the film itself (the focus of expansion of its motion, smoothed), as
   * [seconds, x, y] in fractions of the film — the trio, the speed strokes and the hologram's place follow it
   */
  vp?: readonly (readonly [number, number, number])[];
  /** round 3: the film is played once and the ride ends at its end (the plaza); else it loops */
  once?: boolean;
  /** its last frame (the plaza): behind 今日の収穫 */
  end?: string;
}
/** the road's end of the film at time t ([x, y] fractions of the film) */
export function courseVpAt(c: TripCourse, t: number): [number, number] {
  const v = c.vp;
  if (v?.length) {
    if (t <= v[0][0]) return [v[0][1], v[0][2]];
    for (let i = 1; i < v.length; i++) {
      if (t <= v[i][0]) {
        const k = (t - v[i - 1][0]) / Math.max(1e-6, v[i][0] - v[i - 1][0]);
        return [v[i - 1][1] + (v[i][1] - v[i - 1][1]) * k, v[i - 1][2] + (v[i][2] - v[i - 1][2]) * k];
      }
    }
    const l = v[v.length - 1];
    return [l[1], l[2]];
  }
  const sg = c.segs[courseSegAt(c, t)];
  return [0.5, sg.vy ? sg.vy[0] + (sg.vy[1] - sg.vy[0]) * courseSegFrac(c, t) : TRIP_VANISH_Y];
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
 * the film's marks (seconds). Round 3 (client 2026-12-14: 「動画と動画をつなぎ合わせてるから速さが変わる」): ONE
 * continuous Seedance 2.5 shot of 30 s (first frame pinned only, a short plain prompt), upscaled to 1080p, its slow first
 * second and its standstill at the plaza trimmed (26.5 s): the red outskirts at dusk → the neon city at night → the plaza
 * and its tower of light, where the ride ends. No joins: the speed never jumps (design/style-ac/mars-trip/rounds3.md).
 * `vp`: the road's end measured on the film (focus of expansion, 5 s median), x held at the centre (the road is straight).
 */
const MARS_COURSE_MARKS = {
  duration: 26.5,
  arrive: 23.8,
  aspect: 9 / 16,
  at: [0, 7, 11, 22],
  vy: [[0.54, 0.575], [0.575, 0.582], [0.582, 0.565], [0.565, 0.577]],
  light: [0, 3, 5, 7],
  vp: [[0, 0.5, 0.539], [2, 0.5, 0.552], [4, 0.5, 0.57], [6, 0.5, 0.575], [8, 0.5, 0.582], [10, 0.5, 0.582], [12, 0.5, 0.576], [14, 0.5, 0.568], [16, 0.5, 0.569], [18, 0.5, 0.569], [20, 0.5, 0.573], [22, 0.5, 0.565], [24, 0.5, 0.567], [26.5, 0.5, 0.577]],
} as const;
/**
 * the course film's version (client 2026-12-14: 「ところどころ古いかも」): the files keep their names, so a phone that held the
 * round-2 film could play it again from its cache — a new film here gets a new value (round 3: one Seedance road)
 */
export const MARS_COURSE_V = 'r3-20261214';
const courseFile = (f: string) => `${TRIP_MARS_DIR}/course/${f}?v=${MARS_COURSE_V}`;

export const MARS_COURSE: TripCourse = {
  film: courseFile('course.mp4'),
  hls: courseFile('course.m3u8'),
  poster: courseFile('course.webp'),
  duration: MARS_COURSE_MARKS.duration,
  arrive: MARS_COURSE_MARKS.arrive,
  aspect: MARS_COURSE_MARKS.aspect,
  segs: MARS_COURSE_MARKS.at.map((at, i) => ({ ...MARS_COURSE_LIGHT[MARS_COURSE_MARKS.light[i]], at, vy: MARS_COURSE_MARKS.vy[i] })),
  vp: MARS_COURSE_MARKS.vp,
  once: true,
  end: courseFile('course-end.webp'),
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

/**
 * round 3 (client 2026-12-14, played on an iPad: 「UFOが上から降りてくる」「ホログラムが上すぎる」): everything is placed in
 * SCREEN pixels from where the film really is on this screen. The film (portrait) fills the height and is cropped by
 * object-cover, so on a wide screen (iPad) it is drawn taller than the screen and its road's end sits lower than its own
 * fraction says. `filmFrame` is the drawn film's box; `filmToScreen` maps a point of the film (fractions) onto the screen.
 */
export interface FilmFrame {
  /** the drawn film's left/top edge and size on the screen (px), before the lane pan */
  left: number;
  top: number;
  w: number;
  h: number;
}
/** the camera's zoom over the film (room for the lane pan on every screen, also where the film is no wider than it) */
export const TRIP_ZOOM = 1.1;
export function filmFrame(box: { w: number; h: number }, aspect: number, zoom = TRIP_ZOOM): FilmFrame {
  // the window: the full height, at least the full width (object-cover of the film inside it), then the zoom about the centre
  const winW = Math.max(box.h * aspect, box.w);
  const drawnH = Math.max(box.h, winW / aspect);
  const w = winW * zoom;
  const h = drawnH * zoom;
  return { left: (box.w - w) / 2, top: (box.h - h) / 2, w, h };
}
export const filmToScreen = (f: FilmFrame, fx: number, fy: number, panPx = 0) => ({ x: f.left + fx * f.w + panPx, y: f.top + fy * f.h });
/** how far the camera slides for one lane (px): a little, never past the film's edge */
export function lanePanPx(box: { w: number; h: number }, f: FilmFrame) {
  const room = Math.max(0, (f.w - box.w) / 2);
  return Math.min(room * 0.8, box.w * 0.06);
}
/** the lanes' spread on the screen at the arrival (px from the centre): wide on a phone, held in on a big screen */
export const laneSpreadPx = (boxW: number) => Math.min(boxW * 0.3, 230);
/**
 * round 3: one of the trio at progress p (0 the road's end … 1 arrived), in screen px. It comes head-on from the vanishing
 * point `vp` (where the film's road ends on this screen, panned with the camera) to its arrival point, which lies BELOW the
 * road's end and above you (so it flies down the road toward you, never down out of the sky). Depth falls at one speed,
 * so it is small and slow far off and rushes in as it nears; x and y move with the same 1/z as its size — the straight line
 * from the vanishing point to the arrival is the lane line in perspective. `trail`: the direction back to the road's end
 * (degrees from straight up), for its painted trail.
 */
export function trioPath(lane: TripLane, p: number, vp: { x: number; y: number }, box: { w: number; h: number }, meTop: number, bob = 0) {
  const q = Math.max(0, Math.min(1, p));
  const z = TRIP_FAR + (1 - TRIP_FAR) * q;
  const s = 1 / z;
  const k = (s - 1 / TRIP_FAR) / (1 - 1 / TRIP_FAR);
  const ax = box.w / 2 + TRIP_LANE_PLACE[lane] * laneSpreadPx(box.w);
  const ay = trioArriveY(vp.y, meTop);
  const x = vp.x + (ax - vp.x) * k;
  const y = vp.y + (ay - vp.y) * k + Math.sin(bob) * 3 * k;
  // 0° = straight up; the trail streams back toward the road's end
  const trail = (Math.atan2(vp.x - x, y - vp.y) * 180) / Math.PI;
  return { x, y, s, o: Math.min(1, q * 5), trail: Number.isFinite(trail) ? trail : 0 };
}
/** where the trio arrive: below the road's end, a little above you (px) */
export const trioArriveY = (vpY: number, meMid: number) => vpY + Math.max(36, (meMid - vpY) * 0.5);
/**
 * round 3: the hologram's place (px from the top) — in the sky between the top bar and the road's end, a little above the
 * middle of that band, so it never covers the road, the trio or you (an iPad's band is tall: it no longer sits at the top)
 */
export function panelTop(vpY: number, panelH: number, topBar: number) {
  const bandTop = topBar + 8;
  const bandBottom = vpY - 28;
  const free = bandBottom - bandTop - panelH;
  if (free <= 0) return bandTop;
  return Math.round(bandTop + free * 0.42);
}
/**
 * round 3 (client 2026-12-14: 「次々心地いいタイミングで」): the trio come at one even beat — a new trio sets off
 * TRIP_GAP_MS after the last one arrived, whether or not you chose; the hologram of the last one holds until the next
 * arrives (fading over its last stretch) unless you choose first. A touch on the hologram or an open cut-in holds the beat.
 */
export const TRIP_GAP_MS = 2600;
export const tripBeatMs = (approach: number) => approach + TRIP_GAP_MS;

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
export type TripPhaseName = 'load' | 'fly' | 'take' | 'cruise' | 'move' | 'full' | 'harvest' | 'empty';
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
