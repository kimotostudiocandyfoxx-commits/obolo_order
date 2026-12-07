/**
 * Saturn レコードレース (client 2026-12-07, prototype): the course is a record — a pseudo-3D road whose surface is
 * vinyl grooves, curving through Saturn's sky. This file is the pure part (no DOM): the course, the projection, the
 * kororin pickups, the steering assist and the hit test, so it is tested without a screen. RaceView draws it.
 *
 * Classic segment road: the course is SEGMENTS of equal length, each with a curve; the camera rides `CAM_H` above the
 * road at `z`, and a segment at depth d projects with scale = DEPTH / d. x is in road half-widths (-1 left edge … +1
 * right edge).
 */

export const SEG_LEN = 200;
export const ROAD_W = 2000; // half-width in world units
export const CAM_H = 1000;
export const DEPTH = 0.84; // 1 / tan(fov / 2) for a ~100° fov
export const DRAW = 140; // segments drawn ahead
export const LANES = [-0.62, 0, 0.62] as const;

export interface Segment {
  i: number;
  curve: number;
  /** a Saturn-ring gate stands over this segment */
  gate: boolean;
  /** a big glowing record label painted on the road here */
  label: boolean;
}

/** a small seeded random (the course and the pickups are the same on every run for the same seed) */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** the course: straights and eased curves (in, hold, out), ring gates every so often, record labels on straights */
export function buildCourse(seed = 7, n = 900): Segment[] {
  const r = rng(seed);
  const segs: Segment[] = [];
  const push = (curve: number) => segs.push({ i: segs.length, curve, gate: false, label: false });
  // a calm start
  for (let k = 0; k < 40; k++) push(0);
  while (segs.length < n) {
    const straight = 20 + Math.floor(r() * 40);
    for (let k = 0; k < straight && segs.length < n; k++) push(0);
    const dir = r() < 0.5 ? -1 : 1;
    const amt = dir * (1.2 + r() * 2.6);
    const len = 30 + Math.floor(r() * 50);
    const ease = 12;
    for (let k = 0; k < len && segs.length < n; k++) {
      const e = k < ease ? k / ease : k > len - ease ? (len - k) / ease : 1;
      push(amt * e);
    }
  }
  for (const s of segs) {
    if (s.i > 0 && s.i % 75 === 0) s.gate = true;
    if (s.i % 160 === 110) s.label = true;
  }
  return segs;
}

export const courseLength = (segs: Segment[]) => segs.length * SEG_LEN;

/** the curve under world z (for the push and the sky's parallax) */
export const curveAt = (segs: Segment[], z: number) => segs[Math.floor(z / SEG_LEN) % segs.length].curve;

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
 * Project the segments ahead of `z` (world) for a screen W × H with the horizon at `horizon` (px). `px` is the
 * player's x (road half-widths): the road slides the other way. Returns near → far, clipped where a nearer segment
 * already covers the screen (ymax).
 */
export function project(segs: Segment[], z: number, px: number, W: number, H: number, horizon: number): Projected[] {
  const base = Math.floor(z / SEG_LEN);
  const frac = (z % SEG_LEN) / SEG_LEN;
  const out: Projected[] = [];
  // the road's centre line in world x, bending with the curves (x += dx; dx += curve), from the camera's segment
  let x = 0;
  let dx = -(segs[base % segs.length].curve * frac);
  const camX = px * ROAD_W;
  // the screen's half-width carries the road (a phone held upright still shows a full road)
  const half = Math.max(W, H * 0.62) / 2;
  for (let n = 0; n < DRAW; n++) {
    const seg = segs[(base + n) % segs.length];
    const d = (base + n) * SEG_LEN - z + SEG_LEN * 0.6;
    const scale = DEPTH / Math.max(1, d);
    const y = horizon + scale * CAM_H * (H - horizon) * 1.25;
    const w = scale * ROAD_W * half;
    const cx = W / 2 + scale * (x - camX) * half;
    out.push({ seg, y, w, x: cx, scale: scale * half, n });
    x += dx;
    dx += seg.curve;
  }
  return out;
}

export interface Pickup {
  /** the singer (index into the singers) */
  who: number;
  /** world z of the pickup and its lane x (road half-widths) */
  z: number;
  x: number;
  /** already picked this lap */
  got: boolean;
}

/**
 * Lay the kororins on the course ahead of `fromZ`: one per singer, spaced so a pickup comes along every few seconds
 * at cruising speed, in random lanes (never the same lane three times in a row).
 */
export function layPickups(singers: number, fromZ: number, gap: number, seed = 3): Pickup[] {
  const r = rng(seed);
  const out: Pickup[] = [];
  let last = -1;
  let same = 0;
  for (let i = 0; i < singers; i++) {
    let lane = Math.floor(r() * LANES.length);
    if (lane === last && ++same >= 2) lane = (lane + 1 + Math.floor(r() * 2)) % LANES.length;
    if (lane !== last) same = 0;
    last = lane;
    out.push({ who: i, z: fromZ + gap * (i + 1), x: LANES[lane], got: false });
  }
  return out;
}

/** a missed pickup comes back later in the lap, in another lane */
export function relay(p: Pickup, z: number, gap: number, salt: number): Pickup {
  const lane = LANES[(LANES.indexOf(p.x as (typeof LANES)[number]) + 1 + (salt % 2)) % LANES.length];
  return { ...p, z: z + gap * (2 + (salt % 3)), x: lane ?? 0 };
}

/** the player is on the pickup when its z is within the kart's length and x within the kart's half-width */
export function hits(p: Pickup, z: number, px: number): boolean {
  return !p.got && Math.abs(p.z - z) < SEG_LEN * 0.9 && Math.abs(p.x - px) < 0.34;
}

/** passed without picking (the kart is beyond it) */
export const passed = (p: Pickup, z: number) => !p.got && z - p.z > SEG_LEN;

/**
 * Steering: the finger / keys set a target; an assist pulls gently toward the next pickup ahead (so it is relaxed and
 * fun, client: 「相当楽しそう」), the curve pushes outward a little, and x stays on the record (±1.05).
 */
export function steer(o: { x: number; input: number; dt: number; speed: number; curve: number; assistTo: number | null; assist?: number }): number {
  const { dt, speed, curve, assistTo } = o;
  const assist = o.assist ?? 0.55;
  let x = o.x;
  // the player's input: -1..1 → lateral speed
  x += o.input * dt * 1.9;
  // the curve's push (outward), scaled by speed share
  x -= curve * dt * 0.09 * speed;
  // the assist toward the next pickup when the player is not steering
  if (assistTo != null && Math.abs(o.input) < 0.2) x += (assistTo - x) * Math.min(1, dt * 2.2 * assist);
  return Math.max(-1.05, Math.min(1.05, x));
}

/** the next pickup ahead within `range` (world units), for the assist */
export function nextAhead(ps: Pickup[], z: number, range: number): Pickup | null {
  let best: Pickup | null = null;
  for (const p of ps) if (!p.got && p.z > z && p.z - z < range && (!best || p.z < best.z)) best = p;
  return best;
}
