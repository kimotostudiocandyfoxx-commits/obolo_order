/**
 * Speech shapes (pure numbers, SVG paths in px): ONE code for the Bati chat's big bubble and the friend chat's big bubble (owner 12/21).
 * A bubble is a soft hand-drawn closed shape (rounded-rectangle-ish with a little wobble, or a cloud of round scallops) with an optional tail
 * whose tip points at a spot (the speaker's mouth / head).
 */
function rng(seed: number) { let s = seed * 2654435761 >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const sup = (a: number, p: number) => Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / p);
const sup2 = (a: number, p: number) => Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / p);
const f1 = (n: number) => Math.round(n * 10) / 10;

/** a soft hand-drawn closed shape (rounded-rectangle-ish with a little wobble) filling w x h inside `pad` */
export function blobPath(w: number, h: number, o: { seed?: number; n?: number; rough?: number; pad?: number; p?: number } = {}): string {
  const n = o.n ?? 20, r = rng(o.seed ?? 1), pad = o.pad ?? 4, rough = o.rough ?? 0.035, p = o.p ?? 3.2;
  const rx = w / 2 - pad, ry = h / 2 - pad;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, j = 1 + (r() - 0.5) * 2 * rough;
    return [w / 2 + sup(a, p) * rx * j, h / 2 + sup2(a, p) * ry * j] as const;
  });
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d + 'Z';
}
/** a cloud: round scallops along a rounded rectangle (the bumps are circular arcs bulging outward) */
export function cloudPath(w: number, h: number, o: { bumps?: number; pad?: number; p?: number } = {}): string {
  const n = Math.max(6, o.bumps ?? 14), pad = o.pad ?? 16, p = o.p ?? 2.6;
  const rx = w / 2 - pad, ry = h / 2 - pad;
  const pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [w / 2 + sup(a, p) * rx, h / 2 + sup2(a, p) * ry] as const; });
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], c = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const r = Math.max(2, (c / 2) * 1.55);
    d += `A${f1(r)} ${f1(r)} 0 0 1 ${f1(b[0])} ${f1(b[1])}`;
  }
  return d + 'Z';
}
/** the tail: a soft wedge from the bubble's lower edge (centre x, width `base`) to the point (the mouth) */
export function tailPath(from: { x: number; y: number }, to: { x: number; y: number }, base: number): string {
  const a = { x: from.x - base / 2, y: from.y }, b = { x: from.x + base / 2, y: from.y };
  const m = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  return `M${f1(a.x)} ${f1(a.y)}Q${f1(m.x - base * 0.1)} ${f1(m.y)} ${f1(to.x)} ${f1(to.y)}Q${f1(m.x + base * 0.2)} ${f1(m.y)} ${f1(b.x)} ${f1(b.y)}Z`;
}


export type Tip = { x: number; y: number };
export type TailGeo = { from: Tip; base: number; side: 'top' | 'bottom' | 'left' | 'right' };
/** where the tail leaves a w x h bubble for a tip (bubble-local px): the nearest side, the foot slid along it (kept clear of the corners) */
export function tailGeometry(w: number, h: number, tip: Tip, o: { corner?: number; base?: number } = {}): TailGeo {
  const c = o.corner ?? Math.min(48, Math.min(w, h) / 3);
  const cx = Math.min(w - c, Math.max(c, tip.x)), cy = Math.min(h - c, Math.max(c, tip.y));
  const dl = -tip.x, dr = tip.x - w, dt = -tip.y, db = tip.y - h;
  const m = Math.max(dl, dr, dt, db);
  const base = o.base ?? Math.max(24, Math.min(52, Math.min(w, h) * 0.16));
  if (m === db) return { from: { x: cx, y: h - 2 }, base, side: 'bottom' };
  if (m === dt) return { from: { x: cx, y: 2 }, base, side: 'top' };
  if (m === dl) return { from: { x: 2, y: cy }, base, side: 'left' };
  return { from: { x: w - 2, y: cy }, base, side: 'right' };
}
/** the tail for any side: a soft wedge whose foot is perpendicular to the line to the tip */
export function tailPathTo(from: Tip, tip: Tip, base: number): string {
  const dx = tip.x - from.x, dy = tip.y - from.y, d = Math.hypot(dx, dy) || 1;
  const px = -dy / d, py = dx / d;
  const a = { x: from.x + (px * base) / 2, y: from.y + (py * base) / 2 }, b = { x: from.x - (px * base) / 2, y: from.y - (py * base) / 2 };
  const m = { x: (from.x + tip.x) / 2, y: (from.y + tip.y) / 2 };
  return `M${f1(a.x)} ${f1(a.y)}Q${f1(m.x + px * base * 0.1)} ${f1(m.y + py * base * 0.1)} ${f1(tip.x)} ${f1(tip.y)}Q${f1(m.x - px * base * 0.2)} ${f1(m.y - py * base * 0.2)} ${f1(b.x)} ${f1(b.y)}Z`;
}

/**
 * Fit a bubble to its text (owner 12/21: the text must never touch or cross the painted edge). The bubble is a superellipse (exponent p) with a little
 * wobble, so a text RECTANGLE needs a shape about 2^(1/p) = 1.24 x larger than the rectangle plus padding (its corners are the tight spot), plus the wobble.
 * `pad` = the clear space between the text rectangle and the edge along the axes (iPad >= 28-30, phone >= 20-22).
 */
export const BLOB_P = 3.2;
export const BLOB_ROUGH = 0.035;
/** the squarer exponent used when a bubble hugs its text (less corner waste: 2^(1/p) is 1.17 instead of 1.24) */
export const HUG_P = 4.2;
export const BLOB_PATH_PAD = 4;
export function fitBlob(textW: number, textH: number, o: { pad: number; p?: number; rough?: number; path?: number; minW?: number; minH?: number }): { w: number; h: number } {
  const p = o.p ?? BLOB_P, rough = o.rough ?? BLOB_ROUGH, path = o.path ?? BLOB_PATH_PAD;
  const k = 2 ** (1 / p) / (1 - rough);
  const rx = (textW / 2 + o.pad) * k, ry = (textH / 2 + o.pad) * k;
  return { w: Math.max(o.minW ?? 0, Math.ceil(2 * (rx + path))), h: Math.max(o.minH ?? 0, Math.ceil(2 * (ry + path))) };
}
/** the widest text rectangle that fits a bubble of at most `maxW` (the inverse of fitBlob's width) */
export function textMaxWidth(maxW: number, o: { pad: number; p?: number; rough?: number; path?: number }): number {
  const p = o.p ?? BLOB_P, rough = o.rough ?? BLOB_ROUGH, path = o.path ?? BLOB_PATH_PAD;
  const k = 2 ** (1 / p) / (1 - rough);
  return Math.max(40, Math.floor(2 * ((maxW / 2 - path) / k - o.pad)));
}
/** does a text rectangle (centred) lie inside a w x h blob with its wobble? */
export function textFits(textW: number, textH: number, w: number, h: number, o: { p?: number; rough?: number; path?: number } = {}): boolean {
  const p = o.p ?? BLOB_P, rough = o.rough ?? BLOB_ROUGH, path = o.path ?? BLOB_PATH_PAD;
  const rx = (w / 2 - path) * (1 - rough), ry = (h / 2 - path) * (1 - rough);
  return (textW / 2 / rx) ** p + (textH / 2 / ry) ** p <= 1;
}
/** for a BIG bubble that holds a text area: the inset (px, all sides) the area needs so its corners stay inside the shape (wobble included) */
export function cornerInset(w: number, h: number, o: { p?: number; rough?: number; path?: number; min?: number } = {}): number {
  const p = o.p ?? BLOB_P, rough = o.rough ?? BLOB_ROUGH, path = o.path ?? BLOB_PATH_PAD;
  const rx = (w / 2 - path) * (1 - rough), ry = (h / 2 - path) * (1 - rough);
  let lo = 0, hi = Math.min(rx, ry);
  for (let i = 0; i < 30; i++) { const t = (lo + hi) / 2; if (((rx - t) / rx) ** p + ((ry - t) / ry) ** p <= 1) hi = t; else lo = t; }
  // measured from the bubble's bounding box (the outline sits `path` + wobble inside it)
  return Math.max(o.min ?? 0, Math.ceil(hi + Math.max(w / 2 - rx, h / 2 - ry)));
}

/** the tallest text block that fits a bubble of at most `maxH` (inverse of fitBlob's height) */
export function textMaxHeight(maxH: number, o: { pad: number; p?: number; rough?: number; path?: number }): number {
  return textMaxWidth(maxH, o);
}
