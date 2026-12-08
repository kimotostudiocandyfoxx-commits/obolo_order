/**
 * Neptune's ショー (client 2026-12-07): two ways to enjoy everyone's games in the deep sea, built only from what each member
 * already has (their Neptune bubble figure, their member colour, their games and covers, your own figure) and shared art
 * (the aquarium tunnel, the swimming cabinets, the deep-sea life, the submarine and the dive's sea — public/planets/neptune-show).
 * A game is shown as its DIGEST: its cover and title, then the game itself playing its attract demo by itself on the
 * cabinet's screen (components/player/GameDemo, silent and untouchable); a tap / docking opens it to PLAY in its maker's
 * game center, over the whole screen.
 *
 *  - 深海の水族館 (watch): gliding through a glass aquarium tunnel; arcade cabinets swim by outside the glass like big
 *    glowing fish among jellyfish, a manta and a far whale; the one in front stops and plays its demo, its maker's bubble
 *    figure floating beside it, the cut-in with its title. Hands-free; ← → skip; a tap plays it.
 *  - 潜水艦ダイブ (play): you pilot a little submarine (your own bubble figure in its round window) from the sunlit reef down
 *    through the twilight to the abyss, where cabinets glow on the seabed and on rock ledges. Slow buoyant two-axis steering
 *    (drag towards where you want to go, arrows, a tilt), a sonar ping shows where the cabinets are; near one its demo wakes
 *    up, stay by it to dock — the game opens; back from it, the dive goes on.
 *
 * Everything here is pure (tested in neptuneShow.test.ts); the screen is components/player/NeptuneShow.tsx.
 */
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';

export type NeptuneShowMode = 'aquarium' | 'dive';

export const NEPTUNE_SHOW_MODES: readonly { id: NeptuneShowMode; label: string; sub: string; blurb: string }[] = [
  { id: 'aquarium', label: '深海の水族館', sub: '見て楽しむ', blurb: 'ガラスのトンネルの外を、ゲームの筐体が魚みたいに泳いでくる。みんなのゲームが、ひとりでに動きだす' },
  { id: 'dive', label: '潜水艦ダイブ', sub: '動かして遊ぶ', blurb: '小さな潜水艦で深海へ。海の底で光る筐体を見つけて、ドッキングすると遊べる' },
];

export const NEPTUNE_SHOW_DIR = '/planets/neptune-show';
const P = (n: string) => `${NEPTUNE_SHOW_DIR}/${n}.webp`;
export const NEPTUNE_SHOW_PIC = {
  deep: P('deep'),
  deepWide: P('deep-wide'),
  tunnelV: P('tunnel-v'),
  tunnelH: P('tunnel-h'),
  cabinets: ['a', 'b', 'c'].map((k) => P(`cabinet-${k}`)),
  jellies: ['a', 'b'].map((k) => P(`jelly-${k}`)),
  fish: P('fish'),
  manta: P('manta'),
  whale: P('whale'),
  sub: P('sub'),
  seabed: P('seabed'),
  reef: P('reef'),
  rocks: ['a', 'b'].map((k) => P(`rock-${k}`)),
  kelp: P('kelp'),
  angler: P('angler'),
  cardAquarium: P('card-aquarium'),
  cardDive: P('card-dive'),
} as const;

/**
 * where a cabinet picture's screen is (fractions of the picture: left, top, width, height) and its shape (width / height)
 * — measured from the magenta screen on export (scripts/show-modes/neptune-show-export.py writes neptune-show/boxes.json);
 * these are the fallbacks until it is read
 */
export interface CabinetBox {
  screen: readonly [number, number, number, number];
  aspect: number;
}
export const CABINET_BOX: readonly CabinetBox[] = [
  { screen: [0.3218, 0.2001, 0.3565, 0.2185], aspect: 0.5271 },
  { screen: [0.2424, 0.0803, 0.5166, 0.338], aspect: 0.5054 },
  { screen: [0.3128, 0.2275, 0.3743, 0.2288], aspect: 0.5064 },
];
/** the submarine's round window (its centre x, centre y and radius, as fractions of the picture's width / height / width) */
export interface SubBox {
  window: readonly [number, number, number];
  aspect: number;
}
// client 2026-12-08: the home's own round yellow-and-blue submarine (design/cast/quality-a2, quality-a2-export.py)
export const SUB_BOX: SubBox = { window: [0.6341, 0.6429, 0.1177], aspect: 1.291 };

/** a game in the show */
export interface Cabinet {
  person: HomePerson;
  work: HomeWork;
  /** which of the cabinet pictures it swims in */
  art: number;
}

/** each person's games (newest first, up to `per` each), interleaved person by person in the home's order, at most `max` */
export function showCabinets(people: readonly HomePerson[], per = 1, max = 14, arts = 3): Cabinet[] {
  const lists: Omit<Cabinet, 'art'>[][] = [];
  const seen = new Set<string>();
  for (const p of people) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const ws = p.works.slice(0, per);
    if (ws.length) lists.push(ws.map((work) => ({ person: p, work })));
  }
  const out: Omit<Cabinet, 'art'>[] = [];
  for (let r = 0; r < per; r++) for (const l of lists) if (l[r] && out.length < max) out.push(l[r]);
  return out.map((c, i) => ({ ...c, art: i % Math.max(1, arts) }));
}

/** the next / previous index (wraps) */
export const stepOf = (i: number, d: number, n: number) => (n <= 0 ? 0 : (((i + d) % n) + n) % n);

/** a stable 0..1 from an integer */
export function hash01(i: number): number {
  let x = (i | 0) ^ 0x51ed270b;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const easeOut = (p: number) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
const easeIn = (p: number) => Math.pow(clamp(p, 0, 1), 3);

// ── 深海の水族館 ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * how long a cabinet swims in, stays in front playing its demo, and swims away (seconds); the next one starts in `gap`
 * after the last one turned to go (so the two never cross in the middle); `zoomIn` / `zoomOut`: the camera leaning in to
 * its screen once it has stopped, and back as it leaves; `cut`: the cut-in's time before it slides away (the demo shows)
 */
export const AQUA = { enter: 2.6, stay: 10, leave: 1.7, gap: 0.55, zoomIn: 0.9, zoomOut: 0.45, cut: 2.8 } as const;

export type SwimPhase = 'enter' | 'stay' | 'leave';

/**
 * where a cabinet in front is: `x` its centre across the screen (0 left … 1 right), `y` a small bob (fraction of the
 * screen's height), `rot` its sway (radians), `s` its size (1 in front). It comes in from the right as a fish swims —
 * a wiggle that calms as it arrives — rests in the middle bobbing, then swims off to the left.
 */
export function swimPose(phase: SwimPhase, p: number, t: number, at = 0.5): { x: number; y: number; rot: number; s: number } {
  const bob = Math.sin(t * 0.9) * 0.012;
  if (phase === 'enter') {
    const e = easeOut(p);
    return { x: 1.42 - (1.42 - at) * e, y: bob + (1 - e) * 0.06 * Math.sin(t * 2.4), rot: (1 - e) * 0.09 * Math.sin(t * 5.2), s: 0.82 + 0.18 * e };
  }
  if (phase === 'leave') {
    const e = easeIn(p);
    return { x: at - (at + 0.45) * e, y: bob - e * 0.05, rot: -e * 0.1 + e * 0.06 * Math.sin(t * 6), s: 1 - 0.15 * e };
  }
  return { x: at + Math.sin(t * 0.4) * 0.01, y: bob, rot: Math.sin(t * 0.7) * 0.015, s: 1 };
}

/**
 * The cabinet in front: its size, where its SCREEN's middle rests (`at` across, `cy` down, fractions of the screen —
 * upright centred a little high, its card under it; sideways a little left, its card on the right) and how far the
 * camera leans in once it has stopped (`zoom`: its screen then about half a phone's width, a third of a wide screen —
 * a cabinet's own screen is small, the game's demo must read).
 */
export function aquaLayout(W: number, H: number, box: CabinetBox): { h: number; w: number; at: number; cy: number; zoom: number; wide: boolean } {
  const wide = W > H * 1.1;
  const h = wide ? Math.min(H * 0.8, (W * 0.5) / box.aspect) : Math.min(H * 0.58, (W * 0.82) / box.aspect);
  const w = h * box.aspect;
  const sw = box.screen[2] * w;
  const sh = box.screen[3] * h;
  const want = wide ? Math.min(W * 0.26, H * 0.42 * (sw / sh)) : Math.min(W * 0.58, H * 0.36 * (sw / sh));
  const zoom = clamp(want / Math.max(1, sw), 1, 2.4);
  return { h, w, at: wide ? 0.34 : 0.5, cy: wide ? 0.47 : 0.46, zoom, wide };
}

/** how far the camera leans in now (1 … zoom): in once the cabinet stops, back out as it turns to go */
export function aquaZoom(phase: SwimPhase, age: number, zoom: number): number {
  if (phase === 'enter') return 1;
  const e = phase === 'stay' ? clamp(age / AQUA.zoomIn, 0, 1) : 1 - clamp(age / AQUA.zoomOut, 0, 1);
  const s = e * e * (3 - 2 * e);
  return 1 + (zoom - 1) * s;
}

// ── 潜水艦ダイブ ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The dive's numbers, in metres of its own world: the seabed `floor` deep (the meter shows it ×`meter`, a deep sea of
 * ~1100 m), the screen shows `view` metres on its longer side; the submarine is slow and buoyant — it eases into speed
 * (`accel`), glides on (`drag`), and never goes faster than `maxV`; near a cabinet (`wakeR`) its demo wakes, closer than
 * `dockR` and slow (`dockMaxV`) for `dockS` seconds it docks; the sonar reaches `sonarR`.
 */
export const DIVE = { floor: 230, meter: 4.8, view: 46, accel: 15, drag: 1.4, maxV: 10, wakeR: 22, dockR: 6, dockMaxV: 4.5, dockS: 1.4, sonarR: 110, sonarS: 1.6, cabH: 15, subL: 9 } as const;

/** a cabinet's screen is this high above its feet (it stands DIVE.cabH tall) */
export const SCREEN_UP = DIVE.cabH * 0.62;

/**
 * where the submarine docks at a cabinet: beside its screen on the side the submarine is on (never over the screen, which
 * would hide the game) — the way from the submarine to that point
 */
export function dockPoint(sub: Pick<Sub, 'x' | 'y'>, spot: Spot, worldW: number): { dx: number; dy: number; d: number } {
  const toCab = wrapDx(sub.x, spot.x, worldW);
  const side = toCab > 0 ? -1 : 1;
  const dx = toCab + side * (DIVE.cabH * 0.36 + DIVE.subL * 0.5);
  const dy = spot.y - SCREEN_UP - sub.y;
  return { dx, dy, d: Math.hypot(dx, dy) };
}

export interface Sub {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** which way it faces (1 right, −1 left) */
  face: 1 | -1;
}

/** the world's width (it wraps round sideways): room for every cabinet, never too small */
export const diveWorldW = (n: number) => Math.max(180, n * 40);

/** the shortest way across the wrapping world from a to b (signed) */
export function wrapDx(a: number, b: number, W: number): number {
  let d = (((b - a) % W) + W) % W;
  if (d > W / 2) d -= W;
  return d;
}

/** one step of the submarine: ax, ay in −1…1 (where it is steered); slow, buoyant, a little bob when left alone */
export function stepSub(s: Sub, ax: number, ay: number, dt: number, t = 0): Sub {
  const k = Math.hypot(ax, ay);
  if (k > 1) {
    ax /= k;
    ay /= k;
  }
  let vx = s.vx + ax * DIVE.accel * dt;
  let vy = s.vy + ay * DIVE.accel * dt;
  const d = Math.exp(-DIVE.drag * dt);
  vx *= d;
  vy *= d;
  // left alone it hangs in the water, rising and sinking a hand's breadth
  if (k < 0.05) vy += Math.sin(t * 1.3) * 0.6 * dt;
  const v = Math.hypot(vx, vy);
  if (v > DIVE.maxV) {
    vx *= DIVE.maxV / v;
    vy *= DIVE.maxV / v;
  }
  let y = s.y + vy * dt;
  if (y < 2) {
    y = 2;
    vy = Math.max(0, vy);
  } else if (y > DIVE.floor - 3) {
    y = DIVE.floor - 3;
    vy = Math.min(0, vy);
  }
  const face: 1 | -1 = vx > 0.8 ? 1 : vx < -0.8 ? -1 : s.face;
  return { x: s.x + vx * dt, y, vx, vy, face };
}

/** steering towards a point (the finger): the way there, full beyond `reach`, nothing inside a small dead zone */
export function steerToward(dx: number, dy: number, reach: number): { ax: number; ay: number } {
  const d = Math.hypot(dx, dy);
  if (d < reach * 0.08) return { ax: 0, ay: 0 };
  const k = Math.min(1, d / reach) / d;
  return { ax: dx * k, ay: dy * k };
}

export interface Spot {
  x: number;
  /** its feet (the seabed or a ledge) */
  y: number;
  ledge: boolean;
}

/** where the cabinets stand: spread round the world; every third (of three or more) on a rock ledge in the twilight */
export function cabinetSpots(n: number, worldW: number, floor: number = DIVE.floor): Spot[] {
  const out: Spot[] = [];
  for (let i = 0; i < n; i++) {
    const ledge = n >= 3 && i % 3 === 1;
    const x = ((i + 0.5) / n) * worldW + (hash01(i * 7 + 1) - 0.5) * (worldW / n) * 0.3;
    const y = ledge ? floor - 80 - hash01(i * 13 + 5) * 40 : floor;
    out.push({ x, y, ledge });
  }
  return out;
}

export type Zone = 'sunlit' | 'twilight' | 'abyss';
export const ZONE_LABEL: Record<Zone, string> = { sunlit: '浅瀬', twilight: 'うす明かり', abyss: '深海' };
/** which layer of the sea a depth is in */
export function zoneAt(y: number, floor: number = DIVE.floor): Zone {
  const f = y / floor;
  return f < 0.24 ? 'sunlit' : f < 0.58 ? 'twilight' : 'abyss';
}

/** how dark the water is at a depth (0 bright … 0.9 the abyss) — the submarine's light cuts through it */
export function darkAt(y: number, floor: number = DIVE.floor): number {
  const f = clamp(y / floor, 0, 1);
  const s = f * f * (3 - 2 * f);
  return 0.9 * clamp((s - 0.08) / 0.8, 0, 1);
}

/** the depth the meter shows (metres, rounded) */
export const depthMeters = (y: number) => Math.max(0, Math.round(y * DIVE.meter));

const STOPS: readonly [number, readonly [number, number, number]][] = [
  [0, [64, 196, 226]],
  [0.22, [22, 118, 170]],
  [0.5, [10, 46, 104]],
  [0.78, [6, 18, 52]],
  [1, [4, 8, 28]],
];
/** the water's colour at a depth (the background behind everything) */
export function waterAt(y: number, floor: number = DIVE.floor): string {
  const f = clamp(y / floor, 0, 1);
  let i = 0;
  while (i < STOPS.length - 2 && f > STOPS[i + 1][0]) i++;
  const [f0, a] = STOPS[i];
  const [f1, b] = STOPS[i + 1];
  const k = (f - f0) / (f1 - f0 || 1);
  const c = a.map((v, j) => Math.round(v + (b[j] - v) * clamp(k, 0, 1)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** docking: filling while close and slow, draining (faster) otherwise; 1 = docked */
export function dockStep(prog: number, dist: number, speed: number, dt: number): number {
  if (dist < DIVE.dockR && speed < DIVE.dockMaxV) return Math.min(1, prog + dt / DIVE.dockS);
  return Math.max(0, prog - dt * 1.6);
}

/** the cabinets the sonar finds (nearest first): their index and the way to them */
export function sonarHits(sub: Pick<Sub, 'x' | 'y'>, spots: readonly Spot[], worldW: number, r: number = DIVE.sonarR): { i: number; dx: number; dy: number; d: number }[] {
  const out: { i: number; dx: number; dy: number; d: number }[] = [];
  spots.forEach((s, i) => {
    const dx = wrapDx(sub.x, s.x, worldW);
    const dy = s.y - SCREEN_UP - sub.y;
    const d = Math.hypot(dx, dy);
    if (d <= r) out.push({ i, dx, dy, d });
  });
  return out.sort((a, b) => a.d - b.d);
}

/** the nearest cabinet (anywhere) and how far it is — for the arrow at the screen's edge */
export function nearestSpot(sub: Pick<Sub, 'x' | 'y'>, spots: readonly Spot[], worldW: number, skip = -1): { i: number; dx: number; dy: number; d: number } | null {
  let best: { i: number; dx: number; dy: number; d: number } | null = null;
  spots.forEach((s, i) => {
    if (i === skip) return;
    const dx = wrapDx(sub.x, s.x, worldW);
    const dy = s.y - SCREEN_UP - sub.y;
    const d = Math.hypot(dx, dy);
    if (!best || d < best.d) best = { i, dx, dy, d };
  });
  return best;
}
