/**
 * Where the creator rider stands beside its frame, in screen space (owner 2026-12-19: the rider's FACE must never be hidden by the
 * frame's title plate, the record / ring or the for-sale 8 disc, on any screen class). Pure; tested in riderLayout.test.ts and checked by
 * the screens matrix (scripts/screens: `rider-face-covered`).
 *
 * The figure is described by its base (where its name chip sits, CSS px) and its height H (px). Its face box is the top band of the
 * figure: x base +-0.27 H, y from base - H to base - 0.56 H (a little generous for the 3/4 turn and the bob).
 * placeRider tries the preferred spot first (below the frame's lower left), then spots further down, further left, and down-left, then
 * the lower right; it keeps the face and the chip on screen; when nothing is free it takes the spot with the least covered face.
 */
export type Rect = { x: number; y: number; w: number; h: number };
export type Circle = { x: number; y: number; r: number };
export type KeepOut = { rects: Rect[]; circles: Circle[] };
export type Pt = { x: number; y: number };

export const FACE = { half: 0.27, top: 1, bottom: 0.56 };
/** the name chip under the base (px) and the screen margin */
const CHIP = 30, MARGIN = 8;

export function faceBox(b: Pt, H: number): Rect {
  return { x: b.x - FACE.half * H, y: b.y - FACE.top * H, w: 2 * FACE.half * H, h: (FACE.top - FACE.bottom) * H };
}
const rectOverlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** the covered area of a rect by a circle (sampled: exact enough to rank spots, 0 when clear) */
function circleOverlap(a: Rect, c: Circle): number {
  const nx = Math.max(a.x, Math.min(c.x, a.x + a.w)), ny = Math.max(a.y, Math.min(c.y, a.y + a.h));
  if (Math.hypot(nx - c.x, ny - c.y) >= c.r) return 0;
  let n = 0;
  const S = 6;
  for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) if (Math.hypot(a.x + ((i + 0.5) / S) * a.w - c.x, a.y + ((j + 0.5) / S) * a.h - c.y) < c.r) n++;
  return Math.max(1e-3, (n / (S * S)) * a.w * a.h);
}
/** how much of the face box the keep-outs cover (px^2; 0 = the face is clear) */
export function covered(face: Rect, k: KeepOut): number {
  let s = 0;
  for (const r of k.rects) s += rectOverlap(face, r);
  for (const c of k.circles) s += circleOverlap(face, c);
  return s;
}
const onScreen = (b: Pt, H: number, W: number, Hs: number) => {
  const f = faceBox(b, H);
  return f.x >= MARGIN && f.x + f.w <= W - MARGIN && f.y >= MARGIN && b.y + CHIP <= Hs;
};
const clampTo = (b: Pt, H: number, W: number, Hs: number): Pt => ({
  x: Math.min(W - MARGIN - FACE.half * H, Math.max(MARGIN + FACE.half * H, b.x)),
  y: Math.min(Hs - CHIP, Math.max(MARGIN + FACE.top * H, b.y)),
});

/** figure scales tried when no spot is free at full size (a big frame on an iPad portrait leaves little room beside / below it) */
export const RIDER_SCALES = [1, 0.86, 0.74, 0.64, 0.56];
/**
 * the base and scale for the rider: the full-size figure at the nearest clear spot (the preferred one first); when nothing is clear at
 * full size, a smaller figure (RIDER_SCALES); when nothing is clear at all, the least covered spot at the smallest scale
 */
export function placeRider(pref: Pt, H: number, k: KeepOut, screen: { w: number; h: number }): { at: Pt; covered: number; scale: number } {
  let last: { at: Pt; covered: number } | null = null;
  for (const s of RIDER_SCALES) {
    const r = placeAt(pref, H * s, k, screen);
    if (r.covered === 0) return { ...r, scale: s };
    last = r;
  }
  return { ...last!, scale: RIDER_SCALES[RIDER_SCALES.length - 1] };
}
function placeAt(pref: Pt, H: number, k: KeepOut, screen: { w: number; h: number }): { at: Pt; covered: number } {
  const W = screen.w, Hs = screen.h;
  const p0 = clampTo(pref, H, W, Hs);
  const cands: Pt[] = [p0];
  // the lowest edge of what is in the way, and its left / right edges
  const blocks = [...k.rects, ...k.circles.map((c) => ({ x: c.x - c.r, y: c.y - c.r, w: 2 * c.r, h: 2 * c.r }))];
  const below = Math.max(0, ...blocks.map((r) => r.y + r.h));
  const left = Math.min(W, ...blocks.map((r) => r.x)), right = Math.max(0, ...blocks.map((r) => r.x + r.w));
  const downY = below + FACE.top * H + 6;
  const leftX = left - FACE.half * H - 6, rightX = right + FACE.half * H + 6;
  for (const y of [p0.y, downY]) for (const x of [p0.x, leftX, rightX]) cands.push({ x, y });
  // in steps down / left from the preferred spot (the plate is narrower than the ring: a small move often clears it)
  for (let s = 1; s <= 6; s++) {
    cands.push({ x: p0.x, y: p0.y + s * 0.12 * H });
    cands.push({ x: p0.x - s * 0.12 * H, y: p0.y });
    cands.push({ x: p0.x - s * 0.1 * H, y: p0.y + s * 0.1 * H });
  }
  let best: { at: Pt; covered: number; d: number } | null = null;
  for (const c0 of cands) {
    const c = clampTo(c0, H, W, Hs);
    if (!onScreen(c, H, W, Hs)) continue;
    const cov = covered(faceBox(c, H), k);
    const d = Math.hypot(c.x - p0.x, c.y - p0.y);
    // clear spots win; among them the nearest to the preferred spot; otherwise the least covered
    const score = cov > 0 ? 1e9 + cov : d;
    if (!best || score < (best.covered > 0 ? 1e9 + best.covered : best.d)) best = { at: c, covered: cov, d };
  }
  return best ? { at: best.at, covered: best.covered } : { at: p0, covered: covered(faceBox(p0, H), k) };
}
