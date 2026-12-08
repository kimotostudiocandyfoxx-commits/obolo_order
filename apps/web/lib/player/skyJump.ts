import type { ContinentView, HomePlanet, HomeWork, PlanetHomeView } from '@obolo/shared';
import { peopleOf, type HomePerson } from '@/lib/planetTemplate/people';

/**
 * 上空ジャンプ (client 2026-12-08): from inside every 動かして遊ぶ ride, the same cloud button (top right) lifts you into the
 * sky in that planet's own way — Saturn's kart leaps off a ramp that rises from the track, Mercury's boat grows magic wings
 * over a magic circle, Jupiter's plane climbs through the clouds, Mars's UFO shoots up a light pillar, Venus's board rides a
 * huge wave up, Neptune's submarine is blown high by a whale's spout, Pluto's sled flies off a ski jump into the aurora,
 * Uranus's balloons grow and lift you. In the sky your shadow (a ring on the ground) moves over the planet's places (the sky
 * view's continents); you choose one, come down onto it, and the ride carries on there with its people's works first.
 * Pure (skyJump.test.ts); the drawing is components/player/stage/SkyJump.tsx.
 */

export type SkyJumpPhase = 'idle' | 'lift' | 'sky' | 'land' | 'back';

/** seconds: the lift-off (the planet's own), the coming down (onto the chosen place), going back without landing */
export const SKY_JUMP = { lift: 2.6, cover: 1.9, land: 2.1, back: 1.1, calmLift: 0.7, calmLand: 0.7 } as const;

/** how long a phase lasts (reduced motion: a short fade) */
export function phaseLength(p: SkyJumpPhase, calm = false): number {
  if (p === 'lift') return calm ? SKY_JUMP.calmLift : SKY_JUMP.lift;
  if (p === 'land') return calm ? SKY_JUMP.calmLand : SKY_JUMP.land;
  if (p === 'back') return calm ? SKY_JUMP.calmLand : SKY_JUMP.back;
  return Infinity;
}

/** the phase after `p` once it has run its length ('sky' waits for a choice; 'land' / 'back' end the jump) */
export function phaseAfter(p: SkyJumpPhase): SkyJumpPhase {
  if (p === 'lift') return 'sky';
  if (p === 'land' || p === 'back') return 'idle';
  return p;
}

/** the moment in the lift-off the ride underneath is fully covered (it may be swapped from then on) */
export const coveredAt = (calm = false) => (calm ? SKY_JUMP.calmLift * 0.6 : SKY_JUMP.cover);

/** each planet's lift-off and its words */
export interface LiftSpec {
  /** the vehicle (the home's 左奥 picture) */
  ride: string;
  /** what lifts it (the drawing's own scene) */
  kind: 'ramp' | 'wings' | 'climb' | 'pillar' | 'wave' | 'spout' | 'skijump' | 'balloons';
  /** the line while it lifts off */
  line: string;
  /** the sky's tint (top, bottom) and the glow */
  sky: [string, string];
  glow: string;
  /** where the vehicle sits on screen at the start (fractions) and its width (fraction of the short side) */
  at: [number, number];
  size: number;
}

export const LIFT: Record<HomePlanet, LiftSpec> = {
  saturn: { ride: '/planets/home-objects/saturn-ride.webp', kind: 'ramp', line: 'ジャンプ台だ！', sky: ['#b9a6f2', '#ffd6ec'], glow: '#ffe7a8', at: [0.5, 0.82], size: 0.42 },
  mercury: { ride: '/planets/home-objects/mercury-ride.webp', kind: 'wings', line: '魔法の羽で、空へ！', sky: ['#0b1b4d', '#3a6fd1'], glow: '#7ff3ff', at: [0.45, 0.58], size: 0.4 },
  jupiter: { ride: '/planets/home-objects/jupiter-ride.webp', kind: 'climb', line: '雲の上まで、上昇！', sky: ['#6fb2ff', '#fff1c9'], glow: '#fff3b0', at: [0.36, 0.6], size: 0.46 },
  mars: { ride: '/planets/home-objects/mars-ride.webp', kind: 'pillar', line: '光の柱で、上空へ！', sky: ['#190a2e', '#c2386b'], glow: '#ff7ad9', at: [0.5, 0.8], size: 0.46 },
  venus: { ride: '/planets/home-objects/venus-ride.webp', kind: 'wave', line: 'でっかい波に乗って、空へ！', sky: ['#f7a8b8', '#ffe1b3'], glow: '#fff0c4', at: [0.5, 0.82], size: 0.44 },
  neptune: { ride: '/planets/home-objects/neptune-ride.webp', kind: 'spout', line: 'クジラの潮吹きで、空高く！', sky: ['#0a2a52', '#2fb5c9'], glow: '#7ffff0', at: [0.5, 0.56], size: 0.42 },
  pluto: { ride: '/planets/home-objects/pluto-ride.webp', kind: 'skijump', line: 'ジャンプ台から、オーロラへ！', sky: ['#120d38', '#5a4fb0'], glow: '#9dffcf', at: [0.5, 0.84], size: 0.44 },
  uranus: { ride: '/planets/home-objects/uranus-ride.webp', kind: 'balloons', line: '風船がふくらんで、ふわっと空へ！', sky: ['#9fd8ff', '#ffd3ee'], glow: '#fff4fb', at: [0.5, 0.76], size: 0.36 },
};

/** the shared pictures painted for the lift-offs (design/sky-jump-art-queue.json); missing ones are drawn in code */
export const SKY_JUMP_ART = {
  circle: '/planets/sky-jump/mercury-circle.webp',
  wing: '/planets/sky-jump/mercury-wing.webp',
  whale: '/planets/sky-jump/neptune-whale.webp',
  ramp: '/planets/sky-jump/saturn-ramp.webp',
  skijump: '/planets/sky-jump/pluto-skijump.webp',
  wave: '/planets/venus-show/wave-a.webp',
} as const;

// --- the sky map ------------------------------------------------------------------------------------------------

/** a place in the sky world (fractions of the world, its island's size as a fraction of the screen's short side) */
export interface SkyPlace {
  key: string;
  name: string;
  tags: string[];
  picture: string | null;
  land: string | null;
  x: number;
  y: number;
  r: number;
}

/** how big the sky world is against the screen (it scrolls under you) */
export const WORLD = { w: 1.75, h: 1.75 } as const;

/** a small stable hash → [0, 1) */
export function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * the places laid out over the world: a loose ring of rings round the middle (golden angle), jittered a little, never
 * touching — the first one nearest where you come up
 */
export function layoutPlaces(cs: readonly Pick<ContinentView, 'key' | 'name' | 'tags' | 'pictures'>[]): SkyPlace[] {
  const n = cs.length;
  const out: SkyPlace[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const c = cs[i];
    const d = n <= 1 ? 0 : 0.16 + 0.3 * Math.sqrt(i / Math.max(1, n - 1));
    const a = i * golden + hash01(i + 3) * 0.5;
    const x = 0.5 + Math.cos(a) * d * (0.92 + hash01(i + 7) * 0.16);
    const y = 0.5 + Math.sin(a) * d * (0.92 + hash01(i + 11) * 0.16);
    out.push({ key: c.key, name: c.name, tags: c.tags ?? [], picture: c.pictures?.sky ?? null, land: c.pictures?.land ?? c.pictures?.shore ?? null, x: clamp01(x, 0.12, 0.88), y: clamp01(y, 0.12, 0.88), r: 0.2 + hash01(i + 19) * 0.05 });
  }
  return out;
}

const clamp01 = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** the place under the ring (world fractions), or null: within its island's reach, the nearest one */
export function placeUnder(places: readonly SkyPlace[], wx: number, wy: number, worldShort: number): SkyPlace | null {
  let best: SkyPlace | null = null;
  let bd = Infinity;
  for (const p of places) {
    const dx = (p.x - wx) * WORLD.w;
    const dy = (p.y - wy) * WORLD.h;
    const d = Math.hypot(dx, dy) * worldShort;
    const reach = p.r * 0.62 * worldShort;
    if (d <= reach && d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

/** your flight: where the ring is in the world (fractions) and its speed (world fractions per second) */
export interface Flight {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export const newFlight = (): Flight => ({ x: 0.5, y: 0.62, vx: 0, vy: 0 });

/**
 * one step of the flight: `push` is where you steer (−1..1 each way, a drag or the arrows or the tilt), `to` a place to
 * glide to by itself (a tap on an island / Bati's find); floaty: it eases in and drifts to a stop
 */
export function stepFlight(f: Flight, push: { x: number; y: number }, dt: number, to: { x: number; y: number } | null = null): Flight {
  let ax = push.x * 0.9;
  let ay = push.y * 0.9;
  if (to) {
    const dx = to.x - f.x;
    const dy = to.y - f.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.002) {
      const k = Math.min(1.6, d * 9);
      ax = (dx / d) * k;
      ay = (dy / d) * k;
    }
  }
  const drag = to ? 4.2 : 2.2;
  let vx = f.vx + (ax - f.vx * drag) * dt;
  let vy = f.vy + (ay - f.vy * drag) * dt;
  const sp = Math.hypot(vx, vy);
  const max = 0.42;
  if (sp > max) {
    vx = (vx / sp) * max;
    vy = (vy / sp) * max;
  }
  return { x: clamp01(f.x + vx * dt, 0.06, 0.94), y: clamp01(f.y + vy * dt, 0.06, 0.94), vx, vy };
}

/** Bati's find in the sky: the places whose name or words match, best first (no match: none) */
export function findPlaces(places: readonly SkyPlace[], q: string): SkyPlace[] {
  const s = q.trim().replace(/^#/, '').toLowerCase();
  if (!s) return [];
  return places
    .map((p) => ({ p, s: (p.name.toLowerCase().includes(s) ? 3 : 0) + (p.tags.some((t) => t.toLowerCase().includes(s) || s.includes(t.toLowerCase())) ? 2 : 0) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.p);
}

/** a few words to offer as chips: the places' tags, the most shared first (at most `n`) */
export function placeWords(places: readonly SkyPlace[], n = 3): string[] {
  const count = new Map<string, number>();
  for (const p of places) for (const t of p.tags) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([t]) => t);
}

// --- the hand-off: the ride carries on in the place landed on ----------------------------------------------------

/**
 * who the ride meets after landing: the people whose works drifted to the place (newest first, one figure each) and then
 * everyone the ride already had (none twice). No work there: the ride's own people, the order kept.
 */
export function landedPeople<P extends { id: string } = HomePerson>(planet: HomePlanet, works: readonly HomeWork[], before: readonly P[]): { people: P[]; found: number } {
  const here = peopleOf({ planet, around: [...works] } as unknown as PlanetHomeView);
  const ids = new Set(here.map((p) => p.id));
  // someone the ride already knows keeps their own record (their figure, all their works on this planet), first;
  // a newcomer is a HomePerson, which carries everything a ride's own person type reads (id, name, figure, works …)
  const known = new Map(before.map((p) => [p.id, p]));
  const first = here.map((p) => known.get(p.id) ?? (p as unknown as P));
  return { people: [...first, ...before.filter((p) => !ids.has(p.id))], found: first.length };
}

/** the words after landing */
export const landedLine = (name: string, found: number) => (found ? `${name}に着地！` : `${name}に着地！（まだ作品は少ないみたい）`);

// --- carrying on after the jump (client 2026-12-08: 着地したら旅の続き) ---------------------------------------------

/**
 * A ride that carries on (`useSkyJump({ continues: true })`) is mounted again on landing, but nothing restarts: the
 * hook marks the hand-off in the ride's `carry` just before, so the old ride's clean-up leaves the beat playing (the new
 * one's `beat.start()` only fades it back up), and the new ride reads what it saved there (where you were, what you had
 * met / played / collected). The mark is honoured only for a moment, so a real close still stops the beat.
 */
export const HANDOFF_KEY = '__skyHandoff';
export const HANDOFF_MS = 2500;

export function markHandoff(carry: Record<string, unknown>, now = Date.now()): void {
  carry[HANDOFF_KEY] = now;
}

/** the ride is being handed over to its next mount (the beat must keep playing) */
export function isHandoff(carry: Record<string, unknown> | null | undefined, now = Date.now()): boolean {
  const t = carry?.[HANDOFF_KEY];
  return typeof t === 'number' && now - t >= 0 && now - t < HANDOFF_MS;
}

/**
 * The new mount reads its carry while it renders, which React does BEFORE the old mount's clean-up runs — so a ride
 * must not save in its clean-up. It registers a saver instead (`saveOnHandoff`), and the landing runs every saver
 * (`runSavers`) just before it swaps the ride.
 */
export const SAVERS_KEY = '__skySavers';

export function saveOnHandoff(carry: Record<string, unknown> | null | undefined, name: string, save: () => void): void {
  if (!carry) return;
  const m = (carry[SAVERS_KEY] as Record<string, () => void> | undefined) ?? {};
  m[name] = save;
  carry[SAVERS_KEY] = m;
}

export function runSavers(carry: Record<string, unknown>): void {
  const m = carry[SAVERS_KEY] as Record<string, () => void> | undefined;
  if (!m) return;
  for (const f of Object.values(m)) {
    try {
      f();
    } catch {
      /* a saver that fails only loses that ride's place */
    }
  }
}

/** a ride's saved state in carry (or `fallback`); `key` names the ride, so two rides never read each other's */
export function carried<T>(carry: Record<string, unknown> | null | undefined, key: string, fallback: T): T {
  const v = carry?.[key];
  return v === undefined ? fallback : (v as T);
}

/**
 * A beat-locked ride (Jupiter's journey, Saturn's race) waited `paused` seconds under the jump while its music played on:
 * how far to move its time anchors so it picks up where it was and still lands on the beat — the pause rounded UP to
 * whole bars (`bar` seconds).
 */
export function barShift(paused: number, bar: number): number {
  if (!(paused > 0) || !(bar > 0)) return 0;
  return Math.ceil(paused / bar - 1e-6) * bar;
}

/** the ids a ride had marked (played, met …) kept across a landing: their indices in the new list (unknown ids dropped) */
export function keepMarked(marked: Iterable<string>, ids: readonly string[]): number[] {
  const s = new Set(marked);
  const out: number[] = [];
  ids.forEach((id, i) => {
    if (s.has(id)) out.push(i);
  });
  return out;
}
