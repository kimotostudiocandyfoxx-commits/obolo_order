/**
 * Mercury's ショー (client 2026-12-07): two ways to enjoy everyone's songs on the night sea, built only from what each
 * member already has (their home mini, their song) and shared art (the harbour, the sea, three island bases, the
 * lighthouse — public/planets/mercury/show).
 *
 *  - 船のパレード: a night harbour where the DJ boats sail in one by one, each song in full, the next boat coming in
 *    over a crossfade near its end.
 *  - 島めぐり: you sail your own boat over a sea map; the islands are the members; coming near one plays its hook (the
 *    chorus, found in lib/player/mercuryHook) louder the nearer you are; docking opens their island.
 *
 * Everything here is pure (tested in mercuryShow.test.ts); the screen is components/player/MercuryShow.tsx.
 */
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';

export type MercuryShowMode = 'parade' | 'hop';

export const MERCURY_SHOW_MODES: readonly { id: MercuryShowMode; label: string; sub: string; blurb: string }[] = [
  { id: 'parade', label: '船のパレード', sub: '見て楽しむ', blurb: '夜の港に、DJの船がひとつずつ入ってくる。曲はまるごと、つぎの船へなめらかにつながるよ' },
  { id: 'hop', label: '島めぐり', sub: '動かして遊ぶ', blurb: 'じぶんの船で海をめぐろう。島に近づくとサビが聞こえて、着いたらその島へ' },
];

export const SHOW_DIR = '/planets/mercury/show';
export const SHOW_PIC = {
  harbour: `${SHOW_DIR}/harbour.webp`,
  harbourWide: `${SHOW_DIR}/harbour-wide.webp`,
  sea: `${SHOW_DIR}/sea.webp`,
  isle: { a: `${SHOW_DIR}/isle-a.webp`, b: `${SHOW_DIR}/isle-b.webp`, c: `${SHOW_DIR}/isle-c.webp` },
  lighthouse: `${SHOW_DIR}/lighthouse.webp`,
} as const;

/** a work that is a song (not a picture post) */
export const isSongWork = (w: Pick<HomeWork, 'url'>) => !!w.url && !/\.(webp|png|jpe?g|gif)(\?|$)/i.test(w.url);

export interface ShowSong {
  person: HomePerson;
  work: HomeWork;
}

/** the people with a song, each with their newest song, in the home's order (the own boat never sails in the parade) */
export function showSongs(people: readonly HomePerson[]): ShowSong[] {
  const out: ShowSong[] = [];
  const seen = new Set<string>();
  for (const p of people) {
    if (p.rel === 'own' || seen.has(p.id)) continue;
    const w = p.works.find(isSongWork);
    if (!w) continue;
    seen.add(p.id);
    out.push({ person: p, work: w });
  }
  return out;
}

// ── 船のパレード ───────────────────────────────────────────────────────────────────────────────────────────────────

/** how long two songs overlap when the next boat comes in */
export const CROSSFADE_S = 8;
/** how long the boat takes to sail in from the side to the middle of the harbour */
export const SAIL_IN_S = 6;
/** the title card stays this long after a boat arrives */
export const TITLE_S = 5.5;

/**
 * when (seconds into the song) the next boat starts coming in and the songs cross: CROSSFADE_S before the end; a short
 * song (or an unknown length) never crosses before half of it has played
 */
export function crossAt(seconds: number | null | undefined): number | null {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.max(seconds * 0.5, seconds - CROSSFADE_S);
}

/** the parade's next / previous index (wraps: the parade goes round) */
export const paradeStep = (i: number, d: number, n: number) => (n <= 0 ? 0 : (((i + d) % n) + n) % n);

/**
 * where a parade boat is (0 = off the left edge, 1 = in the middle, 2 = off the right edge) for `t` seconds since it
 * started sailing in, and leaving `out` seconds ago (null: not leaving): an ease-out arrival and an ease-in departure
 */
export function paradeBoatAt(t: number, out: number | null): number {
  const inP = Math.min(1, Math.max(0, t / SAIL_IN_S));
  const arrive = 1 - Math.pow(1 - inP, 3);
  if (out == null) return arrive;
  const o = Math.min(1, Math.max(0, out / SAIL_IN_S));
  return arrive + o * o;
}

// ── 島めぐり ───────────────────────────────────────────────────────────────────────────────────────────────────────

export type IsleBase = 'a' | 'b' | 'c';

/** world units: an island picture is ISLE_SIZE across, a boat about BOAT_SIZE */
export const ISLE_SIZE = 520;
export const BOAT_SIZE = 150;
/** the hook is full this near an island's centre, silent beyond HOOK_FAR */
export const HOOK_NEAR = 300;
export const HOOK_FAR = 980;
/** docking: this near the pier and this slow, for DOCK_S seconds */
export const DOCK_NEAR = 210;
export const DOCK_SLOW = 70;
export const DOCK_S = 1.1;

/** where each island base's pier ends (fractions of the picture, measured on the cut-outs), where the member's boat is moored */
export const PIER_END: Readonly<Record<IsleBase, { x: number; y: number }>> = {
  a: { x: 0.97, y: 0.87 },
  b: { x: 0.06, y: 0.84 },
  c: { x: 0.64, y: 0.99 },
};

export interface ShowIsle {
  id: string;
  name: string;
  base: IsleBase;
  x: number;
  y: number;
  /** the moored boat's place in the world */
  dock: { x: number; y: number };
  /** the moored boat faces left (a pier to the left) */
  flip: boolean;
}

/** a small stable hash of a string (FNV-1a) */
export function hashOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** each member keeps the same island base wherever they appear */
export const isleBaseOf = (personId: string): IsleBase => (['a', 'b', 'c'] as const)[hashOf(personId) % 3];

/** the spacing of the islands on their golden-angle spiral */
export const ISLE_SPACING = 640;
/** the lighthouse stands here (the boat starts just south of it) */
export const LIGHTHOUSE = { x: 0, y: -60 };

/**
 * the islands laid out on a golden-angle spiral around the lighthouse (sunflower seeds: evenly spread for any number,
 * always the same place for the same order), each with a small jitter from its id so the sea does not look gridded
 */
export function layIsles(people: readonly { id: string; name: string }[]): ShowIsle[] {
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  return people.map((p, i) => {
    const h = hashOf(p.id);
    const r = ISLE_SPACING * Math.sqrt(i + 1.2);
    const a = i * GOLDEN + 0.6;
    const jx = (((h & 0xff) / 255) - 0.5) * 60;
    const jy = ((((h >> 8) & 0xff) / 255) - 0.5) * 60;
    const x = Math.round(Math.cos(a) * r + jx);
    const y = Math.round(Math.sin(a) * r + jy);
    const base = isleBaseOf(p.id);
    const pe = PIER_END[base];
    return {
      id: p.id,
      name: p.name,
      base,
      x,
      y,
      dock: { x: Math.round(x + (pe.x - 0.5) * ISLE_SIZE), y: Math.round(y + (pe.y - 0.5) * ISLE_SIZE) },
      flip: pe.x < 0.5,
    };
  });
}

/** how far the sea reaches: a little beyond the farthest island (the boat is turned back softly there) */
export function seaRadius(isles: readonly ShowIsle[]): number {
  return Math.max(1100, ...isles.map((s) => Math.hypot(s.x, s.y) + ISLE_SIZE));
}

const smooth = (x: number) => x * x * (3 - 2 * x);

/** the hook's loudness at a distance from an island's centre: 1 near, 0 far, smooth in between */
export function hookGain(dist: number): number {
  if (dist <= HOOK_NEAR) return 1;
  if (dist >= HOOK_FAR) return 0;
  return 1 - smooth((dist - HOOK_NEAR) / (HOOK_FAR - HOOK_NEAR));
}

/** the nearest island and how far it is (null with no islands) */
export function nearestIsle(x: number, y: number, isles: readonly ShowIsle[]): { isle: ShowIsle; dist: number } | null {
  let best: { isle: ShowIsle; dist: number } | null = null;
  for (const s of isles) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (!best || d < best.dist) best = { isle: s, dist: d };
  }
  return best;
}

export interface Boat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** facing right (true) or left: the mini is drawn mirrored by the way it goes */
  right: boolean;
}

export const BOAT_ACCEL = 900;
export const BOAT_MAX = 420;
/** the water's drag (per second, exponential) */
export const BOAT_DRAG = 1.6;

/** the gentle currents: a slow swirling field (world units per second) */
export function currentAt(x: number, y: number, t: number): { x: number; y: number } {
  return {
    x: Math.sin(y / 700 + t * 0.12) * 14 + Math.cos(x / 1100 - t * 0.07) * 6,
    y: Math.cos(x / 800 - t * 0.1) * 10,
  };
}

/**
 * one step of the boat: `ax`/`ay` the steering (−1…1 each: drag, keys or tilt), the drift of the current, the water's
 * drag, a top speed, and a soft push back at the sea's edge
 */
export function stepBoat(b: Boat, ax: number, ay: number, dt: number, t: number, radius: number): Boat {
  const k = Math.hypot(ax, ay);
  const sx = k > 1 ? ax / k : ax;
  const sy = k > 1 ? ay / k : ay;
  let vx = b.vx + sx * BOAT_ACCEL * dt;
  let vy = b.vy + sy * BOAT_ACCEL * dt;
  const drag = Math.exp(-BOAT_DRAG * dt);
  vx *= drag;
  vy *= drag;
  const sp = Math.hypot(vx, vy);
  if (sp > BOAT_MAX) {
    vx *= BOAT_MAX / sp;
    vy *= BOAT_MAX / sp;
  }
  const c = currentAt(b.x, b.y, t);
  let x = b.x + (vx + c.x) * dt;
  let y = b.y + (vy + c.y) * dt;
  const r = Math.hypot(x, y);
  if (r > radius) {
    const back = (r - radius) * Math.min(1, dt * 4);
    x -= (x / r) * back;
    y -= (y / r) * back;
    vx *= 0.9;
    vy *= 0.9;
  }
  const right = Math.abs(vx) > 12 ? vx > 0 : b.right;
  return { x, y, vx, vy, right };
}

/** the land of an island: the boat sails around it, never through (a circle a little smaller than the picture) */
export const ISLE_LAND = 0.42;

/** pushes the boat out of any island's land, taking away the part of its speed that goes into it */
export function keepOffIsles(b: Boat, isles: readonly Pick<ShowIsle, 'x' | 'y'>[]): Boat {
  let { x, y, vx, vy } = b;
  const R = ISLE_SIZE * ISLE_LAND;
  for (const s of isles) {
    const dx = x - s.x;
    const dy = y - s.y;
    const d = Math.hypot(dx, dy);
    if (d >= R) continue;
    const nx = d > 1e-6 ? dx / d : 0;
    const ny = d > 1e-6 ? dy / d : 1;
    x = s.x + nx * R;
    y = s.y + ny * R;
    const into = vx * nx + vy * ny;
    if (into < 0) {
      vx -= into * nx;
      vy -= into * ny;
    }
  }
  return { ...b, x, y, vx, vy };
}

/** the steering from a drag: towards the finger (screen px from the boat), full at `full` px, nothing inside `dead` */
export function dragSteer(dx: number, dy: number, full = 140, dead = 14): { x: number; y: number } {
  const d = Math.hypot(dx, dy);
  if (d < dead) return { x: 0, y: 0 };
  const k = Math.min(1, (d - dead) / (full - dead)) / d;
  return { x: dx * k, y: dy * k };
}

/** docking: the time near and slow so far (seconds) after one more step; a boat that moves on starts again */
export function dockTimer(prev: number, distToDock: number, speed: number, dt: number): number {
  return distToDock <= DOCK_NEAR && speed <= DOCK_SLOW ? prev + dt : 0;
}

// ── あとで聞く (per viewer, on this device) ──────────────────────────────────────────────────────────────────────────

export const LATER_KEY = 'obolo.mercury.later';

export function loadLater(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(LATER_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 200) : [];
  } catch {
    return [];
  }
}

/** add or remove a work; returns the new list (kept even if it cannot be stored) */
export function toggleLater(list: readonly string[], workId: string): string[] {
  const next = list.includes(workId) ? list.filter((x) => x !== workId) : [workId, ...list].slice(0, 200);
  try {
    localStorage.setItem(LATER_KEY, JSON.stringify(next));
  } catch {
    /* private mode: kept for this visit */
  }
  return next;
}
