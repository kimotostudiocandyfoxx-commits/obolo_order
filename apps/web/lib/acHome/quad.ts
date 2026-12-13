/**
 * Client 2026-12-13 (冥王星の本のページ): the projective map that puts a W × H box exactly onto a quad (corners in order
 * top-left, top-right, bottom-right, bottom-left) — as a CSS matrix3d, with its inverse (a picture drawn through both
 * lands back where it was, pixel for pixel).
 */
export type Quad = [number, number][];

/** the 3 × 3 homography [a b c; d e f; g h 1] for the box → the quad (null: a degenerate quad) */
export function quadHomography(W: number, H: number, q: Quad): number[] | null {
  if (q.length !== 4) return null;
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q as [[number, number], [number, number], [number, number], [number, number]];
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(den) < 1e-9) return null;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const h = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0;
  const d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0;
  // the unit square → the box's own px
  return [a / W, b / H, c, d / W, e / H, f, g / W, h / H, 1];
}

export function invert3(m: number[]): number[] | null {
  const [a, b, c, d, e, f, g, h, i] = m as [number, number, number, number, number, number, number, number, number];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  const r = [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((v) => v / det);
  return r.map((v) => v / r[8]!);
}

const css = (m: number[]) => `matrix3d(${[m[0], m[3], 0, m[6], m[1], m[4], 0, m[7], 0, 0, 1, 0, m[2], m[5], 0, m[8]].map((v) => +(v ?? 0).toFixed(9)).join(',')})`;

/** apply a homography to a point */
export const applyH = (m: number[], x: number, y: number): [number, number] => {
  const w = m[6]! * x + m[7]! * y + m[8]!;
  return [(m[0]! * x + m[1]! * y + m[2]!) / w, (m[3]! * x + m[4]! * y + m[5]!) / w];
};

export function quadMatrix(W: number, H: number, q: Quad) {
  const m = quadHomography(W, H, q);
  const inv = m && invert3(m);
  if (!m || !inv) return null;
  return { m, inv, css: css(m), inverseCss: css(inv) };
}
