/**
 * The shared atlas of the unread mark, painted at load with seeded brush stamps (no icons, no emoji, no glow, no blur; like the brush-dab atlas in moon3d/lift.ts):
 * the thick dry-brush crescent (cell is 2x the CSS size, sharp on a 2x iPad) and four tiny white brush sparkles for the arrival shimmer. No numerals: the mark never shows a count.
 */
export type Rect = { x: number; y: number; w: number; h: number };
export const ATLAS_W = 352;
export const ATLAS_H = 128;
export const CELLS = {
  crescent: { x: 0, y: 0, w: 128, h: 128 },
  spark: [0, 1, 2, 3].map((i): Rect => ({ x: 128 + i * 56, y: 0, w: 56, h: 56 })),
} as const;

const C = { plum: '#4b3d73', plumSoft: '#6b5a9c', lav: '#b9a8e4', lavDeep: '#8f7bc8', lavPale: '#ddd4f3', silver: '#cfd3e6', cream: '#fff6de', gold: '#f1d68c', goldDeep: '#d2a84a', ink: '#4b3d73' };

type Pt = [number, number];
type Rng = () => number;
const mulberry = (a: number): Rng => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rr = (r: Rng, a: number, b: number) => a + (b - a) * r();
const newCanvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** a Catmull-Rom curve through the points (closed or open), ~per samples per span */
function curve(pts: Pt[], per = 8, closed = false): Pt[] {
  const n = pts.length, out: Pt[] = [];
  const at = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/** a hand-wobbled ring (not a perfect circle): low-frequency lumps on the radius */
function ring(cx: number, cy: number, rx: number, ry: number, rough: number, r: Rng, n = 16, rot = 0): Pt[] {
  const ph1 = r() * 6.28, ph2 = r() * 6.28, ph3 = r() * 6.28;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 6.2832;
    const k = 1 + rough * (0.55 * Math.sin(a * 2 + ph1) + 0.3 * Math.sin(a * 3 + ph2) + 0.25 * Math.sin(a * 5 + ph3)) + rr(r, -0.2, 0.2) * rough;
    const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
    return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)] as Pt;
  });
}

function smoothPath(g: CanvasRenderingContext2D, pts: Pt[]) {
  const n = pts.length;
  g.beginPath();
  g.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  g.closePath();
}

/** a dry-brush line along a centre curve: round stamps whose width follows w0 -> w1 (tapered ends), a few bristle lines, optional gaps */
function brushLine(g: CanvasRenderingContext2D, r: Rng, pts: Pt[], o: { w0: number; w1?: number; col: string; alpha?: number; bristle?: string; bristles?: number; dry?: number; taper?: boolean; closed?: boolean; per?: number }) {
  const s = curve(pts, o.per ?? 8, o.closed), N = s.length, w1 = o.w1 ?? o.w0, taper = o.taper ?? !o.closed;
  g.save();
  g.fillStyle = o.col;
  for (let i = 0; i < N; i++) {
    const t = i / Math.max(1, N - 1);
    let w = (o.w0 + (w1 - o.w0) * t) * (1 + 0.14 * Math.sin(t * 9 + 1.3));
    if (taper) w *= Math.min(1, 0.35 + t * 5, 0.35 + (1 - t) * 4);
    g.globalAlpha = (o.alpha ?? 0.94) * rr(r, 0.82, 1);
    g.beginPath(); g.ellipse(s[i][0] + rr(r, -0.5, 0.5), s[i][1] + rr(r, -0.5, 0.5), Math.max(0.5, (w / 2) * rr(r, 0.88, 1.12)), Math.max(0.5, (w / 2) * rr(r, 0.78, 1)), rr(r, 0, 3), 0, 6.3); g.fill();
  }
  const nb = o.bristles ?? 2;
  if (nb) {
    g.strokeStyle = o.bristle ?? o.col; g.lineCap = 'round';
    for (let b = 0; b < nb; b++) {
      const off = rr(r, -0.38, 0.38) * o.w0, a0 = rr(r, 0.1, 0.35), a1 = rr(r, 0.65, 0.95);
      g.globalAlpha = rr(r, 0.25, 0.5); g.lineWidth = rr(r, 0.6, 1.3); g.beginPath();
      for (let i = Math.floor(N * a0); i < Math.floor(N * a1); i++) {
        const j = Math.min(N - 1, i + 1), dx = s[j][0] - s[i][0], dy = s[j][1] - s[i][1], d = Math.hypot(dx, dy) || 1;
        const x = s[i][0] - (dy / d) * off, y = s[i][1] + (dx / d) * off;
        if (i === Math.floor(N * a0)) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  if (o.dry) {
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < N * o.dry; i++) { const p = s[Math.floor(r() * N)]; g.globalAlpha = rr(r, 0.5, 0.9); g.beginPath(); g.ellipse(p[0] + rr(r, -1.5, 1.5), p[1] + rr(r, -1.5, 1.5), rr(r, 0.4, 1.1), rr(r, 0.3, 0.8), r() * 3, 0, 6.3); g.fill(); }
  }
  g.restore();
}

/** a watercolour wash blob: fill, darker pooled rim, light and dark blooms inside, ragged edge flecks */
function wash(g: CanvasRenderingContext2D, r: Rng, pts: Pt[], o: { fill: string; rim?: string; bloom?: string; dark?: string; alpha?: number; edge?: number }) {
  g.save();
  g.globalAlpha = o.alpha ?? 0.96; g.fillStyle = o.fill; smoothPath(g, pts); g.fill();
  g.save(); smoothPath(g, pts); g.clip();
  const [cx, cy] = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
  if (o.bloom) for (let i = 0; i < 4; i++) { g.globalAlpha = rr(r, 0.16, 0.34); g.fillStyle = o.bloom; g.beginPath(); g.ellipse(cx + rr(r, -14, 14), cy + rr(r, -12, 12), rr(r, 8, 20), rr(r, 6, 14), r() * 3, 0, 6.3); g.fill(); }
  if (o.dark) for (let i = 0; i < 3; i++) { g.globalAlpha = rr(r, 0.1, 0.2); g.fillStyle = o.dark; g.beginPath(); g.ellipse(cx + rr(r, -16, 16), cy + rr(r, -14, 14), rr(r, 5, 12), rr(r, 3, 8), r() * 3, 0, 6.3); g.fill(); }
  if (o.rim) { g.globalAlpha = 0.5; g.strokeStyle = o.rim; g.lineWidth = 5; smoothPath(g, pts); g.stroke(); }
  g.restore();
  // ragged edge: small flecks of the fill colour just outside, tiny bites just inside
  const e = o.edge ?? 1;
  g.fillStyle = o.fill;
  for (const p of pts) for (let k = 0; k < 2; k++) { g.globalAlpha = rr(r, 0.5, 0.9); g.beginPath(); g.ellipse(p[0] + rr(r, -2.5, 2.5) * e, p[1] + rr(r, -2.5, 2.5) * e, rr(r, 0.8, 2.4) * e, rr(r, 0.8, 1.8) * e, r() * 3, 0, 6.3); g.fill(); }
  g.restore();
}

/** a flat outline all round the shape in a darker colour (thin, uneven), drawn UNDER the shape: keeps every mark readable on the dark sky and the pale floor */
function rimmed(src: HTMLCanvasElement, rim: string, th: number, r: Rng): HTMLCanvasElement {
  const out = newCanvas(src.width, src.height);
  const g = out.getContext('2d')!;
  const tint = newCanvas(src.width, src.height);
  const t = tint.getContext('2d')!;
  t.drawImage(src, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = rim; t.fillRect(0, 0, src.width, src.height);
  const k = 12;
  for (let i = 0; i < k; i++) { const a = (i / k) * 6.2832 + rr(r, -0.2, 0.2), d = th * rr(r, 0.75, 1.15); g.drawImage(tint, Math.cos(a) * d, Math.sin(a) * d); }
  g.drawImage(src, 0, 0);
  return out;
}

/** paint one cell on its own canvas (so bites and rims never touch a neighbour), then put it in the atlas */
function cell(atlas: CanvasRenderingContext2D, rc: Rect, fn: (g: CanvasRenderingContext2D, cv: HTMLCanvasElement) => HTMLCanvasElement | void) {
  const cv = newCanvas(rc.w, rc.h);
  const out = fn(cv.getContext('2d')!, cv) ?? cv;
  atlas.drawImage(out, rc.x, rc.y);
}

function paintCrescent(rc: Rect): (g: CanvasRenderingContext2D) => HTMLCanvasElement {
  return () => {
    const r = mulberry(31);
    const shape = newCanvas(rc.w, rc.h), s = shape.getContext('2d')!;
    // a thick crescent: a cream wash disc, a wobbly bite taken out toward the upper right
    wash(s, r, ring(58, 68, 53, 54, 0.06, r, 20), { fill: '#fbf0dc', rim: C.lavDeep, bloom: '#e9defa', dark: C.lavDeep, edge: 0.4 });
    s.globalCompositeOperation = 'destination-out'; s.fillStyle = '#000'; s.globalAlpha = 1; smoothPath(s, ring(101, 35, 39, 40, 0.05, r, 20)); s.fill();
    s.globalCompositeOperation = 'source-atop';
    // dry-brush strokes that follow the curve: lavender on the low left, pale gold at the tip, a few bristle lines in plum
    const arc = (a0: number, a1: number, rad: number): Pt[] => Array.from({ length: 7 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 6; return [58 + Math.cos(a) * rad + rr(r, -1, 1), 68 + Math.sin(a) * rad + rr(r, -1, 1)] as Pt; });
    brushLine(s, r, arc(1.6, 3.6, 40), { w0: 16, w1: 10, col: C.lav, alpha: 0.8, bristles: 4 });
    brushLine(s, r, arc(2.4, 4.4, 28), { w0: 8, w1: 5, col: '#e3d8f7', alpha: 0.9, bristles: 2 });
    brushLine(s, r, arc(0.6, 1.8, 44), { w0: 12, w1: 6, col: C.gold, alpha: 0.9, bristles: 2 });
    brushLine(s, r, arc(3.2, 4.8, 46), { w0: 5, w1: 3, col: C.plumSoft, alpha: 0.35, bristles: 1, dry: 0.2 });
    s.globalCompositeOperation = 'source-over';
    return rimmed(shape, C.plum, 3.4, r);
  };
}

/** tiny flat white brush-dab sparkles (a comma, a tapered fleck, specks, a wisp), each with a faint silver-lavender rim */
function paintSpark(kind: number, rc: Rect): (g: CanvasRenderingContext2D) => HTMLCanvasElement {
  return () => {
    const r = mulberry(131 + kind * 7);
    const shape = newCanvas(rc.w, rc.h), s = shape.getContext('2d')!;
    if (kind === 0) brushLine(s, r, [[18, 42], [24, 24], [38, 12]], { w0: 7, w1: 2, col: '#ffffff', bristles: 1 });
    else if (kind === 1) brushLine(s, r, [[10, 40], [28, 28], [46, 14]], { w0: 5, col: '#ffffff', bristles: 2, dry: 0.1 });
    else for (let i = 0; i < 6; i++) { s.fillStyle = '#fff'; s.beginPath(); s.ellipse(28 + rr(r, -16, 16), 28 + rr(r, -14, 14), rr(r, 1.2, 3.4), rr(r, 1, 2.6), r() * 3, 0, 6.3); s.fill(); }
    if (kind === 3) brushLine(s, r, [[8, 40], [20, 12], [46, 24]], { w0: 4, col: '#f1ecff', bristles: 0 });
    return rimmed(shape, '#7f72b4', 1.2, r);
  };
}

let atlasCache: HTMLCanvasElement | null | undefined;
/** the shared atlas (built once, on first use; null on the server) */
export function getAtlas(): HTMLCanvasElement | null {
  if (atlasCache !== undefined) return atlasCache;
  if (typeof document === 'undefined') return null;
  const cv = newCanvas(ATLAS_W, ATLAS_H);
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  cell(g, CELLS.crescent, paintCrescent(CELLS.crescent));
  CELLS.spark.forEach((rc, i) => cell(g, rc, paintSpark(i, rc)));
  // paper grain: the alpha is thinned a little by a seeded noise
  const im = g.getImageData(0, 0, ATLAS_W, ATLAS_H), d = im.data, r = mulberry(7);
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) { const n = r(); if (n < 0.02) d[i] = Math.round(d[i] * 0.6); else if (n < 0.08) d[i] = Math.round(d[i] * 0.9); }
  g.putImageData(im, 0, 0);
  atlasCache = cv;
  return cv;
}

/** draw a cell scaled to a CSS-px box */
export function blit(g: CanvasRenderingContext2D, atlas: HTMLCanvasElement, rc: Rect, dx: number, dy: number, dw: number, dh: number) {
  g.drawImage(atlas, rc.x, rc.y, rc.w, rc.h, dx, dy, dw, dh);
}
