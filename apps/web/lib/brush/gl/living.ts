/**
 * Living painting (client 2026-12-14, 「消してから、コードの筆で描きなおす」): what each home's painting does, as plain data in
 * stages.ts (`living`), turned here into dab layers for the WebGL brush (GlBrushLayer).
 *
 * Two kinds of element:
 * - TRACED: a painted element that would look wrong if it moved in place (an aurora, a light shaft, a lamp's glow, the light
 *   on water) is taken out of the still by a mask edit (the clean plate, `living.plate`) and traced from the original by
 *   scripts/living/trace.py — the strokes' places, angles and sampled colours (public/ac/living/<planet>-<name>.json). Here
 *   they are painted again with the brush, so the code element has the painted one's shape and colours, and moves.
 * - ADDED: life that only adds (falling leaves, rising bubbles, spray, embers, snow, mist, glints), drawn over the painting.
 *
 * Places are in the still's own pixels (1024×1536). Everything moves in the shader (dabs.ts); a frame costs the CPU one uniform.
 */
import type { BrushFrame, BrushKind } from '@/lib/brush/atlas';
import { rng } from './aurora';
import type { Dab, DabBlend, DabLayer, DabLook } from './dabs';

type Rect = readonly [number, number, number, number];
type Rgb = readonly [number, number, number];

/** how a traced element moves */
export type TracedMotion =
  /** curtains that sway as one, bright bands running along them, rays rising, the hem glinting */
  | 'aurora'
  /** a shaft or glow that breathes slowly, dust drifting in it */
  | 'light'
  /** light on water: the strokes slide sideways a little and glitter */
  | 'water'
  /** a flame or lamp glow: quick small flicker */
  | 'flicker'
  /** turns slowly round a centre (a swirl of light) */
  | 'swirl';

export interface TracedSpec {
  kind: 'traced';
  id: string;
  /** public/ac/living/<planet>-<name>.json from trace.py */
  src: string;
  motion: TracedMotion;
  /** 0..1 how strongly it moves (default 1) */
  move?: number;
  /** the stroke sprites (default dry/mid/knife) */
  brush?: BrushKind[];
  /** a soft glow under it (additive) from the strongest strokes; 0 none (default 0.5) */
  glow?: number;
  /** bright additive strokes over it that shimmer; 0 none (default 0.6) */
  light?: number;
  /** the swirl's centre (motion 'swirl') */
  centre?: readonly [number, number];
  /** a palette to drift the colour toward, a little (aurora: teal → violet → gold) */
  palette?: readonly [Rgb, Rgb, Rgb];
  /** how far the colour follows that palette (default 0.12: mostly the painting's own) */
  hue?: number;
}

/** life that only adds, inside a box */
export interface AddedSpec {
  kind: 'fall' | 'rise' | 'drift' | 'twinkle' | 'flicker' | 'ripple' | 'spray' | 'mist';
  id: string;
  rect: Rect;
  n: number;
  brush: BrushKind[];
  colours: readonly Rgb[];
  /** size range (stage px) */
  size: readonly [number, number];
  alpha?: readonly [number, number];
  /** px a second (fall/rise/drift/spray): the main speed; wind: sideways */
  speed?: number;
  wind?: number;
  /** seconds a life lasts (default from the kind) */
  life?: number;
  blend?: DabBlend;
  /** sway amplitude (px) */
  sway?: number;
  /** spots the dabs start from instead of anywhere in the rect (flames, splashes, lamps): [x, y, spread] */
  spots?: readonly (readonly [number, number, number])[];
  /** front: drawn over the figures (a light canvas2D layer), else behind them with the painting */
  front?: boolean;
}

export type LivingSpec = TracedSpec | AddedSpec;

export interface Living {
  /** the still with the traced elements taken out (mask edit); the home shows this instead of the painting */
  plate?: string;
  layers: LivingSpec[];
}

/** the traced file (trace.py) */
export interface TraceFile {
  w: number;
  h: number;
  d: number[];
}
const COLS = 9;

const STROKE: BrushKind[] = ['knife', 'knife', 'knife', 'bold'];

export interface BuildCtx {
  byKind: Record<string, string[]>;
  frames: Record<string, BrushFrame>;
  /** traced files by src */
  traces: Record<string, TraceFile | undefined>;
  /** 0..1 a share of the dabs (low-end / fallback) */
  density?: number;
  seed?: number;
}

const mixc = (a: Rgb, b: Rgb, t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lift = (c: Rgb, k: number): [number, number, number] => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

export function livingLayers(spec: Living, ctx: BuildCtx, front = false): DabLayer[] {
  const out: DabLayer[] = [];
  spec.layers.forEach((l, i) => {
    if (!!(l.kind !== 'traced' && l.front) !== front) return;
    if (l.kind === 'traced') out.push(...tracedLayers(l, ctx, (ctx.seed ?? 3) + i * 97));
    else out.push(addedLayer(l, ctx, (ctx.seed ?? 3) + i * 97));
  });
  return out;
}

export function livingLooks(spec: Living, layers: DabLayer[]): Record<string, DabLook> {
  const looks: Record<string, DabLook> = {};
  for (const l of layers) {
    const owner = spec.layers.find((s) => l.id === s.id || l.id.startsWith(`${s.id}:`));
    const pal = owner?.kind === 'traced' ? owner.palette : undefined;
    const motion = owner?.kind === 'traced' ? owner.motion : undefined;
    looks[l.id] = {
      palette: pal ? [[...pal[0], 1], [...pal[1], 1], [...pal[2], 1]] : [[0.32, 1, 0.78, 1], [0.66, 0.46, 1, 1], [1, 0.8, 0.46, 1]],
      hueSpeed: 0.012,
      shimSpeed: motion === 'aurora' ? 0.7 : motion === 'water' ? 1.1 : 0.5,
      alpha: 1,
    };
  }
  return looks;
}

function picker(ctx: BuildCtx, R: () => number) {
  return (kinds: readonly BrushKind[]) => {
    const k = kinds[Math.floor(R() * kinds.length)];
    const list = ctx.byKind[k] ?? ctx.byKind.mid ?? [];
    return list[Math.floor(R() * list.length)] ?? list[0];
  };
}

/** a traced element painted again: body (normal, its own colours) + glow + light (additive) + glints */
export function tracedLayers(s: TracedSpec, ctx: BuildCtx, seed: number): DabLayer[] {
  const tf = ctx.traces[s.src];
  if (!tf) return [];
  const R = rng(seed);
  const pick = picker(ctx, R);
  const mv = s.move ?? 1;
  const dens = ctx.density ?? 1;
  const hue = s.hue ?? 0.12;
  const body: Dab[] = [];
  const under: Dab[] = [];
  const glow: Dab[] = [];
  const light: Dab[] = [];
  const glints: Dab[] = [];
  const brush = s.brush ?? STROKE;
  const gK = s.glow ?? 0.5;
  const lK = s.light ?? 0.6;
  const [cx, cy] = s.centre ?? [512, 400];

  /** the motion each stroke of the element shares (so the element moves as one piece) */
  const motion = (x: number, y: number): Partial<Dab> => {
    switch (s.motion) {
      case 'aurora':
        // the curtain sways as one long wave; a slower second wave is folded in through the phase of each stroke's height
        return { amp: 11 * mv, freq: 0.0062, speed: 0.36, phase: 0.0025 * x, shimmer: 0.32, hue, huePhase: x * 0.0004 + y * 0.0003 };
      case 'light':
        return { amp: 3 * mv, freq: 0.004, speed: 0.22, phase: 0, shimmer: 0.4 * mv, hue, huePhase: R() * 0.1 };
      case 'water':
        return { amp: 4 * mv, freq: 0.05, speed: 0.9, phase: R() * 0.4, shimmer: 0.55 * mv, hue, huePhase: R() * 0.2 };
      case 'flicker':
        return { amp: 1.5 * mv, freq: 0.08, speed: 5.5, phase: R() * 6, shimmer: 0.3 * mv, hue, huePhase: R() };
      case 'swirl': {
        const a = Math.atan2(y - cy, x - cx);
        return { amp: 5 * mv, freq: 0.01, speed: 0.4, phase: a * 2, shimmer: 0.45 * mv, hue, huePhase: a / 6.283 };
      }
    }
  };

  const d = tf.d;
  const n = Math.floor(d.length / COLS);
  for (let i = 0; i < n; i++) {
    if (dens < 1 && R() > dens) continue;
    const o = i * COLS;
    const x = d[o];
    const y = d[o + 1];
    const len = d[o + 2];
    const rot = d[o + 3] / 100;
    const c: Rgb = [d[o + 4] / 255, d[o + 5] / 255, d[o + 6] / 255];
    const st = d[o + 7] / 100;
    const lum = d[o + 8] / 100;
    const m = motion(x, y);
    // body: the painting's own stroke, its own colour (lifted a little: the sprite's ridges darken it), in two coats —
    // the darker strokes under, the lighter over, as the painting was laid; a few slow lives so the paint seems to breathe
    const coat = lum < 0.42 ? under : body;
    const bc = lift(c, 1.22);
    // the paint itself does not flicker: no bands on it (the light layer carries them), only the motion
    const paint = { ...m, shimmer: 0 };
    coat.push({ frame: pick(brush), x, y, w: len, h: len * 0.36, rot, colour: [...bc, Math.min(1, 0.7 + st * 0.4)], ...paint });
    // a second, offset copy where the element is strong, so the cover builds up as in the painting
    if (st > 0.7 && R() < 0.2) coat.push({ frame: pick(brush), x: x + (R() - 0.5) * 5, y: y + (R() - 0.5) * 8, w: len * 0.8, h: len * 0.34, rot: rot + (R() - 0.5) * 0.08, colour: [...bc, 0.75 * st], ...paint, t0: R() * 30, period: 14 + R() * 10, fadeIn: 0.3, fadeOut: 0.3 });
    if (gK > 0 && st > 0.5 && R() < 0.07) glow.push({ frame: pick(['smoke', 'veil', 'bloom']), x, y, w: 70 + R() * 70, rot: rot + Math.PI / 2, colour: [...lift(c, 1.15), 0.07 * gK * st], ...m, shimmer: 0.2, t0: R() * 20, period: 9 + R() * 8, fadeIn: 0.4, fadeOut: 0.4 });
    if (lK > 0 && lum > 0.45 && st > 0.4 && R() < 0.55) {
      const up = s.motion === 'aurora' ? { vx: Math.cos(rot) * 3, vy: Math.sin(rot) * 3 } : {};
      light.push({ frame: pick(s.motion === 'water' ? ['thin', 'trail'] : ['ray', 'thin']), x, y, w: len * (1.1 + R() * 0.8), h: 4 + R() * 5, rot, colour: [...lift(mixc(c, [1, 1, 1], 0.25), 1.2), (0.12 + R() * 0.16) * lK * st], ...m, ...up, shimmer: 0.85, t0: R() * 20, period: 4 + R() * 5, fadeIn: 0.3, fadeOut: 0.45 });
    }
    if (st > 0.5 && lum > 0.5 && R() < 0.035) glints.push({ frame: pick(R() < 0.3 ? ['sparkle'] : ['mote', 'glitter']), x: x + (R() - 0.5) * 10, y, w: 5 + R() * 8, rot: R() * 6.28, spin: (R() - 0.5) * 0.5, colour: [...lift(mixc(c, [1, 1, 1], 0.5), 1.1), 0.5 + R() * 0.3], amp: m.amp, freq: m.freq, speed: m.speed, phase: m.phase, vy: s.motion === 'aurora' ? -4 : -1.5, t0: R() * 20, period: 2.5 + R() * 3.5, fadeIn: 0.35, fadeOut: 0.5 });
  }
  const id = s.id;
  return [
    ...(glow.length ? [{ id: `${id}:glow`, blend: 'add' as const, dabs: glow }] : []),
    { id: `${id}:under`, blend: 'normal' as const, minLod: 0.85, fps: 30, dabs: under },
    { id: `${id}:body`, blend: 'normal' as const, minLod: 0.85, fps: 30, dabs: body },
    ...(light.length ? [{ id: `${id}:light`, blend: 'add' as const, dabs: light }] : []),
    ...(glints.length ? [{ id: `${id}:glints`, blend: 'add' as const, dabs: glints }] : []),
  ];
}

const LIFE: Record<AddedSpec['kind'], number> = { fall: 10, rise: 7, drift: 16, twinkle: 3.5, flicker: 0.9, ripple: 3.2, spray: 2.2, mist: 18 };

/** life that only adds */
export function addedLayer(s: AddedSpec, ctx: BuildCtx, seed: number): DabLayer {
  const R = rng(seed);
  const pick = picker(ctx, R);
  const [x0, y0, x1, y1] = s.rect;
  const life = s.life ?? LIFE[s.kind];
  const sp = s.speed ?? 0;
  const wind = s.wind ?? 0;
  const n = Math.round(s.n * (ctx.density ?? 1));
  const dabs: Dab[] = [];
  const [a0, a1] = s.alpha ?? [0.45, 0.85];
  for (let i = 0; i < n; i++) {
    const spot = s.spots?.[Math.floor(R() * s.spots.length)];
    let x = spot ? spot[0] + (R() - 0.5) * 2 * spot[2] : x0 + R() * (x1 - x0);
    let y = spot ? spot[1] + (R() - 0.5) * spot[2] : y0 + R() * (y1 - y0);
    const z = R();
    const w = s.size[0] + (s.size[1] - s.size[0]) * (s.kind === 'fall' ? z : R());
    const c = s.colours[Math.floor(R() * s.colours.length)];
    const a = a0 + (a1 - a0) * R();
    const per = life * (0.7 + R() * 0.6);
    const base: Dab = { frame: pick(s.brush), x, y, w, rot: R() * 6.28, colour: [...c, a], t0: R() * per * 4, period: per };
    switch (s.kind) {
      case 'fall': {
        // nearer (bigger) ones fall faster; they start above and fall through the box
        const v = sp * (0.6 + 0.8 * z);
        y = y0 + (R() - 0.6) * (y1 - y0);
        dabs.push({ ...base, y, vx: wind * (0.6 + R() * 0.8), vy: v, spin: (R() - 0.5) * 1.6, amp: s.sway ?? 14, freq: 0.02, speed: 1 + R(), phase: R() * 6, fadeIn: 0.12, fadeOut: 0.2 });
        break;
      }
      case 'rise':
        dabs.push({ ...base, vx: wind * (0.5 + R()), vy: -sp * (0.6 + 0.8 * R()), spin: (R() - 0.5) * 0.8, amp: s.sway ?? 4, freq: 0.05, speed: 2 + R() * 2, phase: R() * 6, fadeIn: 0.15, fadeOut: 0.35 });
        break;
      case 'spray':
        dabs.push({ ...base, vx: (R() - 0.5) * sp + wind, vy: -sp * (0.3 + R() * 0.7), spin: (R() - 0.5), fadeIn: 0.1, fadeOut: 0.6 });
        break;
      case 'drift':
      case 'mist':
        dabs.push({ ...base, rot: (R() - 0.5) * 0.3, vx: (wind || sp) * (0.6 + R() * 0.8), vy: (R() - 0.5) * 2, amp: s.sway ?? 6, freq: 0.01, speed: 0.3, phase: R() * 6, fadeIn: 0.35, fadeOut: 0.4 });
        break;
      case 'twinkle':
        dabs.push({ ...base, spin: (R() - 0.5) * 0.6, fadeIn: 0.4, fadeOut: 0.5 });
        break;
      case 'flicker':
        // a flame: short strokes born at the spot, rising and thinning, quick
        x = spot ? spot[0] + (R() - 0.5) * spot[2] : x;
        dabs.push({ ...base, x, rot: -Math.PI / 2 + (R() - 0.5) * 0.4, vy: -sp * (0.6 + R() * 0.8), vx: (R() - 0.5) * 4, fadeIn: 0.15, fadeOut: 0.6 });
        break;
      case 'ripple':
        dabs.push({ ...base, rot: (R() - 0.5) * 0.06, h: w * 0.28, vx: (R() - 0.5) * 3, fadeIn: 0.35, fadeOut: 0.5 });
        break;
    }
  }
  return { id: s.id, blend: s.blend ?? 'add', fps: s.kind === 'mist' ? 30 : undefined, dabs };
}
