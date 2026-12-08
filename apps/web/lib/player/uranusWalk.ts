/**
 * 天王星の「風船さんぽ」 (client 2026-12-08): Uranus is the one planet you go round ON FOOT. You walk down its pastel fashion
 * street holding a bunch of balloons; little display booths along both kerbs show everyone's goods. Hold to walk (hold on
 * and you break into a jog), let go to stop; steer left / right towards a booth (the finger's side / ← → / a tilt). Walk up
 * to a booth and its goods come to life: it turns, its maker waves beside it, the cut-in names it, 〔みる〕 opens it over
 * the whole screen. Meeting someone new ties a balloon of their colour to your bunch (a collection, never a score). Now and
 * then a gust of wind lifts you off your feet for a moment.
 *
 * Everything here is pure (tested in uranusWalk.test.ts); the screen is UranusWalk in components/player/UranusWalk.tsx.
 */

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** a stable 0..1 from an integer */
export function hash01(i: number): number {
  let x = (i | 0) ^ 0x6a09e667;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/**
 * The street's world: x across (−1 … +1 where you may walk; the booths stand on the kerbs just beyond), z ahead. The
 * camera follows a little behind and above you at eye height, the horizon on the painted street's vanishing point.
 */
export const WALK = {
  /** walking / jogging speed (world units a second); holding on this long breaks into a jog */
  walk: 2.3,
  jog: 4.4,
  jogAfter: 1.5,
  /** how fast the pace picks up / comes to a stop (1/s) */
  accel: 3.2,
  decel: 4.5,
  /** the camera's height and how far behind you it is */
  camH: 1.05,
  camBack: 1.55,
  /** the focal length as a share of the screen's width (upright) / 62% of its height (sideways) */
  focal: 0.95,
  /** how far ahead things are drawn */
  far: 40,
  /** steering: the steepest heading (radians), how fast it follows (1/s) */
  maxHeading: 0.55,
  turn: 3.4,
  /** a booth every this much z (sides in turn), the first this far ahead */
  boothGap: 8,
  boothFirst: 6,
  /** where the booths stand across (beyond the walkable ±1) */
  boothX: 1.28,
  /** a booth wakes when it is this near ahead and you are on its side at least this far */
  wake: 2.3,
  side: 0.18,
  /** the pull towards a booth on your side coming up (world x a second at most) */
  pull: 0.8,
  /** the lamps and candy trees along both sides */
  propGap: 5.2,
} as const;

export interface Walker {
  x: number;
  /** heading (radians: + to the right) */
  h: number;
  z: number;
  /** speed now (world units a second) */
  v: number;
}

export const newWalker = (): Walker => ({ x: 0, h: 0, z: 0, v: 0 });

/**
 * A step of the walker. `go`: held (walking); `jog`: held long enough to jog; `steer` −1 … 1. The pace eases up and down;
 * steering only turns you while you move (you turn on the spot a little too, so a stopped walker can face a booth).
 */
export function stepWalker(w: Walker, go: boolean, jog: boolean, steer: number, dt: number): Walker {
  const want = go ? (jog ? WALK.jog : WALK.walk) : 0;
  const k = want > w.v ? WALK.accel : WALK.decel;
  let v = w.v + (want - w.v) * (1 - Math.exp(-k * dt));
  if (!go && v < 0.02) v = 0;
  const moving = clamp(v / WALK.walk, 0, 1);
  const wantH = clamp(steer, -1, 1) * WALK.maxHeading * (0.25 + 0.75 * moving);
  let h = w.h + (wantH - w.h) * (1 - Math.exp(-WALK.turn * dt));
  let x = w.x + Math.sin(h) * Math.max(v, Math.abs(steer) * 0.5) * 0.42 * dt;
  if (x > 1) {
    x = 1;
    h = Math.min(h, 0);
  } else if (x < -1) {
    x = -1;
    h = Math.max(h, 0);
  }
  return { x, h, z: w.z + Math.cos(h) * v * dt, v };
}

/** drag steering: where the finger is across the screen, −1 (left edge) … +1 (right edge), a dead middle */
export function dragSteer(px: number, W: number): number {
  const v = clamp(((px / Math.max(1, W)) * 2 - 1) * 1.35, -1, 1);
  return Math.abs(v) < 0.1 ? 0 : v;
}

/**
 * The feet: a step per beat while walking (two a beat jogging), so you stroll in time with the music. `phase` counts
 * steps; it runs at the pace's rate and, at walking speed, is drawn gently into line with the beat (`beat`, whole beats
 * since the downbeat) so the footfalls land on it.
 */
export function stepGait(phase: number, v: number, bps: number, beat: number, dt: number): number {
  if (v <= 0.01) {
    // standing: the feet settle onto the next footfall
    const next = Math.ceil(phase - 1e-6);
    return Math.min(next, phase + dt * 2.5);
  }
  const gait = v / WALK.walk; // 1 walking, ~1.9 jogging
  let p = phase + bps * gait * dt;
  if (gait < 1.3) {
    // phase-lock to the beat: the gap to the nearest beat, wrapped to −0.5 … 0.5 of a step
    let gap = (beat - p) % 1;
    if (gap > 0.5) gap -= 1;
    if (gap < -0.5) gap += 1;
    p += gap * Math.min(1, dt * 2.2);
  }
  return p;
}

/**
 * The body over a step: `lift` 0 on a footfall … 1 mid-step, `sway` −1 … 1 side to side (one foot then the other), `squash`
 * the little give as a foot lands. Jogging bounces higher.
 */
export function walkBob(phase: number, v: number): { lift: number; sway: number; squash: number } {
  const f = phase - Math.floor(phase);
  const amt = clamp(v / WALK.walk, 0, 2);
  const lift = Math.sin(f * Math.PI) * Math.min(1, amt) * (amt > 1.3 ? 1.6 : 1);
  const sway = Math.sin(phase * Math.PI) * Math.min(1, amt);
  const squash = Math.max(0, 1 - f * 6) * Math.min(1, amt);
  return { lift, sway, squash };
}

/** how wide one world unit across is drawn: wider on a wide screen */
export const walkXScale = (W: number, H: number) => 0.8 + 0.45 * clamp((W / H - 0.5) / 0.8, 0, 1);

/** world → screen: the point (x, height y) at depth dz ahead of the camera, with the horizon at `hz` of the height; null behind it */
export function walkProject(x: number, y: number, dz: number, camX: number, W: number, H: number, hz: number): { sx: number; sy: number; s: number } | null {
  if (dz <= 0.05) return null;
  // sideways the world is scaled from the height, but not so big that you stand off the bottom of the screen
  const f = Math.min(W, H * 0.62) * WALK.focal;
  const s = f / dz;
  return { sx: W / 2 + (x - camX) * s * walkXScale(W, H), sy: H * hz + (WALK.camH - y) * s, s };
}

export interface Booth {
  /** its number (from 0) */
  n: number;
  z: number;
  side: -1 | 1;
  x: number;
  /** which goods */
  goods: number;
}

/** the booths in [z0, z1): one every boothGap from boothFirst, on the right then the left in turn, the goods in turn */
export function boothsIn(z0: number, z1: number, goods: number): Booth[] {
  if (goods <= 0) return [];
  const out: Booth[] = [];
  const g = WALK.boothGap;
  for (let n = Math.max(0, Math.ceil((z0 - WALK.boothFirst) / g)); WALK.boothFirst + n * g < z1; n++) {
    const side = n % 2 ? -1 : 1;
    out.push({ n, z: WALK.boothFirst + n * g, side, x: side * WALK.boothX, goods: n % goods });
  }
  return out;
}

/** the booth coming up (the nearest whose front you have not passed), else null */
export const boothAhead = (z: number, goods: number, reach: number = WALK.far) => boothsIn(z - 0.6, z + reach, goods)[0] ?? null;

/** is this booth awake for you: just ahead (or right beside) and you on its side of the street */
export const atBooth = (w: Walker, b: Booth) => b.z - w.z <= WALK.wake && b.z - w.z >= -0.6 && w.x * b.side >= WALK.side;

/**
 * The gentle pull towards a booth coming up (only while you move): it draws you to stand in front of it, so walking on
 * down the middle is enough to meet everyone. Returns the x to add this step.
 */
export function boothPull(w: Walker, b: Booth | null, dt: number, steer = 0): number {
  if (!b || w.v < 0.2) return 0;
  const dz = b.z - w.z;
  // walking straight on (not steering) you drift over to meet it from anywhere; steering, only from its side or the
  // middle (steering away keeps you off it)
  if (dz < 0 || dz > 7) return 0;
  if (Math.abs(steer) > 0.1 && (w.x * b.side < -0.15 || steer * b.side < 0)) return 0;
  const target = b.side * 0.86;
  const d = target - w.x;
  // from the far side it has further to go: a little stronger
  const k = w.x * b.side < 0 ? 1.9 : 1;
  return clamp(d, -WALK.pull * k * dt, WALK.pull * k * dt) * clamp((7 - dz) / 4, 0, 1);
}

/** how far across the booth is from your line, as a −1 … 1 hint for the edge glow (0: you are on its side already) */
export const boothLean = (w: Walker, b: Booth) => (w.x * b.side >= WALK.side ? 0 : clamp((b.x - w.x) / 1.6, -1, 1));

/** a passer-by on the pavement: where (world x, z now), which picture, its height, which way it walks (+1 away) */
export interface Passer {
  x: number;
  z: number;
  pic: number;
  size: number;
  dir: -1 | 1;
  /** its step's phase (a little bob) */
  ph: number;
}

/**
 * the passers-by in [z0, z1) at time `t` (s): one in every `gap` of street on each side, strolling up or down the
 * pavement at their own pace (they wrap inside their own stretch, so they never bunch up); shared pastel figures
 * (client 2026-12-08: the street felt empty)
 */
export function passersIn(z0: number, z1: number, t: number, pics: number, gap = 3.6): Passer[] {
  const out: Passer[] = [];
  if (pics <= 0) return out;
  for (let i = Math.floor(z0 / gap) - 1; i * gap < z1 + gap; i++) {
    for (const side of [-1, 1] as const) {
      const r = hash01(i * 2 + (side > 0 ? 1 : 0) + 4271);
      if (r < 0.18) continue; // a few gaps, so it is not a parade
      const dir: -1 | 1 = hash01(i * 7 + side + 131) < 0.5 ? -1 : 1;
      const v = (0.45 + hash01(i * 3 + side + 77) * 0.5) * dir;
      const span = gap;
      const base = i * gap;
      const off = (((r * span + v * t) % span) + span) % span;
      const z = base + off;
      if (z < z0 || z >= z1) continue;
      out.push({ x: side * (1.48 + hash01(i + side * 13 + 5) * 0.22), z, pic: Math.floor(hash01(i * 5 + side + 19) * pics) % pics, size: 1.22 + hash01(i * 11 + side) * 0.22, dir, ph: r * 6.28 });
    }
  }
  return out;
}

export interface Prop {
  side: -1 | 1;
  z: number;
  /** 0 the heart lamp, 1 the cotton-candy tree */
  pic: 0 | 1;
  /** how far out (world x) and its size (world height) */
  x: number;
  size: number;
}

/** the lamps (just outside the booths) and the candy trees (further out) along both sides in [z0, z1), stable per slot */
export function propsIn(z0: number, z1: number): Prop[] {
  const out: Prop[] = [];
  const g = WALK.propGap;
  for (let i = Math.floor(z0 / g); i * g < z1; i++) {
    for (const side of [-1, 1] as const) {
      const r = hash01(i * 2 + (side > 0 ? 1 : 0) + 911);
      const z = i * g + (side > 0 ? g * 0.5 : 0) + r * 0.8;
      if (z < z0 || z >= z1) continue;
      const lamp = (i + (side > 0 ? 1 : 0)) % 2 === 0;
      out.push(lamp ? { side, z, pic: 0, x: side * 1.75, size: 2.1 } : { side, z, pic: 1, x: side * (2.05 + r * 0.6), size: 1.05 + r * 0.35 });
    }
  }
  return out;
}

/**
 * A gust of wind: `t` seconds since it began. It lifts you off your feet and sets you down again — 0 … 1 … 0 over
 * `GUST.len` seconds, a quick rise and a softer landing.
 */
export const GUST = { len: 2.1, height: 0.42, first: 9, every: 15, jitter: 5 } as const;
export function gustLift(t: number): number {
  if (t <= 0 || t >= GUST.len) return 0;
  const p = t / GUST.len;
  // rises in the first 40%, floats, comes down softly
  return p < 0.4 ? Math.sin((p / 0.4) * (Math.PI / 2)) : Math.cos(((p - 0.4) / 0.6) * (Math.PI / 2)) ** 1.6;
}

/** walking seconds until the gust after number `k` (the first a little after you start, then every ~15 s, varying) */
export const gustGap = (k: number) => (k === 0 ? GUST.first : GUST.every + (hash01(k * 41 + 3) - 0.5) * 2 * GUST.jitter);

// ── the balloons ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** a balloon on its string: where it is relative to the hand (px, up negative), its speed, its colour */
export interface Balloon {
  x: number;
  y: number;
  vx: number;
  vy: number;
  colour: string;
  /** seconds since it was tied on (it pops in) */
  age: number;
}

/** the bunch leans a little out to the side of the hand that holds it (off your head and the booth you stand at) */
export const FAN_LEAN = 0.24;
/** where a new balloon is tied in (a little spread so the bunch fans out): its rest angle off straight up for the i-th of n */
export const restAngle = (i: number, n: number) => FAN_LEAN + (n <= 1 ? 0 : (i / (n - 1) - 0.5) * Math.min(1.1, 0.24 * (n - 1)));

/** a balloon newly tied on: just above the hand, rising */
export const tieBalloon = (colour: string, i: number, n: number, len: number): Balloon => {
  const a = restAngle(i, n);
  return { x: Math.sin(a) * len * 0.3, y: -len * 0.3, vx: 0, vy: -len * 1.5, colour, age: 0 };
};

/**
 * A step of the bunch (in px, relative to the hand). Each balloon floats up (buoyancy), leans towards its own spot in the
 * fan, is pushed by the wind (`wind` px/s: the walker's movement against it, a gust's push), keeps off its neighbours,
 * and its string holds it at most `len` from the hand. Damped, so it sways and settles.
 */
export function stepBalloons(bs: Balloon[], len: number, wind: number, dt: number): Balloon[] {
  const n = bs.length;
  const out = bs.map((b) => ({ ...b }));
  for (let i = 0; i < n; i++) {
    const b = out[i];
    b.age += dt;
    const a = restAngle(i, n);
    const lift = len * 2.6;
    // up, towards its spot in the fan, and the wind
    b.vy += -lift * dt;
    b.vx += (Math.sin(a) * len - b.x) * 2.2 * dt + wind * 1.4 * dt;
    // neighbours push apart (a balloon's own size)
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const dx = b.x - out[j].x;
      const dy = b.y - out[j].y;
      const d = Math.hypot(dx, dy);
      const r = len * 0.32;
      if (d > 0.001 && d < r) {
        const f = ((r - d) / r) * len * 6 * dt;
        b.vx += (dx / d) * f;
        b.vy += (dy / d) * f * 0.5;
      }
    }
    b.vx *= Math.exp(-2.6 * dt);
    b.vy *= Math.exp(-2.6 * dt);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    // the string: never longer than len (pulled back to it, its outward speed dropped)
    const d = Math.hypot(b.x, b.y);
    const l = len * (0.86 + 0.14 * ((i * 0.37) % 1));
    if (d > l) {
      const ux = b.x / d;
      const uy = b.y / d;
      b.x = ux * l;
      b.y = uy * l;
      const out2 = b.vx * ux + b.vy * uy;
      if (out2 > 0) {
        b.vx -= out2 * ux;
        b.vy -= out2 * uy;
      }
    }
  }
  return out;
}

/** a balloon's three colours from a maker's colour: the body, its light side, its knot (darker) */
export function balloonColours(hex: string): { body: string; light: string; dark: string } {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0xff9ad5;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (t: number, to: number) => `rgb(${Math.round(r + (to - r) * t)},${Math.round(g + (to - g) * t)},${Math.round(b + (to - b) * t)})`;
  return { body: `rgb(${r},${g},${b})`, light: mix(0.6, 255), dark: mix(0.35, 40) };
}

/** whose balloons you hold: everyone met, in the order met, without repeats (yours first) */
export function bunchOf(own: string | null, met: readonly string[], colourOf: (id: string) => string): string[] {
  const out: string[] = [];
  if (own) out.push(own);
  const seen = new Set<string>();
  for (const id of met) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(colourOf(id));
  }
  return out;
}

/** a booth's card stays while you stand by it; it goes once you have walked on this far past it */
export const cardGone = (w: Walker, b: Booth) => w.z - b.z > 1.6;
