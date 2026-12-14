/**
 * The code aurora (client 2026-12-13): the painted aurora is taken out of Mercury's sky (a mask edit → the clean
 * plate) and redrawn as layered brush ribbons — thousands of small painted dabs from the shared atlas along flowing
 * curtain curves. Teal at the hem, violet higher up, a little gold in the hem now and then; the colour drifts round
 * that cycle, bright bands run along the curtains, the ends and the tops fade out, and the whole thing sways slowly.
 * Positions are in the still's own pixels (1024×1536).
 */
import type { BrushFrame } from '@/lib/brush/atlas';
import type { Dab, DabLayer, DabLook, Rgba } from './dabs';

type Pt = readonly [number, number];

export interface Curtain {
  /** the hem (the curtain's lower edge), left to right */
  hem: readonly Pt[];
  /** ray height at the middle (stage px) */
  height: number;
  /** a share of the dabs */
  weight: number;
  /** 0: teal-led, 1: violet-led */
  tone: number;
  sway: { amp: number; freq: number; speed: number; phase: number };
  /** the rays lean this way (radians from straight up) */
  lean: number;
}

/** Mercury: the moon sits at (720, 216); the castles' skyline is lower than y 560 */
export const MERCURY_CURTAINS: Curtain[] = [
  { hem: [[-80, 150], [120, 215], [300, 330], [480, 385], [660, 345], [840, 250], [1100, 200]], height: 270, weight: 0.5, tone: 0.15, sway: { amp: 16, freq: 0.006, speed: 0.42, phase: 0 }, lean: 0.28 },
  { hem: [[-60, 40], [200, 90], [420, 190], [620, 215], [830, 120], [1090, 40]], height: 170, weight: 0.36, tone: 0.75, sway: { amp: 12, freq: 0.005, speed: 0.33, phase: 2.1 }, lean: 0.2 },
  { hem: [[260, 455], [420, 492], [580, 482], [730, 432]], height: 110, weight: 0.14, tone: 0.3, sway: { amp: 10, freq: 0.007, speed: 0.5, phase: 4.0 }, lean: 0.32 },
];

export const MERCURY_MOON = { x: 720, y: 216, r: 92 };

export const AURORA_LOOK: DabLook = {
  palette: [
    [0.32, 1, 0.78, 1],
    [0.66, 0.46, 1, 1],
    [1, 0.8, 0.46, 1],
  ],
  hueSpeed: 0.018,
  shimSpeed: 0.8,
  alpha: 1,
};

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
}

/** Catmull-Rom along the hem: point and unit tangent at s (0..1) */
export function hemAt(hem: readonly Pt[], s: number): { p: [number, number]; t: [number, number] } {
  const n = hem.length - 1;
  const u = Math.max(0, Math.min(0.99999, s)) * n;
  const i = Math.floor(u);
  const f = u - i;
  const p0 = hem[Math.max(0, i - 1)];
  const p1 = hem[i];
  const p2 = hem[i + 1];
  const p3 = hem[Math.min(n, i + 2)];
  const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
  const dr = (a: number, b: number, c: number, d: number) => 0.5 * (-a + c + 2 * (2 * a - 5 * b + 4 * c - d) * f + 3 * (-a + 3 * b - 3 * c + d) * f * f);
  const tx = dr(p0[0], p1[0], p2[0], p3[0]);
  const ty = dr(p0[1], p1[1], p2[1], p3[1]);
  const len = Math.hypot(tx, ty) || 1;
  return { p: [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])], t: [tx / len, ty / len] };
}

const mix = (a: readonly number[], b: readonly number[], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const TEAL: Rgba = [0.22, 0.98, 0.66, 1];
const VIOLET: Rgba = [0.68, 0.48, 1, 1];
const GOLD: Rgba = [1, 0.82, 0.5, 1];
const HEM: Rgba = [0.75, 1, 0.92, 1];

export interface AuroraOpts {
  /** total dabs (curtains + stars) */
  total?: number;
  seed?: number;
  curtains?: Curtain[];
  moon?: { x: number; y: number; r: number } | null;
  byKind: Record<string, string[]>;
  frames: Record<string, BrushFrame>;
}

/** the share of the total each layer takes */
export const AURORA_SPLIT = { glow: 0.08, body: 0.4, rays: 0.22, hem: 0.12, glints: 0.12, stars: 0.06 };

const DEEP: Rgba = [0.08, 0.62, 0.5, 1];
const MINT: Rgba = [0.55, 1, 0.82, 1];

/** the aurora as dab layers, back to front:
 *  glow   soft S-shaped aurora wisps, big and faint (additive)
 *  body   palette-knife strokes standing up along the curtain — the paint itself (normal blending, like the still)
 *  rays   long thin strokes, the bright vertical rays (additive)
 *  hem    knife strokes along the lower edge, the brightest part, now and then gold
 *  glints motes and sparkles that come and go; stars: a slow layer, twinkling */
export function auroraLayers(o: AuroraOpts): DabLayer[] {
  const total = o.total ?? 6000;
  const R = rng(o.seed ?? 11);
  const curtains = o.curtains ?? MERCURY_CURTAINS;
  const moon = o.moon === undefined ? MERCURY_MOON : o.moon;
  const pick = (kind: string) => {
    const list = o.byKind[kind] ?? [];
    return list[Math.floor(R() * list.length)] ?? list[0];
  };
  const clearOfMoon = (x: number, y: number) => {
    if (!moon) return 1;
    const d = Math.hypot(x - moon.x, y - moon.y);
    const t = Math.max(0, Math.min(1, (d - moon.r * 0.95) / (moon.r * 0.6)));
    return t * t * (3 - 2 * t);
  };
  const W = curtains.reduce((n, c) => n + c.weight, 0);
  const share = (n: number, c: Curtain) => Math.round((n * c.weight) / W);

  const glow: Dab[] = [];
  const body: Dab[] = [];
  const rays: Dab[] = [];
  const hem: Dab[] = [];
  const glints: Dab[] = [];
  const stars: Dab[] = [];

  curtains.forEach((c, ci) => {
    const sway = () => ({ amp: c.sway.amp * (0.85 + R() * 0.3), freq: c.sway.freq, speed: c.sway.speed, phase: c.sway.phase + (R() - 0.5) * 0.3 });
    const up: [number, number] = [Math.sin(c.lean), -Math.cos(c.lean)];
    const ends = (s: number) => Math.pow(Math.sin(Math.PI * s), 0.6);
    const heightAt = (s: number) => c.height * (0.55 + 0.45 * Math.sin(Math.PI * s)) * (0.85 + R() * 0.3);
    /** teal at the hem → violet at the top; the curtain's tone leans it one way */
    const colourAt = (v: number) => {
      const base = mix(mix(DEEP, TEAL, 0.45 + R() * 0.55), VIOLET, Math.min(1, Math.max(0, v * 1.9 - 0.2 + c.tone * 0.75)));
      return mix(base, MINT, R() < 0.2 ? 0.45 : 0);
    };
    const place = (s: number, v: number, H: number, along = 0): [number, number] => {
      const { p } = hemAt(c.hem, s);
      return [p[0] + up[0] * (H * v + along), p[1] + up[1] * (H * v + along)];
    };

    for (let i = 0; i < share(total * AURORA_SPLIT.glow, c); i++) {
      const s = R();
      const H = heightAt(s);
      const [x, y] = place(s, 0.25 + R() * 0.3, H);
      glow.push({ frame: pick(R() < 0.6 ? 'aurora' : 'smoke'), x, y, w: 50 + R() * 50, h: H * (0.7 + R() * 0.4), rot: c.lean + (R() - 0.5) * 0.2, colour: [...colourAt(0.35), 0.06 * ends(s) * clearOfMoon(x, y)], ...sway(), shimmer: 0.5, hue: 0.35, huePhase: ci * 0.12 + R() * 0.08, t0: R() * 20, period: 10 + R() * 8, fadeIn: 0.3, fadeOut: 0.4 });
    }
    for (let i = 0; i < share(total * AURORA_SPLIT.body, c); i++) {
      const s = R();
      const H = heightAt(s);
      const v = Math.pow(R(), 1.9);
      const len = 60 + R() * 120 * (1 - v * 0.4);
      const [x, y] = place(s, v * 0.9, H, len * 0.4);
      const a = (0.26 + R() * 0.3) * ends(s) * Math.pow(1 - v, 0.8) * clearOfMoon(x, y);
      body.push({ frame: pick(R() < 0.8 ? 'dry' : 'mid'), x, y, w: len, rot: -Math.PI / 2 + c.lean + (R() - 0.5) * 0.1, colour: [...colourAt(v), a], ...sway(), shimmer: 0.45, hue: 0.3, huePhase: ci * 0.12 + R() * 0.08, t0: R() * 20, period: 8 + R() * 8, fadeIn: 0.3, fadeOut: 0.4 });
    }
    for (let i = 0; i < share(total * AURORA_SPLIT.rays, c); i++) {
      const s = R();
      const H = heightAt(s);
      const v = Math.pow(R(), 1.5);
      const len = 80 + R() * 150 * (1 - v * 0.5);
      const [x, y] = place(s, v * 0.85, H, len * 0.45);
      const a = (0.14 + R() * 0.22) * ends(s) * Math.pow(1 - v, 1.1) * clearOfMoon(x, y);
      rays.push({ frame: pick(R() < 0.5 ? 'ray' : 'thin'), x, y, w: len, h: 6 + R() * 9, rot: -Math.PI / 2 + c.lean + (R() - 0.5) * 0.08, colour: [...mix(colourAt(v), MINT, 0.35), a], ...sway(), shimmer: 0.75, hue: 0.45, huePhase: ci * 0.12 + R() * 0.1, t0: R() * 20, period: 5 + R() * 6, fadeIn: 0.25, fadeOut: 0.45, vy: -3 - R() * 5 });
    }
    for (let i = 0; i < share(total * AURORA_SPLIT.hem, c); i++) {
      const s = R();
      const { p, t } = hemAt(c.hem, s);
      const gold = R() < 0.16;
      const x = p[0] + (R() - 0.5) * 10;
      const y = p[1] + (R() - 0.4) * 16;
      const a = (0.1 + R() * 0.18) * ends(s) * clearOfMoon(x, y);
      hem.push({ frame: pick('dry'), x, y, w: 30 + R() * 50, rot: Math.atan2(t[1], t[0]) + (R() - 0.5) * 0.2, colour: [...(gold ? mix(GOLD, HEM, 0.15) : mix(HEM, TEAL, R() * 0.5)), a], ...sway(), shimmer: 0.55, hue: gold ? 0.1 : 0.2, huePhase: R(), t0: R() * 20, period: 4 + R() * 5, fadeIn: 0.3, fadeOut: 0.4 });
    }
    for (let i = 0; i < share(total * AURORA_SPLIT.glints, c); i++) {
      const s = R();
      const H = heightAt(s);
      const v = Math.pow(R(), 1.8) * 0.8;
      const [x0, y] = place(s, v, H);
      const x = x0 + (R() - 0.5) * 14;
      const sp = R() < 0.25;
      const a = (sp ? 0.5 : 0.3 + R() * 0.3) * ends(s) * clearOfMoon(x, y);
      glints.push({ frame: pick(sp ? 'sparkle' : 'mote'), x, y, w: sp ? 8 + R() * 9 : 5 + R() * 8, rot: R() * 6.28, spin: (R() - 0.5) * 0.4, colour: [...(R() < 0.12 ? mix(GOLD, GOLD, 0) : mix(HEM, colourAt(v), 0.4)), a], ...sway(), hue: 0.25, huePhase: R(), t0: R() * 20, period: 2 + R() * 4, fadeIn: 0.35, fadeOut: 0.5, vy: -3 - R() * 6 });
    }
  });

  const nStars = Math.round(total * AURORA_SPLIT.stars);
  for (let i = 0; i < nStars; i++) {
    const x = R() * 1024;
    const y = Math.pow(R(), 1.2) * 600;
    if (moon && Math.hypot(x - moon.x, y - moon.y) < moon.r * 1.25) continue;
    const big = R() < 0.12;
    stars.push({ frame: pick(big ? 'star' : 'glitter'), x, y, w: big ? 9 + R() * 7 : 4 + R() * 4, rot: R() * 6.28, colour: [0.92, 0.95, 1, 0.55 + R() * 0.4], t0: R() * 20, period: 3 + R() * 5, fadeIn: 0.45, fadeOut: 0.45 });
  }

  return [
    { id: 'stars', blend: 'add', fps: 20, dabs: stars },
    { id: 'glow', blend: 'add', dabs: glow },
    { id: 'body', blend: 'normal', dabs: body },
    { id: 'rays', blend: 'add', dabs: rays },
    { id: 'hem', blend: 'add', dabs: hem },
    { id: 'glints', blend: 'add', dabs: glints },
  ];
}

export const auroraLooks = (layers: DabLayer[]): Record<string, DabLook> => Object.fromEntries(layers.map((l) => [l.id, AURORA_LOOK]));
