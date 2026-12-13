/**
 * client 2026-12-13 (4) — the screen wipe as a Van Gogh-like paint-over. The client saw the old wipe (one huge stroke sprite
 * stretched across the screen, cut into straight bands) look cheap: stair-step blocks, a squashed sprite. Now the screen is
 * covered by HUNDREDS of small and medium strokes laid along a swirling flow field, each turned to the field, each drawn on
 * from its own ragged tip, in a wave from one corner — then the new scene is uncovered by eraser strokes lifting the paint
 * off in a wave the same way. No sprite is ever stretched (uniform scale, at most MAX_SPRITE_SCALE device px per source px)
 * and no straight edge appears anywhere: every edge is a stroke's own painted edge.
 * Pure planning (no DOM), tested on its own; components/brush/BrushSweep.tsx draws the plan.
 */
import type { BrushKind } from './atlas';
import { seeded } from './field';
import type { BrushPalette } from './palette';

/** a sprite is never drawn larger than this many device px per source px (it stays crisp, its bristles stay bristles) */
export const MAX_SPRITE_SCALE = 1.6;

/** the uniform scale for a sprite wanted `size` CSS px wide on a screen of pixel ratio dpr: capped so it stays crisp */
export function spriteScale(size: number, frameW: number, dpr: number) {
  return Math.min(size / Math.max(1, frameW), MAX_SPRITE_SCALE / Math.max(1, dpr));
}

export interface PaintStroke {
  frame: string;
  colour: string;
  x: number;
  y: number;
  rot: number;
  /** wanted width in CSS px (spriteScale caps it) */
  size: number;
  /** seconds from the start of its phase until its tip starts moving, and how long its tip takes to run out */
  start: number;
  dur: number;
  seed: number;
  /** how strong (the gold highlights are laid thinly, so they glaze the swirl instead of sitting on it like stickers) */
  alpha: number;
  /** painted over (source-over), added light (lighter), or lifting the paint off (destination-out) */
  comp: 'source-over' | 'lighter' | 'destination-out';
}

export interface PaintOverPlan {
  /** the strokes that cover the screen, in drawing order (underpaint, body, highlights) */
  cover: PaintStroke[];
  /** the eraser strokes that uncover it after (their start counts from liftAt) */
  lift: PaintStroke[];
  /** the moment the screen is fully covered (swap what is under it here) */
  coveredAt: number;
  liftAt: number;
  end: number;
}

/**
 * the swirling flow field: the direction (radians) a stroke lies at (x, y) — the gradient of a stream function turned by
 * 90° (curl), so the strokes flow round each other in eddies like the sky of a Van Gogh painting, never crossing a wall.
 * Two broad waves plus two vortices; the seed moves the vortices.
 */
export function flowAngle(x: number, y: number, w: number, h: number, seed = 0.5) {
  const psi = (px: number, py: number) => {
    const u = px / Math.max(1, w);
    const v = py / Math.max(1, h);
    const s = seed * 6.283;
    let p = 0.55 * Math.sin(u * 4.1 + v * 2.3 + s) + 0.45 * Math.sin(v * 5.3 - u * 2.9 + s * 1.7);
    // two eddies: one round the upper middle, one lower left (their places move with the seed)
    const vort = (cx: number, cy: number, r: number, k: number) => {
      const dx = u - cx;
      const dy = (v - cy) * (h / Math.max(1, w));
      return k * Math.exp(-(dx * dx + dy * dy) / (r * r));
    };
    p += vort(0.55 + 0.15 * Math.sin(s), 0.3, 0.32, 1.3) + vort(0.25, 0.72 + 0.08 * Math.cos(s), 0.28, -1.1);
    return p;
  };
  const e = Math.max(w, h) * 0.004 + 0.5;
  const dx = (psi(x + e, y) - psi(x - e, y)) / (2 * e);
  const dy = (psi(x, y + e) - psi(x, y - e)) / (2 * e);
  // the curl: flow runs along the lines of equal psi
  return Math.atan2(-dx, dy);
}

/** where the wave of paint starts (the lower left corner), and how far along the wave a point is (0 → 1, a little ragged) */
export function waveAt(x: number, y: number, w: number, h: number, seed = 0.5) {
  const d = Math.hypot(x, h - y) / Math.hypot(w, h);
  // the front is not a straight line: it bulges and dents with a slow wobble, so the paint arrives in tongues
  const wob = 0.07 * Math.sin(Math.atan2(h - y, x) * 5 + seed * 9) + 0.04 * Math.sin(d * 13 + seed * 4);
  return Math.max(0, Math.min(1, d + wob));
}

export interface PlanOpts {
  seed?: number;
  /** total seconds of the wipe (cover + hold + lift) */
  seconds?: number;
  /** the stroke budget (the canvas stays cheap) */
  max?: number;
}

/** plan a paint-over wipe for a w × h CSS px screen, from the sprites by kind and the planet's palette */
export function planPaintOver(w: number, h: number, byKind: Partial<Record<BrushKind, string[]>>, pal: BrushPalette, o: PlanOpts = {}): PaintOverPlan {
  const rnd = seeded(Math.floor((o.seed ?? 0.5) * 1e6) + 17);
  const seed = o.seed ?? 0.5;
  const total = o.seconds ?? 1.5;
  const max = o.max ?? 640;
  const r = (a: number, b: number) => a + (b - a) * rnd();
  const pick = (...kinds: BrushKind[]) => {
    const names = kinds.flatMap((k) => byKind[k] ?? []);
    return names.length ? names[Math.floor(rnd() * names.length)] : null;
  };
  // the phases: the wave of paint, a breath held, the wave of lifting
  const coverSec = total * 0.52;
  const liftAt = total * 0.55;
  const liftSec = total - liftAt;
  const area = w * h;
  // a cell for the underpaint and one for the body, so a bigger screen gets more strokes, never bigger ones
  const under = Math.sqrt(area / Math.min(max * 0.26, Math.max(60, area / 3400)));
  const body = Math.sqrt(area / Math.min(max * 0.5, Math.max(120, area / 1300)));
  const cover: PaintStroke[] = [];
  const lift: PaintStroke[] = [];
  // the palette for the paint: mostly the cool shade (the screen goes deep blue-violet), with cobalt, violet, the warm light
  const deep = [pal.shade, pal.shade, mix(pal.shade, '#101030', 0.35), mix(pal.shade, '#2a3fa0', 0.45), mix(pal.shade, '#6a3fa0', 0.4)];
  const warm = [mix(pal.light, pal.shade, 0.2), mix(pal.accent, pal.shade, 0.3), mix(pal.light, pal.shade, 0.45)];
  const lay = (cell: number, kinds: BrushKind[], colours: () => string, size: [number, number], dur: [number, number], spread: number, offset: number, comp: PaintStroke['comp'], into: PaintStroke[], alpha: [number, number] = [1, 1]) => {
    for (let gy = -0.5; gy < h / cell + 0.5; gy++) {
      for (let gx = -0.5; gx < w / cell + 0.5; gx++) {
        const x = (gx + r(0.15, 0.85)) * cell;
        const y = (gy + r(0.15, 0.85)) * cell;
        const f = pick(...kinds);
        if (!f) continue;
        const ang = flowAngle(x, y, w, h, seed) + r(-0.18, 0.18);
        const wv = waveAt(x, y, w, h, seed);
        into.push({
          frame: f,
          colour: colours(),
          x,
          y,
          // a stroke is drawn in the flow's direction or against it at random: the brush goes both ways
          rot: rnd() < 0.5 ? ang : ang + Math.PI,
          size: r(size[0], size[1]),
          start: offset + wv * spread + r(0, 0.06),
          dur: r(dur[0], dur[1]),
          seed: rnd(),
          alpha: r(alpha[0], alpha[1]),
          comp,
        });
      }
    }
  };
  const cs = coverSec;
  // underpaint: broad knife and dry strokes in the deep colours (they close the gaps)
  lay(under, ['knife', 'dry', 'mid'], () => deep[Math.floor(rnd() * deep.length)], [under * 1.9, under * 2.5], [cs * 0.24, cs * 0.34], cs * 0.5, 0, 'source-over', cover);
  // the body: medium strokes, mostly deep, some warm, laid a beat behind the underpaint in the same wave
  lay(body, ['mid', 'bold', 'trail', 'dry'], () => (rnd() < 0.16 ? warm[Math.floor(rnd() * warm.length)] : deep[Math.floor(rnd() * deep.length)]), [body * 1.8, body * 2.6], [cs * 0.2, cs * 0.3], cs * 0.52, cs * 0.12, 'source-over', cover, [0.85, 1]);
  // highlights: thin light strokes added on top (the gold catching the swirl)
  const hiCell = body * 2.6;
  lay(hiCell, ['trail', 'thin'], () => mix(pal.light, pal.shade, rnd() * 0.35), [hiCell * 0.75, hiCell * 1.05], [cs * 0.16, cs * 0.24], cs * 0.5, cs * 0.24, 'lighter', cover, [0.35, 0.6]);
  // the lift: broad eraser strokes in the same flow, in the same wave from the same corner
  const er = under * 0.95;
  lay(er, ['knife', 'bold', 'mid'], () => '#ffffff', [er * 2.4, er * 3], [liftSec * 0.18, liftSec * 0.26], liftSec * 0.66, 0, 'destination-out', lift);
  // keep the budget: drop body strokes before anything else
  while (cover.length > max) cover.splice(Math.floor(rnd() * cover.length), 1);
  const coveredAt = Math.min(liftAt, Math.max(...cover.map((s) => s.start + s.dur)));
  const end = liftAt + Math.max(...lift.map((s) => s.start + s.dur), 0) + 0.12;
  return { cover, lift, coveredAt, liftAt, end };
}

/** a colour between two #rrggbb colours */
export function mix(a: string, b: string, k: number) {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const A = p(a);
  const B = p(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}
