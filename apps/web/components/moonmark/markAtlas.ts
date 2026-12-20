/**
 * The ONE shared atlas of the unread marks, painted at load with seeded brush stamps (no icons, no emoji, no glow, no blur; like the brush-dab atlas in moon3d/lift.ts).
 * 1152 x 280, cells are 2x the CSS size of the mark (sharp on a 2x iPad):
 *   row 0: six bases (crescent, seal, letter, cloud, ribbon), three moon-phase dabs, four white brush sparkles
 *   row 1/2: hand-lettered brush numerals 0-9 and "+", cream with a plum rim (for the sky / the floor) and plain plum ink (on the light bases)
 * Everything is composed from it with drawImage, so a mark costs no per-friend material and no extra draw call (it is DOM / 2D canvas, not WebGL).
 */
export type Rect = { x: number; y: number; w: number; h: number };
export const ATLAS_W = 1152;
export const ATLAS_H = 280;
export const GLYPHS = '0123456789+';
export const CELLS = {
  crescent: { x: 0, y: 0, w: 128, h: 128 },
  seal: { x: 128, y: 0, w: 128, h: 128 },
  letter: { x: 256, y: 0, w: 128, h: 128 },
  cloud: { x: 384, y: 0, w: 160, h: 128 },
  ribbon: { x: 544, y: 0, w: 192, h: 128 },
  phase: [0, 1, 2].map((i): Rect => ({ x: 736 + i * 64, y: 0, w: 64, h: 64 })),
  spark: [0, 1, 2, 3].map((i): Rect => ({ x: 928 + i * 56, y: 0, w: 56, h: 56 })),
} as const;
export const GLYPH_W = 48;
export const GLYPH_H = 64;
export type Ink = 'rim' | 'ink';
export const glyphCell = (ch: string, ink: Ink): Rect => ({ x: Math.max(0, GLYPHS.indexOf(ch)) * GLYPH_W, y: ink === 'rim' ? 136 : 208, w: GLYPH_W, h: GLYPH_H });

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

// ---------------------------------------------------------------- numerals
/** centre lines of the numerals in a unit box (x 0..1, y 0..1): each glyph is one or two brush strokes */
const SKELETON: Record<string, Pt[][]> = {
  '0': [[[0.5, 0.0], [0.15, 0.2], [0.1, 0.62], [0.3, 0.96], [0.62, 0.98], [0.86, 0.66], [0.88, 0.28], [0.7, 0.04], [0.5, 0.0]]],
  '1': [[[0.2, 0.26], [0.5, 0.0], [0.52, 0.5], [0.5, 1.0]]],
  '2': [[[0.1, 0.24], [0.28, 0.02], [0.62, 0.02], [0.82, 0.22], [0.7, 0.46], [0.4, 0.7], [0.12, 0.98], [0.9, 0.97]]],
  '3': [[[0.1, 0.12], [0.45, 0.0], [0.8, 0.14], [0.7, 0.4], [0.38, 0.5], [0.8, 0.62], [0.86, 0.86], [0.5, 1.0], [0.1, 0.88]]],
  '4': [[[0.68, 0.0], [0.1, 0.66], [0.94, 0.7]], [[0.7, 0.2], [0.68, 1.0]]],
  '5': [[[0.82, 0.02], [0.2, 0.05], [0.14, 0.45], [0.55, 0.38], [0.86, 0.62], [0.78, 0.92], [0.45, 1.0], [0.1, 0.88]]],
  '6': [[[0.78, 0.08], [0.4, 0.0], [0.15, 0.4], [0.12, 0.76], [0.3, 1.0], [0.66, 0.98], [0.86, 0.74], [0.66, 0.5], [0.3, 0.55], [0.14, 0.72]]],
  '7': [[[0.08, 0.06], [0.86, 0.02], [0.52, 0.5], [0.36, 1.0]]],
  '8': [[[0.5, 0.5], [0.2, 0.34], [0.3, 0.04], [0.66, 0.04], [0.78, 0.34], [0.5, 0.5], [0.16, 0.72], [0.24, 0.98], [0.6, 1.0], [0.86, 0.74], [0.5, 0.5]]],
  '9': [[[0.22, 0.92], [0.6, 1.0], [0.85, 0.6], [0.88, 0.24], [0.7, 0.0], [0.34, 0.02], [0.14, 0.26], [0.34, 0.5], [0.7, 0.45], [0.86, 0.28]]],
  '+': [[[0.5, 0.22], [0.5, 0.8]], [[0.14, 0.52], [0.86, 0.5]]],
};

function paintGlyph(g: CanvasRenderingContext2D, ch: string, ink: Ink, seed: number) {
  const r = mulberry(seed);
  const bx = 9, by = 9, bw = 30, bh = 46;
  const plus = ch === '+';
  const strokes = SKELETON[ch].map((s) => s.map(([x, y]): Pt => [bx + (plus ? 0.1 + x * 0.8 : x) * bw + rr(r, -0.8, 0.8), by + (plus ? 0.1 + y * 0.8 : y) * bh + rr(r, -0.8, 0.8)]));
  const w = plus ? 7.6 : 7.2;
  if (ink === 'rim') {
    for (const s of strokes) brushLine(g, r, s, { w0: w + 4.6, w1: w + 3.8, col: C.plum, alpha: 0.95, bristles: 0, taper: false });
    for (const s of strokes) brushLine(g, r, s, { w0: w + 0.2, w1: w - 0.8, col: C.cream, alpha: 0.98, bristle: '#e9dcf6', bristles: 2, taper: false });
  } else {
    for (const s of strokes) brushLine(g, r, s, { w0: w, w1: w - 0.8, col: C.ink, alpha: 0.96, bristle: '#2d2350', bristles: 2, taper: false });
  }
}

// ---------------------------------------------------------------- the bases
function paintCrescent(rc: Rect): (g: CanvasRenderingContext2D) => HTMLCanvasElement {
  return (g) => {
    const r = mulberry(31), cvs = g.canvas;
    const shape = newCanvas(rc.w, rc.h), s = shape.getContext('2d')!;
    wash(s, r, ring(60, 68, 46, 47, 0.07, r, 18), { fill: '#cfc4ee', rim: C.lavDeep, bloom: C.cream, dark: C.lavDeep, edge: 0.45 });
    // the bite: a wobbly disc taken out toward the upper right
    s.globalCompositeOperation = 'destination-out'; s.fillStyle = '#000'; s.globalAlpha = 1; smoothPath(s, ring(94, 42, 40, 41, 0.06, r, 18)); s.fill();
    s.globalCompositeOperation = 'source-atop';
    // dry-brush strokes following the curve: silver-lavender low left, cream light on the outer top, pale gold at the lower tip
    const arc = (a0: number, a1: number, rad: number): Pt[] => Array.from({ length: 7 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 6; return [60 + Math.cos(a) * rad + rr(r, -1, 1), 68 + Math.sin(a) * rad + rr(r, -1, 1)] as Pt; });
    brushLine(s, r, arc(1.7, 3.5, 36), { w0: 12, w1: 8, col: C.lav, alpha: 0.75, bristles: 4 });
    brushLine(s, r, arc(2.6, 4.6, 40), { w0: 7, w1: 4, col: C.cream, alpha: 0.9, bristles: 3, dry: 0.12 });
    brushLine(s, r, arc(0.7, 1.8, 38), { w0: 9, w1: 5, col: C.gold, alpha: 0.85, bristles: 2 });
    brushLine(s, r, arc(3.4, 5.0, 24), { w0: 5, w1: 3, col: C.lavPale, alpha: 0.7, bristles: 2 });
    s.globalCompositeOperation = 'source-over';
    void cvs;
    return rimmed(shape, C.plumSoft, 2.6, r);
  };
}

function paintSeal(rc: Rect): (g: CanvasRenderingContext2D) => HTMLCanvasElement {
  return () => {
    const r = mulberry(47);
    const shape = newCanvas(rc.w, rc.h), s = shape.getContext('2d')!;
    wash(s, r, ring(64, 62, 47, 45, 0.11, r, 18), { fill: C.lav, rim: C.lavDeep, bloom: C.lavPale, dark: C.lavDeep, edge: 1.2 });
    // a drip of wax at the lower right
    wash(s, r, ring(88, 100, 11, 13, 0.18, r, 10), { fill: C.lav, rim: C.lavDeep, edge: 0.8 });
    wash(s, r, ring(64, 62, 33, 32, 0.09, r, 16), { fill: C.gold, rim: C.goldDeep, bloom: C.cream, dark: C.goldDeep, edge: 0.9 });
    // the pressed ring: a thin broken line in the pale gold, a few bristle arcs on the lavender
    for (let k = 0; k < 3; k++) { const a0 = rr(r, 0, 6.28), p: Pt[] = Array.from({ length: 6 }, (_, i) => { const a = a0 + i * 0.32; return [64 + Math.cos(a) * 40 + rr(r, -1, 1), 62 + Math.sin(a) * 39 + rr(r, -1, 1)] as Pt; }); brushLine(s, r, p, { w0: 3.4, col: C.lavPale, alpha: 0.8, bristles: 1 }); }
    return rimmed(shape, C.plumSoft, 2.6, r);
  };
}

function paintLetter(rc: Rect): (g: CanvasRenderingContext2D) => HTMLCanvasElement {
  return () => {
    const r = mulberry(59);
    const shape = newCanvas(rc.w, rc.h), s = shape.getContext('2d')!;
    s.save(); s.translate(60, 60); s.rotate(-0.1); s.translate(-60, -60);
    // the paper: a slightly crooked folded sheet
    const paper: Pt[] = [[14, 26], [58, 20], [104, 24], [108, 56], [106, 92], [60, 96], [16, 90], [12, 58]];
    wash(s, r, paper, { fill: C.cream, rim: '#bfb2dc', bloom: '#ece4f8', dark: '#cdbfe6', edge: 0.6 });
    // fold lines: the flap (a V from the top corners) and the bottom folds
    brushLine(s, r, [[17, 29], [40, 50], [60, 62], [80, 50], [101, 28]], { w0: 3.2, col: '#a99bd0', alpha: 0.85, bristles: 1 });
    brushLine(s, r, [[16, 88], [38, 66], [52, 60]], { w0: 2.2, col: '#c4b8e2', alpha: 0.8, bristles: 0 });
    brushLine(s, r, [[104, 88], [82, 66], [68, 60]], { w0: 2.2, col: '#c4b8e2', alpha: 0.8, bristles: 0 });
    // the ribbon string around the middle, a gold bow on top
    brushLine(s, r, [[12, 58], [40, 60], [70, 56], [108, 58]], { w0: 5, col: C.goldDeep, alpha: 0.92, bristle: C.gold, bristles: 2, taper: false });
    brushLine(s, r, [[60, 56], [44, 40], [38, 52], [60, 58]], { w0: 5, col: C.gold, alpha: 0.95, bristle: C.goldDeep, bristles: 2, closed: false, taper: false });
    brushLine(s, r, [[60, 56], [78, 38], [86, 50], [62, 58]], { w0: 5, col: C.gold, alpha: 0.95, bristle: C.goldDeep, bristles: 2, taper: false });
    brushLine(s, r, [[60, 58], [52, 74], [46, 82]], { w0: 4, w1: 2, col: C.gold, alpha: 0.95, bristles: 1 });
    brushLine(s, r, [[62, 58], [72, 72], [80, 76]], { w0: 4, w1: 2, col: C.gold, alpha: 0.95, bristles: 1 });
    wash(s, r, ring(60, 56, 6, 5.5, 0.15, r, 8), { fill: C.goldDeep, edge: 0.5 });
    s.restore();
    // the count dab: a lavender painted blot at the lower right, holds the numeral
    wash(s, r, ring(92, 94, 28, 26, 0.12, r, 14), { fill: C.lav, rim: C.lavDeep, bloom: C.lavPale, dark: C.lavDeep, edge: 1 });
    wash(s, r, ring(92, 94, 21, 19, 0.1, r, 12), { fill: C.cream, bloom: C.lavPale, edge: 0.7, alpha: 0.96 });
    return rimmed(shape, C.plumSoft, 2.4, r);
  };
}

function paintCloud(rc: Rect): (g: CanvasRenderingContext2D) => HTMLCanvasElement {
  return () => {
    const r = mulberry(71);
    const shape = newCanvas(rc.w, rc.h), s = shape.getContext('2d')!;
    // a soft speech cloud: lumpy body + a tail curling to the lower left
    const body: Pt[] = [[28, 62], [34, 36], [58, 24], [84, 20], [112, 30], [134, 44], [138, 70], [120, 90], [90, 96], [60, 98], [42, 92], [30, 84]];
    wash(s, r, body.map(([x, y]) => [x + rr(r, -2, 2), y + rr(r, -2, 2)] as Pt), { fill: C.cream, rim: '#a99bd6', bloom: '#e9e1fa', dark: '#cbbfe8', edge: 1.3 });
    wash(s, r, [[36, 86], [52, 96], [60, 104], [44, 116], [30, 112], [38, 102]], { fill: C.cream, rim: '#a99bd6', edge: 1 });
    // a few light wash strokes along the inside, lavender at the lower edge, pale gold up top
    brushLine(s, r, [[44, 80], [70, 90], [104, 88], [128, 72]], { w0: 6, w1: 4, col: '#d8cdf2', alpha: 0.7, bristles: 3 });
    brushLine(s, r, [[44, 40], [66, 32], [92, 30]], { w0: 4, w1: 3, col: C.gold, alpha: 0.6, bristles: 1 });
    return rimmed(shape, C.plumSoft, 2.4, r);
  };
}

function paintRibbon(rc: Rect): (g: CanvasRenderingContext2D) => HTMLCanvasElement {
  return () => {
    const r = mulberry(83);
    const shape = newCanvas(rc.w, rc.h), s = shape.getContext('2d')!;
    // a streamer: a wavy band, wide in the middle, swallow-tail at the right; the top and bottom edges follow the same wave
    const top: Pt[] = [], bot: Pt[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, x = 22 + t * 138, wave = Math.sin(t * 5.2 + 0.4) * 9 - t * 4, wd = 15 + Math.sin(t * 3.14) * 10;
      top.push([x, 62 + wave - wd]); bot.push([x, 62 + wave + wd]);
    }
    const tailTop: Pt = [176, top[8][1] - 6], tailBot: Pt = [178, bot[8][1] + 8], notch: Pt = [164, (top[8][1] + bot[8][1]) / 2];
    const outline: Pt[] = [...top, tailTop, notch, tailBot, ...bot.reverse(), [16, 66]];
    s.save();
    const grad = s.createLinearGradient(20, 0, 176, 0);
    grad.addColorStop(0, '#cdbfee'); grad.addColorStop(0.45, '#f6efdc'); grad.addColorStop(1, '#f1d68c');
    s.fillStyle = grad; s.globalAlpha = 0.98; smoothPath(s, outline); s.fill();
    s.restore();
    s.save(); smoothPath(s, outline); s.clip();
    // dry bristle streaks along the length
    for (let k = 0; k < 7; k++) { const dy = (k - 3) * 6; brushLine(s, r, Array.from({ length: 7 }, (_, i) => [24 + i * 22, 62 + dy + Math.sin(i * 0.87 + 0.4) * 9 + rr(r, -1, 1) - i * 0.7] as Pt), { w0: rr(r, 1.4, 3), col: k % 2 ? C.lavDeep : C.goldDeep, alpha: rr(r, 0.2, 0.4), bristles: 0, dry: 0.15 }); }
    s.restore();
    // the knot at the left end, two tiny tails
    wash(s, r, ring(26, 62, 9, 10, 0.2, r, 9), { fill: C.goldDeep, rim: '#a47c2a', edge: 0.6 });
    brushLine(s, r, [[22, 70], [14, 84], [10, 94]], { w0: 4, w1: 2, col: C.gold, alpha: 0.95, bristles: 1 });
    brushLine(s, r, [[28, 70], [26, 86], [30, 96]], { w0: 4, w1: 2, col: C.lav, alpha: 0.95, bristles: 1 });
    return rimmed(shape, C.plumSoft, 2.4, r);
  };
}

/** a moon-phase dab: the dark part in a soft lavender, the lit part in pale gold; kind 0 crescent, 1 half, 2 gibbous */
function paintPhase(kind: number, rc: Rect): (g: CanvasRenderingContext2D) => HTMLCanvasElement {
  return () => {
    const r = mulberry(97 + kind * 13);
    const shape = newCanvas(rc.w, rc.h), s = shape.getContext('2d')!;
    const R = 24, cx = 32, cy = 33;
    wash(s, r, ring(cx, cy, R, R, 0.07, r, 14), { fill: '#a597d6', alpha: 0.9, edge: 0.7 });
    const lit = newCanvas(rc.w, rc.h), l = lit.getContext('2d')!;
    wash(l, r, ring(cx, cy, R * 0.97, R * 0.97, 0.06, r, 14), { fill: kind === 0 ? '#f5e6b0' : C.gold, bloom: C.cream, edge: 0.7 });
    l.globalCompositeOperation = 'destination-out'; l.fillStyle = '#000';
    if (kind === 0) { smoothPath(l, ring(cx + 15, cy - 3, R * 0.95, R * 0.98, 0.05, r, 14)); l.fill(); }
    else if (kind === 1) { l.fillRect(cx + 1, 0, rc.w, rc.h); }
    else { smoothPath(l, ring(cx + R * 1.18, cy, R * 0.55, R * 1.1, 0.05, r, 12)); l.fill(); }
    s.drawImage(lit, 0, 0);
    return rimmed(shape, C.plumSoft, 1.6, r);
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
  cell(g, CELLS.seal, paintSeal(CELLS.seal));
  cell(g, CELLS.letter, paintLetter(CELLS.letter));
  cell(g, CELLS.cloud, paintCloud(CELLS.cloud));
  cell(g, CELLS.ribbon, paintRibbon(CELLS.ribbon));
  CELLS.phase.forEach((rc, i) => cell(g, rc, paintPhase(i, rc)));
  CELLS.spark.forEach((rc, i) => cell(g, rc, paintSpark(i, rc)));
  for (const ink of ['rim', 'ink'] as const) {
    [...GLYPHS].forEach((ch, i) => cell(g, glyphCell(ch, ink), (gg) => paintGlyph(gg, ch, ink, 500 + i * 17 + (ink === 'ink' ? 3 : 0))));
  }
  // paper grain: the alpha is thinned a little by a seeded noise (kept light so the numerals stay sharp)
  const im = g.getImageData(0, 0, ATLAS_W, ATLAS_H), d = im.data, r = mulberry(7);
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0 && d[i] < 255 + 1) { const n = r(); if (n < 0.025) d[i] = Math.round(d[i] * 0.6); else if (n < 0.1) d[i] = Math.round(d[i] * 0.88); }
  g.putImageData(im, 0, 0);
  atlasCache = cv;
  return cv;
}

/** draw a cell scaled to a CSS-px box */
export function blit(g: CanvasRenderingContext2D, atlas: HTMLCanvasElement, rc: Rect, dx: number, dy: number, dw: number, dh: number) {
  g.drawImage(atlas, rc.x, rc.y, rc.w, rc.h, dx, dy, dw, dh);
}

/** draw numeral glyphs centred on (cx, cy), each `h` px tall (the glyph box is 30 x 46 of 48 x 64) */
export function drawGlyphs(g: CanvasRenderingContext2D, atlas: HTMLCanvasElement, glyphs: string[], cx: number, cy: number, h: number, ink: Ink) {
  const sc = h / 46, cw = GLYPH_W * sc, ch = GLYPH_H * sc;
  const adv = (c: string) => (c === '+' ? 24 : 26) * sc;
  const total = glyphs.reduce((a, c) => a + adv(c), 0);
  let x = cx - total / 2;
  for (const c of glyphs) { blit(g, atlas, glyphCell(c, ink), x + adv(c) / 2 - cw / 2, cy - ch / 2, cw, ch); x += adv(c); }
}
