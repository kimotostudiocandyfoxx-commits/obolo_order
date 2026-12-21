/**
 * THE MOON'S BRUSH STROKES, the pure part (tested): a seeded procedural atlas of OPAQUE hand-painted brush strokes with ragged bristle ends and streaks, and the schedules that make a
 * stroke appear / wipe away. No soft gradients and no alpha anywhere: every atlas pixel is either fully painted (alpha 255, the red channel carries a streak shade) or empty (alpha 0).
 * Shapes are long tapered calligraphic strokes, C- and S-curves, hooks, sweeping arcs and short ELONGATED flicks (no round dots, no circles). One atlas serves every effect family.
 */
export const ATLAS = { cols: 4, rows: 4, cell: 128 } as const;
export const ATLAS_PX = ATLAS.cols * ATLAS.cell;
/** cells 0..7 are long strokes, 8..15 short flicks */
export const STROKE_CELLS = [0, 1, 2, 3, 4, 5, 6, 7] as const;
export const FLICK_CELLS = [8, 9, 10, 11, 12, 13, 14, 15] as const;

/** a small seeded generator (the same atlas every time) */
export function rng32(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export type Atlas = { size: number; data: Uint8ClampedArray };

/** a centre line of a stroke in cell pixels: s 0..1 from the base (bottom) to the tip (top); kinds: 0 straight-ish, 1 C, 2 S, 3 hook, 4 broad dry, 5 thin whip, 6 sweeping arc, 7 double */
function centre(kind: number, r: () => number): (s: number) => [number, number] {
  const lean = (r() - 0.5) * 18, x0 = 64 + (r() - 0.5) * 10, y0 = 120, len = 100 + r() * 12;
  switch (kind % 8) {
    case 1: { const k = (r() < 0.5 ? -1 : 1) * (26 + r() * 14); return (s) => [x0 + k * Math.sin(Math.PI * s) * 1.0 + lean * s, y0 - len * s]; }
    case 2: { const k = (r() < 0.5 ? -1 : 1) * (20 + r() * 10); return (s) => [x0 + k * Math.sin(2 * Math.PI * s) + lean * s * 0.5, y0 - len * s]; }
    case 3: { const k = (r() < 0.5 ? -1 : 1) * (22 + r() * 8); return (s) => [x0 + lean * s + k * Math.pow(s, 3) * 1.6, y0 - len * s * (1 - 0.35 * Math.pow(s, 4))]; }
    case 6: { const k = (r() < 0.5 ? -1 : 1) * (38 + r() * 12); return (s) => [x0 + k * (1 - Math.cos(Math.PI * s * 0.9)) * 0.9 - k * 0.5, y0 - len * Math.sin(Math.PI * s * 0.55)]; }
    default: return (s) => [x0 + lean * s + Math.sin(s * 3 + r()) * 1.5, y0 - len * s];
  }
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** stamp a short bristle segment: pixels within `rad` of the segment a -> b get alpha 255 and the streak shade */
function stampSeg(a: Atlas, ox: number, oy: number, x0: number, y0: number, x1: number, y1: number, rad: number, shade: number) {
  const minx = Math.max(0, Math.floor(Math.min(x0, x1) - rad)), maxx = Math.min(ATLAS.cell - 1, Math.ceil(Math.max(x0, x1) + rad));
  const miny = Math.max(0, Math.floor(Math.min(y0, y1) - rad)), maxy = Math.min(ATLAS.cell - 1, Math.ceil(Math.max(y0, y1) + rad));
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
  for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
    const t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / l2));
    const px = x0 + dx * t - x, py = y0 + dy * t - y;
    if (px * px + py * py > rad * rad) continue;
    const i = ((oy + y) * a.size + (ox + x)) * 4;
    a.data[i] = a.data[i + 1] = a.data[i + 2] = shade; a.data[i + 3] = 255;
  }
}

/** one long stroke into the cell at (ox, oy): bristles across a width profile that swells and tapers to a ragged tip */
function paintStroke(a: Atlas, ox: number, oy: number, kind: number, r: () => number) {
  const c = centre(kind, r);
  const broad = kind % 8 === 4, thin = kind % 8 === 5, dbl = kind % 8 === 7;
  const W = broad ? 44 + r() * 8 : thin ? 10 + r() * 4 : 28 + r() * 8;
  const nB = broad ? 12 : thin ? 3 : 8;
  const lanes = dbl ? 2 : 1;
  for (let ln = 0; ln < lanes; ln++) {
    const shiftX = dbl ? (ln ? 17 : -17) : 0, cut = dbl ? 0.78 + 0.2 * ln : 1;
    for (let b = 0; b < nB; b++) {
      const u = (b / (nB - 1)) * 2 - 1; // -1..1 across the brush
      const s0 = r() < 0.5 ? 0 : r() * 0.12, s1 = (0.78 + r() * 0.22) * cut * (1 - 0.16 * Math.abs(u));
      const shade = Math.round(214 + r() * 41 - (Math.abs(u) > 0.7 ? 18 : 0));
      const gap = !thin && r() < 0.1; // dry-brush skips
      const bw = 2.6 + r() * (broad ? 2.2 : 1.6);
      let prev: [number, number] | null = null;
      const steps = 34;
      for (let k = 0; k <= steps; k++) {
        const s = s0 + ((s1 - s0) * k) / steps;
        const prof = Math.sin(Math.PI * Math.pow(Math.min(1, s / (cut || 1)), 0.7)) * 0.85 + 0.15 * (1 - s);
        const [cx, cy] = c(s);
        const p: [number, number] = [cx + shiftX + u * W * 0.5 * prof, cy];
        if (gap && k > steps * 0.35 && k < steps * 0.6) { prev = null; continue; }
        if (prev) stampSeg(a, ox, oy, prev[0], prev[1], p[0], p[1], bw, shade);
        prev = p;
      }
    }
  }
}

/** a short flick: a few bristle lines that taper to a point, thrown at a lean; plus a splash of tiny ELONGATED streaks along its line (never round) */
function paintFlick(a: Atlas, ox: number, oy: number, kind: number, r: () => number) {
  const lean = (r() - 0.5) * 50, len = 54 + r() * 40, x0 = 64 - lean * 0.4, y0 = 112;
  const curl = (kind % 2 ? -1 : 1) * (8 + r() * 10);
  const n = 3 + Math.floor(r() * 3);
  for (let b = 0; b < n; b++) {
    const u = (b / (n - 1)) * 2 - 1, w = 12 + r() * 8, bl = len * (0.7 + r() * 0.3), shade = Math.round(222 + r() * 33);
    let prev: [number, number] | null = null;
    for (let k = 0; k <= 22; k++) {
      const s = (k / 22) * (bl / len), taper = 1 - s * s * 0.9;
      const p: [number, number] = [x0 + lean * s + curl * Math.sin(Math.PI * s) + u * w * taper, y0 - len * s];
      if (prev) stampSeg(a, ox, oy, prev[0], prev[1], p[0], p[1], 2.0 + r() * 1.6 * taper, shade);
      prev = p;
    }
  }
  const m = 2 + Math.floor(r() * 3);
  for (let i = 0; i < m; i++) {
    const s = 0.25 + r() * 0.7, side = (r() < 0.5 ? -1 : 1) * (10 + r() * 14), px = x0 + lean * s + side, py = y0 - len * s, l = 5 + r() * 8;
    stampSeg(a, ox, oy, px, py, px + lean * 0.12, py - l, 0.9 + r() * 0.5, 235);
  }
}

/** the whole atlas: ATLAS_PX x ATLAS_PX RGBA, every alpha 0 or 255 */
export function paintAtlas(seed = 20261221): Atlas {
  const a: Atlas = { size: ATLAS_PX, data: new Uint8ClampedArray(ATLAS_PX * ATLAS_PX * 4) };
  const r = rng32(seed);
  for (let cell = 0; cell < ATLAS.cols * ATLAS.rows; cell++) {
    const ox = (cell % ATLAS.cols) * ATLAS.cell, oy = Math.floor(cell / ATLAS.cols) * ATLAS.cell;
    if (cell < 8) paintStroke(a, ox, oy, cell, r); else paintFlick(a, ox, oy, cell, r);
  }
  return a;
}
/** the share of painted pixels per cell (a sanity measure: not empty, not a blob) */
export function coverage(a: Atlas, cell: number): number {
  const ox = (cell % ATLAS.cols) * ATLAS.cell, oy = Math.floor(cell / ATLAS.cols) * ATLAS.cell;
  let n = 0;
  for (let y = 0; y < ATLAS.cell; y++) for (let x = 0; x < ATLAS.cell; x++) if (a.data[((oy + y) * a.size + ox + x) * 4 + 3] === 255) n++;
  return n / (ATLAS.cell * ATLAS.cell);
}

// ---- the schedules (pure) -------------------------------------------------------------------------------------------------------------------------------
/** how much of a stroke is revealed from its base (the stroke is DRAWN on: the tip runs ahead) at life 0..1: 0 -> 1 over the first `GROW` of its life */
export const GROW = 0.28;
export const drawn = (life: number) => smooth(0, GROW, life);
/** where the visible part starts (the stroke is WIPED away from its base, never alpha-faded): 0 until WIPE_AT, then 0 -> 1 */
export const WIPE_AT = 0.55;
export const wiped = (life: number) => smooth(WIPE_AT, 0.97, life);
/** the dither dissolve threshold over the last bit of the life (a hash below it discards the pixel): 0 until DISSOLVE_AT */
export const DISSOLVE_AT = 0.86;
export const dissolve = (life: number) => smooth(DISSOLVE_AT, 1, life);
/** the visible part of a stroke [a, b] along its length at life 0..1 (a <= b); empty when it is fully wiped */
export function visibleSpan(life: number): [number, number] {
  const b = drawn(life), a = Math.min(b, wiped(life));
  return [a, b];
}
