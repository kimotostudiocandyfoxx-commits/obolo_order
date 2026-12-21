/**
 * The summon pad's PEOPLE cards (owner 12/21): flat, opaque, painted cut-outs - the chibi drawn solid, a cream sticker border round its silhouette and a thick-thin dry-brush contour on that border.
 * This file is the pure, seeded geometry of the contour (the canvas painting is components/moon3d/holoCard.ts): where the silhouette's boundary is, and the brush dabs laid along it.
 */
export type Dab = { x: number; y: number; r: number };
export const OUTLINE = { sticker: 6, minR: 1.6, maxR: 4.2, step: 3, gapRate: 0.12 };
const hash = (a: number, b: number, c: number) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** smooth value noise 0..1 */
export function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
/** the boundary pixels of a mask (alpha > thresh with a 4-neighbour at or below it, or off the edge), sampled every `step` px on a grid so the dabs spread evenly (row-major order) */
export function boundaryPoints(alpha: ArrayLike<number>, w: number, h: number, step = OUTLINE.step, thresh = 128): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : alpha[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) <= thresh) continue;
    if (at(x - 1, y) > thresh && at(x + 1, y) > thresh && at(x, y - 1) > thresh && at(x, y + 1) > thresh) continue;
    if (step <= 1 || (x + y * 7) % step === 0) out.push({ x, y });
  }
  return out;
}
/** the dry-brush dabs along those points: thick and thin by a slow noise of the position, a few gaps where the brush ran dry (seeded, pure) */
export function strokeDabs(points: { x: number; y: number }[], seed: number, o: { minR?: number; maxR?: number; gapRate?: number } = {}): Dab[] {
  const lo = o.minR ?? OUTLINE.minR, hi = o.maxR ?? OUTLINE.maxR, gap = o.gapRate ?? OUTLINE.gapRate, out: Dab[] = [];
  for (const p of points) {
    if (hash(Math.floor(p.x / 9), Math.floor(p.y / 9), seed + 91) < gap) continue; // a dry patch
    const n = vnoise(p.x * 0.035, p.y * 0.035, seed), j = hash(p.x, p.y, seed + 5);
    out.push({ x: p.x + (j - 0.5) * 1.4, y: p.y + (hash(p.y, p.x, seed + 9) - 0.5) * 1.4, r: lo + (hi - lo) * (0.25 + 0.75 * n) * (0.85 + 0.3 * j) });
  }
  return out;
}
/** the 8 / 16 offsets of a disc of radius r (dilating a silhouette by drawing it at each) */
export const discOffsets = (r: number, n = 16) => Array.from({ length: n }, (_, i) => ({ x: Math.cos((i / n) * 6.2832) * r, y: Math.sin((i / n) * 6.2832) * r }));
/** the short horizontal brush 'ground mark' under a figure: a few bristle streaks of slightly different length, seeded */
export function groundMark(cx: number, y: number, halfW: number, seed: number): { x0: number; x1: number; y: number; w: number }[] {
  return Array.from({ length: 5 }, (_, i) => {
    const t = (i - 2) / 2, j = hash(i, 3, seed), len = halfW * (0.72 + 0.28 * hash(i, 7, seed));
    return { x0: cx - len + (j - 0.5) * 10, x1: cx + len + (j - 0.5) * 14, y: y + t * 4.2 + (hash(i, 11, seed) - 0.5) * 1.5, w: 3.4 - Math.abs(t) * 0.9 };
  });
}
