/**
 * client 2026-12-13 (3): drawing a stroke that is being drawn on (or lifting off) with an organic, bristled front instead of a
 * straight cut. The stroke's body behind every bristle's head is one plain crop of the sprite (cheap, no seams); only the
 * ragged zone near the head and the tail is drawn lane by lane — thin bands across the stroke's width, each cropped to its
 * own length, with a short feathered fade at its tip. No masks, no filters: crops of the same tinted sprite.
 */
import { bristleLanes, hash01, ringLanes } from '@/lib/brush/field';

/**
 * client 2026-12-13 (4): the lanes must never read as rectangular bands. Each stroke gets its own uneven lane widths (some
 * bristles thicker than others) and a slightly different strength per lane, so the boundaries between lanes wander and no
 * two neighbouring bands end in a clean step.
 */
function laneBands(seed: number, n: number): { v0: number; v1: number; k: number }[] {
  const ws = Array.from({ length: n }, (_, i) => 0.65 + 0.7 * hash01(seed + 0.19, i));
  const sum = ws.reduce((a, b) => a + b, 0);
  let v = 0;
  return ws.map((w, i) => {
    const v0 = v;
    v += w / sum;
    return { v0, v1: i === n - 1 ? 1 : v, k: 0.86 + 0.14 * hash01(seed + 0.83, i) };
  });
}

/** bristle lanes across a stroke's width: client 2026-12-13 (4) — as many as its drawn thickness needs (about one per 7 CSS
 *  px, 2 → 9), so the many small strokes of a big effect stay cheap and a wide stroke still gets a ragged head */
const lanesFor = (thickPx: number) => Math.max(2, Math.min(9, Math.round(thickPx / 7)));
/** fade slices at a bristle's tip (and at its lifting tail), strongest first: fewer on small strokes */
const TIP_WIDE = [0.8, 0.55, 0.3, 0.1];
const TIP_SMALL = [0.6, 0.22];
let TIP = TIP_WIDE;

export interface BristleRun {
  /** the destination rectangle (in the current transform): the stroke lies along x when !upright, along y when upright */
  x0: number;
  y0: number;
  w: number;
  h: number;
  upright: boolean;
  /** the brush started at the sprite's far end (its right, or its top for an upright sprite) */
  flip: boolean;
  /** the window drawn now along the stroke (0 → 1 from where the brush started) */
  a: number;
  b: number;
  /** the head is still moving (draw the ragged front) */
  moving: boolean;
  seed: number;
  t: number;
  alpha: number;
}

/** a drawn-on stroke with its ragged, rounded head and lifting tail */
export function drawBristled(g: CanvasRenderingContext2D, img: HTMLCanvasElement, r: BristleRun) {
  const len = r.upright ? r.h : r.w;
  const thick = r.upright ? r.w : r.h;
  // how far back the outer bristles sit and how much each wanders, as a share of the length: scaled to the stroke's width,
  // so a thin long stroke gets a short, round head and a fat one a deeper one
  const ratio = thick / Math.max(1, len);
  const head = Math.max(0.012, Math.min(0.14, ratio * 0.9));
  const ragged = Math.max(0.006, Math.min(0.05, ratio * 0.32));
  const feather = head * 0.55;
  const lifting = r.a > 0.0005;
  if (!r.moving && !lifting) return crop(g, img, r, 0, 1, 0, 1, r.alpha);
  const LANES = lanesFor(Math.abs(thick));
  TIP = LANES <= 4 ? TIP_SMALL : TIP_WIDE;
  const lanes = bristleLanes(r.seed, LANES, r.a, r.b, r.t, r.moving ? head : 0, ragged);
  let minB = 1;
  let maxA = 0;
  for (const l of lanes) {
    minB = Math.min(minB, l.b);
    maxA = Math.max(maxA, l.a);
  }
  const solidFrom = lifting ? maxA + feather : 0;
  const solidTo = r.moving ? minB - feather : r.b;
  if (solidTo > solidFrom) crop(g, img, r, solidFrom, solidTo, 0, 1, r.alpha);
  const bands = laneBands(r.seed, LANES);
  lanes.forEach((l, i) => {
    const { v0, v1, k: laneK } = bands[i];
    const shimmer = 0.86 + 0.14 * Math.sin(r.t * 37 + i * 1.7 + r.seed * 9);
    // the lane's own stretch: its tail (lifting) zone and its head zone, or all of it when the plain body is empty
    const from = solidTo > solidFrom ? [l.a, solidTo] : [l.a, l.b];
    if (solidTo > solidFrom) {
      tail(g, img, r, l.a, Math.min(solidFrom, l.b), v0, v1, lifting ? feather : 0, laneK);
      tip(g, img, r, Math.max(solidTo, l.a), l.b, v0, v1, r.moving ? feather : 0, shimmer * laneK);
    } else {
      // a short stroke: the lane whole, with its tail and tip feathered
      const mid0 = lifting ? Math.min(l.b, l.a + feather) : l.a;
      tail(g, img, r, from[0], mid0, v0, v1, lifting ? feather : 0, laneK);
      tip(g, img, r, mid0, from[1], v0, v1, r.moving ? feather : 0, shimmer * laneK);
    }
  });
}

/** a lane's head: plain up to the feather, then fading slices to its tip */
function tip(g: CanvasRenderingContext2D, img: HTMLCanvasElement, r: BristleRun, u0: number, u1: number, v0: number, v1: number, feather: number, shimmer: number) {
  if (u1 <= u0) return;
  const f = Math.min(feather, u1 - u0);
  if (u1 - f > u0) crop(g, img, r, u0, u1 - f, v0, v1, r.alpha * Math.min(1, shimmer / 0.86));
  if (f <= 0) return;
  const step = f / TIP.length;
  TIP.forEach((k, i) => crop(g, img, r, u1 - f + i * step, u1 - f + (i + 1) * step, v0, v1, r.alpha * k * shimmer));
}

/** a lane's lifting tail: fading in from its end, then plain */
function tail(g: CanvasRenderingContext2D, img: HTMLCanvasElement, r: BristleRun, u0: number, u1: number, v0: number, v1: number, feather: number, laneK = 1) {
  if (u1 <= u0) return;
  const f = Math.min(feather, u1 - u0);
  if (f > 0) {
    const step = f / TIP.length;
    [...TIP].reverse().forEach((k, i) => crop(g, img, r, u0 + i * step, u0 + (i + 1) * step, v0, v1, r.alpha * k * laneK));
  }
  if (u1 > u0 + f) crop(g, img, r, u0 + f, u1, v0, v1, r.alpha * laneK);
}

/** one crop of the sprite: u along the stroke (from where the brush started), v across it (0 → 1) */
function crop(g: CanvasRenderingContext2D, img: HTMLCanvasElement, r: BristleRun, u0: number, u1: number, v0: number, v1: number, alpha: number) {
  if (u1 - u0 < 1e-4 || alpha <= 0.004) return;
  const s0 = r.flip ? 1 - u1 : u0;
  const s1 = r.flip ? 1 - u0 : u1;
  g.globalAlpha = alpha;
  // a hair of overlap across lanes hides the seams between them
  const pad = v1 - v0 < 1 ? 0.004 : 0;
  const c0 = Math.max(0, v0 - pad);
  const c1 = Math.min(1, v1 + pad);
  if (r.upright) {
    g.drawImage(img, c0 * img.width, s0 * img.height, (c1 - c0) * img.width, (s1 - s0) * img.height, r.x0 + c0 * r.w, r.y0 + s0 * r.h, (c1 - c0) * r.w, (s1 - s0) * r.h);
  } else {
    g.drawImage(img, s0 * img.width, c0 * img.height, (s1 - s0) * img.width, (c1 - c0) * img.height, r.x0 + s0 * r.w, r.y0 + c0 * r.h, (s1 - s0) * r.w, (c1 - c0) * r.h);
  }
}

/** rings of the disc for a traced glyph circle or halo */
const RINGS = 7;

/** a ring traced round its centre (the transform's origin): each ring of the disc reaches its own angle, the head rounded and
 *  ragged, its last stretch feathered. arc: radians drawn so far; done: draw it whole. */
export function drawTraced(g: CanvasRenderingContext2D, img: HTMLCanvasElement, x0: number, y0: number, w: number, h: number, start: number, arc: number, seed: number, t: number, alpha: number) {
  const full = Math.PI * 2;
  if (arc >= full - 0.001) {
    g.globalAlpha = alpha;
    g.drawImage(img, x0, y0, w, h);
    return;
  }
  const R = Math.hypot(w, h) / 2 + 2;
  const ends = ringLanes(seed, RINGS, arc, t);
  const feather = Math.min(0.3, arc * 0.5);
  ends.forEach((end, j) => {
    const r0 = (R * j) / RINGS;
    const r1 = (R * (j + 1)) / RINGS + 0.6;
    const sector = (from: number, to: number, k: number) => {
      if (to - from < 0.002 || k <= 0.004) return;
      g.save();
      g.beginPath();
      g.arc(0, 0, r1, start + from, start + to);
      if (r0 > 0) g.arc(0, 0, r0, start + to, start + from, true);
      else g.lineTo(0, 0);
      g.closePath();
      g.clip();
      g.globalAlpha = alpha * k;
      g.drawImage(img, x0, y0, w, h);
      g.restore();
    };
    const f = Math.min(feather, end);
    sector(0, end - f, 1);
    const step = f / TIP.length;
    const shimmer = 0.85 + 0.15 * Math.sin(t * 33 + j * 2.3);
    TIP.forEach((k, i) => sector(end - f + i * step, end - f + (i + 1) * step, k * shimmer));
  });
}
