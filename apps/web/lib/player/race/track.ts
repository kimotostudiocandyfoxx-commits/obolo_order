/**
 * Saturn レコードレース (client 2026-12-07): the course is a record — a pseudo-3D road whose surface is vinyl grooves,
 * curving and rolling through Saturn's sky. This file is the pure part (no DOM): the course, the projection, the rows
 * of kororins, the steering and the beat checks, so it is tested without a screen. RaceView draws it.
 *
 * Classic segment road: the course is SEGMENTS of equal length, each with a curve and a height; the camera rides
 * `CAM_H` above the road at `z`, and a segment at depth d projects with scale = DEPTH / d. x is in road half-widths
 * (-1 left edge … +1 right edge).
 *
 * client 2026-12-07 (round 2): the kororins come in ROWS of three across the lanes — a choice line. The player steers
 * into the one they want to hear; the other two pass by and come back in later rows. Rows arrive on bar lines.
 */

export const SEG_LEN = 200;
export const ROAD_W = 2000; // half-width in world units
// client 2026-12-07 (round 3: 「道をもっと広く・カメラを低く」): the camera rides lower, closer to the vinyl
export const CAM_H = 780;
export const DEPTH = 0.84; // 1 / tan(fov / 2) for a ~100° fov
export const DRAW = 140; // segments drawn ahead
export const LANES = [-0.62, 0, 0.62] as const;
/**
 * client 2026-12-07 (round 3): the road is much wider, with FIVE places across; a row of three stands on three of them
 * with gaps between, so a sloppy steer can miss (a kororin is caught only within CATCH of it)
 */
export const SLOTS = [-0.72, -0.36, 0, 0.36, 0.72] as const;
export const CATCH = 0.17;
/** the slot patterns for a row of three (every one has a gap somewhere), two, one */
const PATTERNS: Record<number, number[][]> = {
  3: [[0, 2, 4], [0, 1, 3], [1, 3, 4], [0, 2, 3], [1, 2, 4], [0, 3, 4], [0, 1, 4]],
  2: [[0, 3], [1, 4], [0, 2], [2, 4], [1, 3]],
  1: [[2], [1], [3]],
};
/** how far the kart may go sideways (the lanes are ±0.62; the record's edge is ±1) */
export const X_MAX = 0.92;
/** how high the hills go (world units; the camera rides 1000 above the road) */
export const HILL_MAX = 900;

export interface Segment {
  i: number;
  curve: number;
  /** the road's height here (world units), for the gentle hills */
  hill: number;
  /** a Saturn-ring gate stands over this segment */
  gate: boolean;
  /** a big record label painted on the road here */
  label: boolean;
}

/** a small seeded random (the course is the same for the same seed) */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** the curve shapes a run is built from (each a list of [curve, segments]; the curve eases in and out) */
const SHAPES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[2.4, 60]], // a long sweeper
  [[2.8, 34], [-2.8, 34]], // an S-bend
  [[3.4, 28]], // a tighter bend
  [[1.6, 24], [-1.6, 24], [1.6, 24]], // a chicane
  [[1.2, 90]], // a very long gentle arc
  [[-2.2, 40], [0, 14], [-2.2, 40]], // a double bend the same way
];

/**
 * The course for a seed: a calm straight start, then straights and curve shapes picked at random (mirrored at random),
 * gentle hills that roll in and out, ring gates every 75 segments and record labels on the road.
 */
export function buildCourse(seed = 7, n = 900): Segment[] {
  const r = rng(seed);
  const curves: number[] = [];
  for (let k = 0; k < 40; k++) curves.push(0);
  while (curves.length < n) {
    const straight = 16 + Math.floor(r() * 36);
    for (let k = 0; k < straight && curves.length < n; k++) curves.push(0);
    const shape = SHAPES[Math.floor(r() * SHAPES.length)];
    const flip = r() < 0.5 ? -1 : 1;
    const amp = 0.8 + r() * 0.45;
    for (const [c, len] of shape) {
      const ease = Math.min(12, Math.floor(len / 3));
      for (let k = 0; k < len && curves.length < n; k++) {
        const e = k < ease ? k / ease : k > len - ease ? (len - k) / ease : 1;
        curves.push(c * flip * amp * e);
      }
    }
  }
  // hills: a slope that eases between targets; the height is its sum, kept within ±HILL_MAX (flat for the start)
  const hills: number[] = [];
  let h = 0;
  let slope = 0;
  let target = 0;
  let left = 60;
  for (let i = 0; i < n; i++) {
    if (i >= 50 && --left <= 0) {
      left = 40 + Math.floor(r() * 70);
      target = (r() * 2 - 1) * 9;
      if (Math.abs(h) > HILL_MAX * 0.6) target = -Math.sign(h) * Math.abs(target);
    }
    slope += (target - slope) * 0.04;
    if (i < 50) slope = 0;
    h = Math.max(-HILL_MAX, Math.min(HILL_MAX, h + slope));
    hills.push(h);
  }
  // ease the course's end back to the start's height so the lap joins smoothly
  for (let k = 0; k < 80; k++) {
    const i = n - 80 + k;
    hills[i] *= 1 - k / 80;
  }
  return curves.map((curve, i) => ({ i, curve, hill: hills[i], gate: i > 0 && i % 75 === 0, label: i % 160 === 110 }));
}

export const courseLength = (segs: Segment[]) => segs.length * SEG_LEN;

const segAt = (segs: Segment[], z: number) => segs[((Math.floor(z / SEG_LEN) % segs.length) + segs.length) % segs.length];
/** the curve under world z (for the push and the sky's parallax) */
export const curveAt = (segs: Segment[], z: number) => segAt(segs, z).curve;
/** the road's height under world z (between two segments) */
export function hillAt(segs: Segment[], z: number): number {
  const a = segAt(segs, z);
  const b = segAt(segs, z + SEG_LEN);
  const f = ((z % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
  return a.hill + (b.hill - a.hill) * f;
}

/**
 * how wide the road's half is on screen (px per road half-width at scale 1). Round 3 (「道をもっと広く」): about half as
 * wide again as before; still capped on a wide screen so it never becomes a giant
 */
export const roadHalf = (W: number, H: number) => Math.min(Math.max(W * 1.1, H * 0.93), H * 1.9) / 2;
/** how much the camera follows the kart sideways (the rest the kart moves on screen): sideways screens follow less */
export const camFollow = (W: number, H: number) => (W > H ? 0.55 : 0.85);

export interface Projected {
  seg: Segment;
  /** screen y of the segment's near edge (px), and its half-width (px), and its centre x (px) */
  y: number;
  w: number;
  x: number;
  /** projection scale (sprites) */
  scale: number;
  /** the segment index counted from the camera (0 = under the camera) */
  n: number;
}

/**
 * Project the segments ahead of `z` (world) for a screen W × H with the horizon at `horizon` (px). `camX` is the
 * camera's x (road half-widths): the road slides the other way. Hills lift and drop the road. Returns near → far.
 */
export function project(segs: Segment[], z: number, camX: number, W: number, H: number, horizon: number): Projected[] {
  const L = segs.length;
  const base = Math.floor(z / SEG_LEN);
  const frac = (((z % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const at = (i: number) => segs[((i % L) + L) % L];
  const out: Projected[] = [];
  let x = 0;
  let dx = -(at(base).curve * frac);
  const cx0 = camX * ROAD_W;
  const camY = hillAt(segs, z);
  const half = roadHalf(W, H);
  for (let n = 0; n < DRAW; n++) {
    const seg = at(base + n);
    const d = (base + n) * SEG_LEN - z + SEG_LEN * 0.6;
    const scale = DEPTH / Math.max(1, d);
    const y = horizon + scale * (CAM_H - (seg.hill - camY)) * (H - horizon) * 1.25;
    const w = scale * ROAD_W * half;
    const cx = W / 2 + scale * (x - cx0) * half;
    out.push({ seg, y, w, x: cx, scale: scale * half, n });
    x += dx;
    dx += seg.curve;
  }
  return out;
}

/** a row of kororins across the lanes (a choice line) */
export interface Row {
  /** world z where it stands */
  z: number;
  /** the singer in each lane (index into the singers), or null for an empty lane */
  lanes: (number | null)[];
  /** the lane x of each slot */
  xs: number[];
  /** the lane the player took (index into lanes), once passed */
  picked: number | null;
  done: boolean;
}

/** the lane xs for a row of k kororins (1: centre, 2: left and right, 3: all three) — the old fixed lanes */
export const laneXs = (k: number): number[] => (k >= 3 ? [...LANES] : k === 2 ? [LANES[0], LANES[2]] : [0]);

/** round 3: the places a row of k stands on — k of the five slots, always with a gap somewhere */
export function slotXs(k: number, r: () => number = Math.random): number[] {
  const list = PATTERNS[Math.max(1, Math.min(3, k))];
  return list[Math.floor(r() * list.length) % list.length].map((i) => SLOTS[i]);
}

/**
 * Who stands in the next row: up to three different singers, the ones not heard yet first (going round from
 * `cursor` so everyone gets offered), then — only to fill the row — ones already heard. Shuffled across the lanes.
 */
export function chooseRow(singers: number, heard: ReadonlySet<number>, cursor: number, r: () => number = Math.random): number[] {
  const k = Math.min(3, singers);
  const order = [...Array(singers).keys()].map((_, j) => (cursor + j) % singers);
  const fresh = order.filter((i) => !heard.has(i));
  const old = order.filter((i) => heard.has(i));
  const pick = [...fresh, ...old].slice(0, k);
  for (let i = pick.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pick[i], pick[j]] = [pick[j], pick[i]];
  }
  return pick;
}

export function makeRow(z: number, who: number[], xs: number[] = laneXs(who.length)): Row {
  return { z, lanes: who, xs, picked: null, done: false };
}

/** the lane the kart is in (nearest lane centre) and how far off its centre (road half-widths) */
export function laneOf(row: Row, x: number): { lane: number; off: number } {
  let lane = 0;
  for (let i = 1; i < row.xs.length; i++) if (Math.abs(row.xs[i] - x) < Math.abs(row.xs[lane] - x)) lane = i;
  return { lane, off: Math.abs(row.xs[lane] - x) };
}

/** the kororin the kart catches, or -1: between them (or past the end) it is missed — it comes back in a later row */
export function catchOf(row: Row, x: number): { lane: number; off: number } {
  const l = laneOf(row, x);
  return l.off <= CATCH ? l : { lane: -1, off: l.off };
}

/** a "just" pick: right on the kororin's line (a small boost) */
export const isJust = (off: number) => off < 0.07;

/** the row has reached the kart */
export const rowReached = (row: Row, z: number) => !row.done && z >= row.z - SEG_LEN * 0.3;

/** how many bars between rows: about every 3.5–5.5 s whatever the tempo, at least one bar */
export const barsPerRow = (barS: number) => Math.max(1, Math.min(4, Math.round(4.2 / barS)));

/** seconds until bar line `m`, from the beat's bar position now (`bar` + `barPhase`) */
export const toBar = (m: number, bar: number, barPhase: number, barS: number) => (m - (bar + barPhase)) * barS;

/** on the beat: within `tol` of a beat line (beatPhase 0..1) */
export const onBeat = (beatPhase: number, tol = 0.14) => beatPhase < tol || beatPhase > 1 - tol;

/**
 * Steering: the finger / keys / tilt set a lateral speed; the curve pushes outward a little; when the player lets go
 * for a moment, a GENTLE assist settles the kart onto the nearest lane's centre (it helps you hold a line — it never
 * chooses a kororin for you). x stays on the record (±X_MAX).
 */
export function steer(o: { x: number; input: number; dt: number; speed: number; curve: number; idle: number; assist?: number }): number {
  const { dt, speed, curve } = o;
  const assist = o.assist ?? 1;
  let x = o.x;
  x += o.input * dt * 1.9;
  x -= curve * dt * 0.08 * speed;
  if (Math.abs(o.input) < 0.15 && o.idle > 0.35) {
    // round 3: a mild settle onto the nearest of the five places (it helps hold a line, it never aims for you)
    let lane: number = SLOTS[0];
    for (const l of SLOTS) if (Math.abs(l - x) < Math.abs(lane - x)) lane = l;
    x += (lane - x) * Math.min(1, dt * 1.1 * assist);
  }
  return Math.max(-X_MAX, Math.min(X_MAX, x));
}

/**
 * Tilt steering (client 2026-12-07: 「傾けると逆に曲がる」). The DeviceOrientation frame: x to the device's right, y to its
 * top, z out of the screen; gamma turns about y (positive = the RIGHT edge goes UP), beta about x (positive = the TOP
 * edge goes up). "Tilt right" = the screen's right side goes down, whichever way the phone is held:
 *  - portrait (screen angle 0): the right edge down → gamma falls → −gamma
 *  - upside down (180): the screen's right is the device's left → +gamma
 *  - landscape, top to the left (90): the screen's right is the device's bottom; it going down lifts the top → +beta
 *  - landscape, top to the right (270 / −90): the screen's right is the device's top → −beta
 */
export function tiltAngle(beta: number, gamma: number, angle: number): number {
  const a = (((Math.round(angle / 90) * 90) % 360) + 360) % 360;
  if (a === 0) return -gamma;
  if (a === 180) return gamma;
  if (a === 90) return beta;
  return -beta;
}

/** degrees for a full turn, and the dead zone (a share of a full turn) */
export const TILT_FULL = 22;
export const TILT_DEAD = 0.08;

/**
 * −1 … 1 (right positive). `neutral` is tiltAngle() taken when steering started (the phone is never held flat), so
 * only the change steers; a small dead zone keeps a steady hand straight.
 */
export function tiltSteer(beta: number, gamma: number, angle: number, neutral: number): number {
  const v = (tiltAngle(beta, gamma, angle) - neutral) / TILT_FULL;
  if (Math.abs(v) < TILT_DEAD) return 0;
  const s = (Math.sign(v) * (Math.abs(v) - TILT_DEAD)) / (1 - TILT_DEAD);
  return Math.max(-1, Math.min(1, s));
}
