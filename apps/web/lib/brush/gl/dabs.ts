/**
 * The living-painting dab model (client 2026-12-13, 「背景を生きている絵に」): one dab = one brush sprite from the shared
 * atlas (public/brush), placed in STAGE pixels (the 1024×1536 home still), tinted, and moved by a few numbers that the
 * GPU turns into motion every frame. The CPU writes a layer's dabs once; after that a frame costs one uniform (the time).
 *
 * The same motion is written twice: here in JS (dabState — the canvas2D fallback, the benchmark's canvas path and the
 * tests) and in the vertex shader (glBrush.ts). Keep them in step.
 */
import type { BrushFrame } from '@/lib/brush/atlas';

export type Rgba = readonly [number, number, number, number];
export type DabBlend = 'normal' | 'add';

export interface Dab {
  frame: string;
  /** stage pixels (the still's own pixels) */
  x: number;
  y: number;
  /** drift, stage px a second (only inside a life cycle: the dab returns to x,y at the start of each cycle) */
  vx?: number;
  vy?: number;
  /** width in stage px; the height keeps the sprite's own shape unless given */
  w: number;
  h?: number;
  rot?: number;
  /** radians a second */
  spin?: number;
  /** straight colour 0..1, alpha included */
  colour: Rgba;
  /** life cycle: starts at t0, lasts `period` seconds, fades in/out over these fractions of it; period 0: always on */
  t0?: number;
  period?: number;
  fadeIn?: number;
  fadeOut?: number;
  /** sway: x moves amp·sin(freq·y0 + speed·t + phase); y moves 0.35·amp·sin(freq·x0 − 0.7·speed·t + 1.3·phase) */
  amp?: number;
  freq?: number;
  speed?: number;
  phase?: number;
  /** 0..1: how deep the travelling bright bands cut into the alpha */
  shimmer?: number;
  /** 0..1: how far the colour follows the layer palette as it cycles; huePhase: where in the cycle this dab starts */
  hue?: number;
  huePhase?: number;
}

export interface DabLayer {
  id: string;
  blend: DabBlend;
  /** redraws a second; under 60 the layer is drawn into its own texture that often and reused between (slow layers) */
  fps?: number;
  /** adaptive density never draws less than this share of the layer (a traced element's paint: thinning it shows holes) */
  minLod?: number;
  /**
   * Baked sway (client 2026-12-14, 水星が重い): every dab of the layer shares this one sway (the aurora's curtain), so the
   * layer is painted ONCE into a texture at rest and each frame that picture is bent by the same wave on a coarse grid —
   * one textured mesh a frame instead of thousands of dabs. phase = k·x (the dab's x). Life and drift are frozen in the bake.
   */
  warp?: { amp: number; freq: number; speed: number; k: number };
  /** consecutive layers with the same `share` draw into one texture (one composite a frame instead of one each) */
  share?: string;
  dabs: Dab[];
}

/** per-layer animation knobs (uniforms) */
export interface DabLook {
  /** the colour cycle, three stops (teal → violet → gold for the aurora) */
  palette: readonly [Rgba, Rgba, Rgba];
  /** palette cycles a second */
  hueSpeed: number;
  /** band travel speed (radians a second) */
  shimSpeed: number;
  alpha: number;
}

export const DEFAULT_LOOK: DabLook = {
  palette: [
    [0.3, 0.95, 0.8, 1],
    [0.62, 0.45, 0.95, 1],
    [1, 0.82, 0.45, 1],
  ],
  hueSpeed: 0.02,
  shimSpeed: 0.9,
  alpha: 1,
};

/** floats per dab in the instance buffer: pos(x,y,vx,vy) size(w,h,rot,spin) uv(u0,v0,u1,v1) col(rgba)
 *  life(t0,period,fadeIn,fadeOut) wave(amp,freq,speed,phase) fx(sheet,shimmer,hue,huePhase) */
export const DAB_FLOATS = 28;
export const SHIMMER_K = 0.035;
export const HUE_X = 0.0003;

export interface AtlasInfo {
  frames: Record<string, BrushFrame>;
  sheets: { w: number; h: number }[];
}

const fract = (v: number) => v - Math.floor(v);
const smooth = (a: number, b: number, v: number) => {
  if (b <= a) return v >= b ? 1 : 0;
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** a seeded shuffle, so the first n of a layer are an even sample of all of it (LOD draws a prefix) */
export function shuffled<T>(list: readonly T[], seed = 1): T[] {
  const out = list.slice();
  let s = seed >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** the instance buffer for one layer (dabs whose frame is missing are left out) */
export function packDabs(dabs: readonly Dab[], atlas: AtlasInfo): { data: Float32Array; count: number } {
  const data = new Float32Array(dabs.length * DAB_FLOATS);
  let n = 0;
  for (const d of dabs) {
    const f = atlas.frames[d.frame];
    const sh = f && atlas.sheets[f.s];
    if (!f || !sh) continue;
    const o = n * DAB_FLOATS;
    const h = d.h ?? (d.w * f.h) / f.w;
    data.set(
      [
        d.x, d.y, d.vx ?? 0, d.vy ?? 0,
        d.w, h, d.rot ?? 0, d.spin ?? 0,
        f.x / sh.w, f.y / sh.h, (f.x + f.w) / sh.w, (f.y + f.h) / sh.h,
        d.colour[0], d.colour[1], d.colour[2], d.colour[3],
        d.t0 ?? 0, d.period ?? 0, d.fadeIn ?? 0.25, d.fadeOut ?? 0.35,
        d.amp ?? 0, d.freq ?? 0, d.speed ?? 0, d.phase ?? 0,
        f.s, d.shimmer ?? 0, d.hue ?? 0, d.huePhase ?? 0,
      ],
      o,
    );
    n++;
  }
  return { data: n === dabs.length ? data : data.slice(0, n * DAB_FLOATS), count: n };
}

/** the palette colour at cycle position k (0..1, wraps): three stops, smooth between */
export function paletteAt(pal: DabLook['palette'], k: number): [number, number, number] {
  const u = fract(k) * 3;
  const i = Math.floor(u);
  const a = pal[i % 3];
  const b = pal[(i + 1) % 3];
  const t = smooth(0, 1, u - i);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export interface DabState {
  x: number;
  y: number;
  rot: number;
  alpha: number;
  rgb: [number, number, number];
}

/** where a dab is at time t (seconds) — the shader's motion, in JS */
export function dabState(d: Dab, t: number, look: DabLook = DEFAULT_LOOK): DabState {
  let x = d.x;
  let y = d.y;
  let a = d.colour[3] * look.alpha;
  const period = d.period ?? 0;
  if (period > 0) {
    const ph = fract((t - (d.t0 ?? 0)) / period);
    x += (d.vx ?? 0) * ph * period;
    y += (d.vy ?? 0) * ph * period;
    a *= smooth(0, d.fadeIn ?? 0.25, ph) * (1 - smooth(1 - (d.fadeOut ?? 0.35), 1, ph));
  }
  const amp = d.amp ?? 0;
  if (amp) {
    const f = d.freq ?? 0;
    const s = d.speed ?? 0;
    const p = d.phase ?? 0;
    x += amp * Math.sin(f * d.y + s * t + p);
    y += 0.35 * amp * Math.sin(f * d.x - 0.7 * s * t + 1.3 * p);
  }
  const sh = d.shimmer ?? 0;
  if (sh) a *= 1 - sh + sh * (0.5 + 0.5 * Math.sin(SHIMMER_K * x - look.shimSpeed * t + (d.huePhase ?? 0) * 3));
  let rgb: [number, number, number] = [d.colour[0], d.colour[1], d.colour[2]];
  const hue = d.hue ?? 0;
  if (hue) {
    const c = paletteAt(look.palette, (d.huePhase ?? 0) + t * look.hueSpeed + x * HUE_X);
    rgb = [rgb[0] + (c[0] - rgb[0]) * hue, rgb[1] + (c[1] - rgb[1]) * hue, rgb[2] + (c[2] - rgb[2]) * hue];
  }
  return { x, y, rot: (d.rot ?? 0) + (d.spin ?? 0) * t, alpha: Math.max(0, Math.min(1, a)), rgb };
}

/** object-fit: cover of the stage in a box: scale and offset (CSS px) */
export function coverFit(boxW: number, boxH: number, stageW = 1024, stageH = 1536) {
  const s = Math.max(boxW / stageW, boxH / stageH);
  return { s, ox: (boxW - stageW * s) / 2, oy: (boxH - stageH * s) / 2 };
}

/** adaptive density: the share of each layer to draw, from the recent frame time (ms). Steps down fast, up slowly. */
export function nextLod(lod: number, frameMs: number, o: { target?: number; min?: number } = {}) {
  const target = o.target ?? 1000 / 55;
  const min = o.min ?? 0.25;
  if (frameMs > target * 1.25) return Math.max(min, lod * 0.85);
  if (frameMs < target * 0.95) return Math.min(1, lod * 1.02);
  return lod;
}
