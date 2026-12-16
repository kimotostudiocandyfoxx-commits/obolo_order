/**
 * Mercury's light-jellyfish (lab, 2026-12-16): a few shared painted jellyfish (design/style-ac/jelly), moved in code.
 * Pure maths only (no DOM): the bell's pulse, propulsion, the tentacles as verlet chains, the tap's squeeze and turn.
 *
 * One jellyfish = one painted picture cut by scripts/jelly/build.py into the bell (with its rim ellipse) and a few
 * tentacle strips hanging straight down. Everything that moves is done here, per frame, at ¥0.
 */

export interface JellyStrip {
  /** rect in the tentacle atlas [x, y, w, h] (px) */
  r: [number, number, number, number];
  /** where that rect's top-left sits in the picture (picture px) */
  at: [number, number];
}
export interface JellyDef {
  id: string;
  /** Japanese name of the design */
  ja: string;
  src: string;
  /** the lit copy (inner light, painted brighter) */
  lit: string;
  w: number;
  h: number;
  /** the bell [x, y, w, h] (picture px) */
  bell: [number, number, number, number];
  /** the bowl's open rim: centre and radii (picture px) */
  rim: { cx: number; cy: number; rx: number; ry: number };
  /** the tentacle atlas: each tentacle cut by its own mask */
  tat: string;
  tents: JellyStrip[];
}

export const TENT_POINTS = 9;

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (x: number) => {
  const c = clamp(x);
  return c * c * (3 - 2 * c);
};

/** a small seeded random (mulberry32) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** a stable small hash of a string (a member id → design, phase …) */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** which shared design a member gets when they haven't chosen one */
export function designFor(memberId: string, count: number): number {
  return hash(memberId) % Math.max(1, count);
}

/**
 * The bell's squeeze over one pulse (u = 0..1 of the period): a quick contraction (peak at 0.17), a slower release,
 * a small over-relax (the bell opens wider than at rest, around 0.66), back to rest. 1 = fully contracted.
 */
export function squeeze(u: number): number {
  const x = ((u % 1) + 1) % 1;
  if (x < 0.17) return smooth(x / 0.17);
  if (x < 0.5) return 1 - smooth((x - 0.17) / 0.33);
  if (x < 0.66) return -0.28 * smooth((x - 0.5) / 0.16);
  return -0.28 * (1 - smooth((x - 0.66) / 0.34));
}

/** the bell's width / height scales for a squeeze k (volume kept: a narrower bell gets a little taller) */
export function bellScale(k: number, depth = 0.13): { sx: number; sy: number } {
  const sx = 1 - depth * k;
  return { sx, sy: Math.pow(1 / sx, 0.8) };
}

/** per-slice width scale: the skirt (bottom) contracts most, the top of the bowl the least */
export function sliceScale(sx: number, f: number): number {
  return 1 + (sx - 1) * (0.3 + 0.7 * f);
}

export interface Pt {
  x: number;
  y: number;
  px: number;
  py: number;
}

export interface JellyState {
  def: number;
  seed: number;
  /** rest position (CSS px; the bell's centre) and display scale (CSS px per picture px) */
  hx: number;
  hy: number;
  s: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  period: number;
  phase: number;
  /** tap time (s), -1 none */
  tapAt: number;
  k: number;
  sx: number;
  sy: number;
  /** the fake 3-D turn after a tap: -1..1 scale of the whole jelly on x */
  turn: number;
  light: number;
  tents: Pt[][];
  /** wander noise phases */
  w1: number;
  w2: number;
}

export function makeJelly(def: JellyDef, defIndex: number, seed: number, hx: number, hy: number, s: number): JellyState {
  const r = rng(seed);
  const st: JellyState = {
    def: defIndex,
    seed,
    hx,
    hy,
    s,
    x: hx,
    y: hy,
    vx: 0,
    vy: 0,
    angle: 0,
    period: 2.5 + r() * 1.1,
    phase: r(),
    tapAt: -1,
    k: 0,
    sx: 1,
    sy: 1,
    turn: 1,
    light: 0,
    tents: [],
    w1: r() * 10,
    w2: r() * 10,
  };
  const anchors = tentAnchors(def, st);
  st.tents = def.tents.map((t, i) => {
    const seg = (t.r[3] * s) / (TENT_POINTS - 1);
    const a = anchors[i];
    return Array.from({ length: TENT_POINTS }, (_, j) => ({ x: a.x, y: a.y + seg * j, px: a.x, py: a.y + seg * j }));
  });
  return st;
}

/** where each tentacle hangs from (CSS px), following the bell's squeeze, tilt and turn */
export function tentAnchors(def: JellyDef, st: JellyState): { x: number; y: number }[] {
  const [bx, by, bw, bh] = def.bell;
  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  const ca = Math.cos(st.angle);
  const sa = Math.sin(st.angle);
  return def.tents.map((t) => {
    // the strip's top centre, just inside the bell's lower edge
    // on the turn the anchors draw together and open again (never crossing over: no tangled tentacles)
    const lx = (t.at[0] + t.r[2] / 2 - cx) * sliceScale(st.sx, 1) * Math.max(0.3, Math.abs(st.turn)) * st.s;
    const ly = (t.at[1] - cy) * st.sy * st.s;
    return { x: st.x + lx * ca - ly * sa, y: st.y + lx * sa + ly * ca };
  });
}

export interface StepOpts {
  /** reduced motion: breathing light only, tentacles hang still */
  still?: boolean;
  /** how far the jelly may wander from home (CSS px) */
  roam?: number;
  /** phase step between neighbouring tentacles (default 1.7; strips that butt use a small one) */
  tentPhase?: number;
  /** tentacle wave strength (default 1) */
  tentWave?: number;
}

/** advance one jelly by dt seconds at time t (s) */
export function step(def: JellyDef, st: JellyState, t: number, dt: number, o: StepOpts = {}) {
  const d = Math.min(dt, 1 / 20);
  const u = (t / st.period + st.phase) % 1;
  if (o.still) {
    st.k = 0.08 * Math.sin(u * Math.PI * 2);
    const b = bellScale(st.k);
    st.sx = b.sx;
    st.sy = b.sy;
    st.light = 0.25 + 0.15 * Math.sin(u * Math.PI * 2);
    st.x = st.hx;
    st.y = st.hy;
    st.angle = 0;
    st.turn = 1;
    const an = tentAnchors(def, st);
    st.tents.forEach((ch, i) => {
      const seg = (def.tents[i].r[3] * st.s) / (TENT_POINTS - 1);
      ch.forEach((p, j) => {
        p.x = p.px = an[i].x;
        p.y = p.py = an[i].y + seg * j;
      });
    });
    return;
  }
  const kPrev = st.k;
  let k = squeeze(u);
  // the tap: an extra squeeze that rings like a spring, and a slow turn around (a fake 3-D spin)
  const tau = st.tapAt >= 0 ? t - st.tapAt : -1;
  let turn = 1;
  if (tau >= 0 && tau < 2.4) {
    k += 0.55 * Math.exp(-tau / 0.42) * Math.cos(tau * 13);
    const tt = clamp(tau / 1.1);
    const c = Math.cos(smooth(tt) * Math.PI * 2);
    // never a paper-thin sliver: the bell narrows to 55 %, then flips to its back side in one frame and opens again
    turn = Math.sign(c || 1) * Math.max(0.55, Math.abs(c));
  }
  st.k = k;
  st.turn = turn;
  const b = bellScale(k);
  st.sx = b.sx;
  st.sy = b.sy;
  // propulsion: thrust only while the bell closes, along the bell's up direction
  // U: the bell's width on screen — every force is sized by it, so a small jelly and a big one move alike
  const U = def.bell[2] * st.s;
  const dk = (k - kPrev) / Math.max(d, 1e-3);
  const thrust = Math.max(0, dk) * 0.42 * U;
  const upx = Math.sin(st.angle);
  const upy = -Math.cos(st.angle);
  st.vx += upx * thrust * d;
  st.vy += upy * thrust * d;
  if (tau >= 0 && tau < 0.25) st.vy -= 1.6 * U * d;
  // sinking slowly, water drag, a soft pull home, a lazy wander
  const roam = o.roam ?? 40;
  const wx = st.hx + Math.sin(t * 0.13 + st.w1) * roam + Math.sin(t * 0.07 + st.w2) * roam * 0.5;
  const wy = st.hy + Math.sin(t * 0.11 + st.w2) * roam * 0.35;
  st.vy += 0.06 * U * d;
  st.vx += (wx - st.x) * 1.4 * d;
  st.vy += (wy - st.y) * 2.6 * d;
  const drag = Math.exp(-2.2 * d);
  st.vx *= drag;
  st.vy *= drag;
  st.x += st.vx * d;
  st.y += st.vy * d;
  // lean into the drift a little, rock gently
  const lean = clamp(st.vx / (0.7 * U + 1e-3), -1, 1) * 0.22 + Math.sin(t * 0.8 + st.w1) * 0.04;
  st.angle += (lean - st.angle) * (1 - Math.exp(-3 * d));
  // the inner light breathes, and brightens as the bell closes
  st.light = clamp(0.18 + 0.12 * Math.sin(t * 0.9 + st.w2) + 0.45 * Math.max(0, k));
  // tentacles: verlet, pinned to the bell, trailing behind, a wave travelling down each one
  const an = tentAnchors(def, st);
  const grav = 5 * U;
  st.tents.forEach((ch, i) => {
    const seg = (def.tents[i].r[3] * st.s) / (TENT_POINTS - 1);
    const ph = st.w1 + i * (o.tentPhase ?? 1.7);
    for (let j = 1; j < ch.length; j++) {
      const p = ch[j];
      const vx = (p.x - p.px) * 0.965;
      const vy = (p.y - p.py) * 0.965;
      p.px = p.x;
      p.py = p.y;
      const wave = Math.sin(t * 2.2 - j * 0.65 + ph) * 2.4 * (o.tentWave ?? 1) * U * (j / ch.length);
      p.x += vx + wave * d * d;
      p.y += vy + grav * d * d;
    }
    ch[0].x = ch[0].px = an[i].x;
    ch[0].y = ch[0].py = an[i].y;
    for (let it = 0; it < 3; it++) {
      for (let j = 1; j < ch.length; j++) {
        const a = ch[j - 1];
        const p = ch[j];
        const dx = p.x - a.x;
        const dy = p.y - a.y;
        const len = Math.hypot(dx, dy) || 1e-3;
        const diff = (len - seg) / len;
        if (j === 1) {
          p.x -= dx * diff;
          p.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          p.x -= dx * diff * 0.5;
          p.y -= dy * diff * 0.5;
        }
      }
    }
  });
}

/** hit test: is (x, y) on this jelly's bell (CSS px)? */
export function hitBell(def: JellyDef, st: JellyState, x: number, y: number): boolean {
  const [, , bw, bh] = def.bell;
  const dx = (x - st.x) / ((bw / 2) * st.s * 1.1);
  const dy = (y - st.y) / ((bh / 2) * st.s * 1.15);
  return dx * dx + dy * dy <= 1;
}
