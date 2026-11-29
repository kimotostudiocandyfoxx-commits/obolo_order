import { r3, star } from './code';

/**
 * The magic circle / constellation ring around オボロカード's round code (gold on the night). Its geometry is in units
 * where the code's light disc has radius 100 (the ring runs from 104 to 140), centred at 0,0 — the screen draws it as
 * SVG and turns it slowly (OboloCardFace); the saved PNG draws the same parts still on the canvas.
 */
export const RING_OUTER = 140;

export interface RingParts {
  circles: { r: number; w: number; dash?: [number, number] }[];
  ticks: { a: number; r1: number; r2: number; w: number }[];
  stars: { pts: [number, number][] }[];
  /** the constellation: its points and the lines between them */
  dots: { x: number; y: number; r: number }[];
  lines: [number, number, number, number][];
}

export const at = (a: number, r: number): [number, number] => [r3(r * Math.cos(a)), r3(r * Math.sin(a))];

/** a small fixed pseudo-random (the ring is the same for everyone and every time) */
function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function ringParts(): RingParts {
  const circles: RingParts['circles'] = [
    { r: 105, w: 1.4 },
    { r: 111, w: 0.6 },
    { r: 127, w: 0.6, dash: [2, 3] },
    { r: 133, w: 1.2 },
    { r: 139, w: 0.5 },
  ];
  const ticks: RingParts['ticks'] = [];
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    const big = i % 10 === 0;
    ticks.push({ a, r1: 105, r2: big ? 113 : i % 5 === 0 ? 110 : 108, w: big ? 1.2 : 0.5 });
  }
  // twelve stars between the rings, a bigger one every quarter
  const stars: RingParts['stars'] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const [x, y] = at(a, 119.5);
    const big = i % 3 === 0;
    stars.push({ pts: star(x, y, big ? 5.2 : 3, big ? 2 : 1.2, a) });
  }
  // constellations: little groups of stars in the band, joined by thin lines
  const r = rand(29);
  const dots: RingParts['dots'] = [];
  const lines: RingParts['lines'] = [];
  for (let g = 0; g < 12; g++) {
    const a0 = ((g + 0.5) / 12) * Math.PI * 2 - Math.PI / 2;
    const n = 3 + Math.floor(r() * 2);
    let prev: [number, number] | null = null;
    for (let k = 0; k < n; k++) {
      const a = a0 - 0.16 + (k / (n - 1)) * 0.32 + (r() - 0.5) * 0.05;
      const p = at(a, 114.5 + r() * 10);
      dots.push({ x: p[0], y: p[1], r: r3(0.7 + r() * 0.9) });
      if (prev) lines.push([prev[0], prev[1], p[0], p[1]]);
      prev = p;
    }
  }
  return { circles, ticks, stars, dots, lines };
}

/** draws the ring still on a canvas, centred at (x, y), `scale` px a unit */
export function drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, gold: string) {
  const p = ringParts();
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;
  for (const c of p.circles) {
    ctx.lineWidth = c.w;
    ctx.setLineDash(c.dash ?? []);
    ctx.beginPath();
    ctx.arc(0, 0, c.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const t of p.ticks) {
    ctx.lineWidth = t.w;
    ctx.beginPath();
    ctx.moveTo(...at(t.a, t.r1));
    ctx.lineTo(...at(t.a, t.r2));
    ctx.stroke();
  }
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 0.4;
  for (const [x1, y1, x2, y2] of p.lines) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const d of p.dots) {
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of p.stars) {
    ctx.beginPath();
    s.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
