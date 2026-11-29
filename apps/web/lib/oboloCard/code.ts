import QRCode from 'qrcode';

/**
 * オボロカード's round code (client 2026-11-29, option A): a STANDARD QR code (error correction H), only drawn
 * differently — round dots, rounded finder eyes, dark ink on a light disc that keeps ≥ 4 modules of quiet zone all
 * round (also at the corners of the square), a small emblem in the centre (a few % of the modules, well inside H's 30%).
 * Everything is one list of shapes in module units, so the screen (SVG), the saved PNG (canvas) and the decode test
 * (lib/oboloCard/code.test.ts, jsQR on a raster of the same shapes) draw exactly the same code. Only the ring around it
 * ever moves (OboloCardFace); the code never does.
 */

export const CARD_INK = '#1a1206';
export const CARD_PAPER = '#fff8e6';
export const CARD_GOLD = '#d9b45a';
export const CARD_NIGHT = '#0b0a1a';

export type Fill = 'ink' | 'paper' | 'gold';
export const FILL: Record<Fill, string> = { ink: CARD_INK, paper: CARD_PAPER, gold: CARD_GOLD };

export type Shape =
  | { k: 'circle'; cx: number; cy: number; r: number; fill: Fill }
  | { k: 'rrect'; x: number; y: number; w: number; h: number; r: number; fill: Fill }
  | { k: 'poly'; pts: [number, number][]; fill: Fill };

export interface CardCode {
  /** modules across the code itself */
  size: number;
  version: number;
  /** the light disc: centre (in modules, the code spans 0..size) and radius */
  cx: number;
  cy: number;
  radius: number;
  shapes: Shape[];
  /** modules left out under the emblem (for the tests) */
  cleared: number;
}

/** the quiet zone kept light all round the code, in modules (the standard asks for 4) */
export const QUIET = 4;
/** a data dot's radius in modules (the alignment patterns are drawn whole: as loose dots they stop jsQR at some sizes) */
const DOT = 0.44;

/** the three 7×7 finder patterns' corners */
const finders = (n: number): [number, number][] => [
  [0, 0],
  [n - 7, 0],
  [0, n - 7],
];
const inFinder = (n: number, x: number, y: number) => finders(n).some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);

/** the centres of the 5×5 alignment patterns (ISO 18004 Annex E, as the qrcode package places them) */
export function alignmentCentres(version: number): [number, number][] {
  if (version === 1) return [];
  const size = version * 4 + 17;
  const count = Math.floor(version / 7) + 2;
  const step = size === 145 ? 26 : Math.ceil((size - 13) / (2 * count - 2)) * 2;
  const pos = [size - 7];
  for (let i = 1; i < count - 1; i++) pos[i] = pos[i - 1] - step;
  pos.push(6);
  pos.reverse();
  const out: [number, number][] = [];
  const last = pos.length - 1;
  for (let i = 0; i < pos.length; i++)
    for (let j = 0; j < pos.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      out.push([pos[j], pos[i]]);
    }
  return out;
}

/** to 3 decimals: the server's and the browser's sines can differ in the last digit (the SVG must hydrate the same) */
export const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** a five-pointed star around (cx, cy) */
export function star(cx: number, cy: number, outer: number, inner: number, turn = -Math.PI / 2): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = turn + (i * Math.PI) / 5;
    pts.push([r3(cx + r * Math.cos(a)), r3(cy + r * Math.sin(a))]);
  }
  return pts;
}

export function cardCode(text: string): CardCode {
  const q = QRCode.create(text, { errorCorrectionLevel: 'H' });
  const m = q.modules;
  const n = m.size;
  const c = n / 2;
  const radius = n * Math.SQRT1_2 + QUIET + 0.5;
  const shapes: Shape[] = [{ k: 'circle', cx: c, cy: c, r: radius, fill: 'paper' }];
  // the eyes: a rounded ring and a rounded pupil
  for (const [x, y] of finders(n)) {
    shapes.push({ k: 'rrect', x, y, w: 7, h: 7, r: 2.2, fill: 'ink' });
    shapes.push({ k: 'rrect', x: x + 1, y: y + 1, w: 5, h: 5, r: 1.5, fill: 'paper' });
    shapes.push({ k: 'rrect', x: x + 2, y: y + 2, w: 3, h: 3, r: 1, fill: 'ink' });
  }
  // the emblem: a gold coin with an ink star (オボロの星), under the dots — in a small round hole in the middle where
  // no data dot is drawn (a function module — an alignment pattern in a larger code — still is, on top of the coin)
  const e = Math.max(2.2, n * 0.085);
  shapes.push({ k: 'circle', cx: c, cy: c, r: e, fill: 'gold' });
  shapes.push({ k: 'poly', pts: star(c, c, e * 0.72, e * 0.3), fill: 'ink' });
  // the small eyes (alignment patterns), drawn whole like the finders — over the coin when one is in the middle
  const aligns = alignmentCentres(q.version);
  const inAlign = (x: number, y: number) => aligns.some(([ax, ay]) => Math.abs(x - ax) <= 2 && Math.abs(y - ay) <= 2);
  for (const [ax, ay] of aligns) {
    shapes.push({ k: 'rrect', x: ax - 2, y: ay - 2, w: 5, h: 5, r: 1.5, fill: 'ink' });
    shapes.push({ k: 'rrect', x: ax - 1, y: ay - 1, w: 3, h: 3, r: 0.9, fill: 'paper' });
    shapes.push({ k: 'circle', cx: ax + 0.5, cy: ay + 0.5, r: 0.55, fill: 'ink' });
  }
  let cleared = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (inFinder(n, x, y) || inAlign(x, y)) continue;
      const hole = Math.hypot(x + 0.5 - c, y + 0.5 - c) < e + 0.5 && !m.reservedBit[y * n + x];
      if (hole) {
        if (m.data[y * n + x]) cleared++;
        continue;
      }
      if (m.data[y * n + x]) shapes.push({ k: 'circle', cx: x + 0.5, cy: y + 0.5, r: DOT, fill: 'ink' });
    }
  return { size: n, version: q.version, cx: c, cy: c, radius, shapes, cleared };
}

const inRRect = (s: Extract<Shape, { k: 'rrect' }>, px: number, py: number) => {
  if (px < s.x || py < s.y || px > s.x + s.w || py > s.y + s.h) return false;
  const dx = Math.max(s.x + s.r - px, 0, px - (s.x + s.w - s.r));
  const dy = Math.max(s.y + s.r - py, 0, py - (s.y + s.h - s.r));
  return dx * dx + dy * dy <= s.r * s.r;
};
const inPoly = (pts: [number, number][], px: number, py: number) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
export function covers(s: Shape, px: number, py: number): boolean {
  if (s.k === 'circle') return (px - s.cx) ** 2 + (py - s.cy) ** 2 <= s.r * s.r;
  if (s.k === 'rrect') return inRRect(s, px, py);
  return inPoly(s.pts, px, py);
}

const rgb = (hex: string) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/**
 * The code as pixels (RGBA, the night around the disc), `scale` px a module — the same shapes the screen draws; used
 * by the decode test (and handy anywhere without a canvas).
 */
export function rasterize(code: CardCode, scale = 6): { width: number; height: number; data: Uint8ClampedArray } {
  const span = Math.ceil(code.radius * 2 + 2);
  const off = span / 2 - code.cx;
  const width = Math.ceil(span * scale);
  const height = width;
  const data = new Uint8ClampedArray(width * height * 4);
  const night = rgb(CARD_NIGHT);
  const cols = Object.fromEntries(Object.entries(FILL).map(([k, v]) => [k, rgb(v)])) as Record<Fill, number[]>;
  // only the shapes near a pixel are tested: dots (drawn last) by their module, the rest every time in order
  const big = code.shapes.filter((s) => s.k !== 'circle' || s.r > 1);
  const dots = new Map<number, Shape>();
  for (const s of code.shapes) if (s.k === 'circle' && s.r <= 1) dots.set(Math.floor(s.cy) * code.size + Math.floor(s.cx), s);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const px = (x + 0.5) / scale - off;
      const py = (y + 0.5) / scale - off;
      let col = night;
      for (const s of big) if (covers(s, px, py)) col = cols[s.fill];
      const mx = Math.floor(px);
      const my = Math.floor(py);
      // the dots come last (over the emblem)
      const d = mx >= 0 && my >= 0 && mx < code.size && my < code.size ? dots.get(my * code.size + mx) : undefined;
      if (d && covers(d, px, py)) col = cols[d.fill];
      const i = (y * width + x) * 4;
      data[i] = col[0];
      data[i + 1] = col[1];
      data[i + 2] = col[2];
      data[i + 3] = 255;
    }
  return { width, height, data };
}

/** draws the code on a canvas, centred at (x, y) with the disc `diameter` px across */
export function drawCode(ctx: CanvasRenderingContext2D, code: CardCode, x: number, y: number, diameter: number) {
  const k = diameter / (code.radius * 2);
  ctx.save();
  ctx.translate(x - code.cx * k, y - code.cy * k);
  ctx.scale(k, k);
  for (const s of code.shapes) {
    ctx.fillStyle = FILL[s.fill];
    ctx.beginPath();
    if (s.k === 'circle') ctx.arc(s.cx, s.cy, s.r, 0, Math.PI * 2);
    else if (s.k === 'rrect') ctx.roundRect(s.x, s.y, s.w, s.h, s.r);
    else s.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
