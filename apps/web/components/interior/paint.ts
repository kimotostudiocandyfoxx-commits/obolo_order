import * as THREE from 'three';
import { RICH, brushFlow, inkLine, inkRow, knot, moss, shafts, vignetteY } from './paintBrush';

/**
 * Hand-painted canvas textures of the My Tree room (gouache / toon, warm wood, no glow). Everything is painted once at load with seeded
 * strokes, so the room costs no image downloads. Colours follow the meadow (look.ts PAL) and the r68 v3 concept: honey wood, a cream
 * paper lantern with pink blossoms, green ivy, cream mats, a gold-wood rim.
 */
export const C = {
  wood1: '#d79c5e',
  wood2: '#c98a4e',
  wood3: '#b4743f',
  woodD: '#8a5530',
  woodL: '#efc283',
  ink: '#6b4423',
  cream: '#fbefd6',
  paper: '#fff6e2',
  leaf1: '#6fb552',
  leaf2: '#4f9a45',
  leaf3: '#9fd46a',
  pink: '#f59bb4',
  pinkD: '#e0718f',
  gold: '#d9a94b',
  haze: '#e7c08c',
  sky: '#9fcaf2',
  grass: '#92d248',
};

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296);
}

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}
export function tex(c: HTMLCanvasElement, opts: { repeat?: boolean; mips?: boolean } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (opts.mips === false) (t.generateMipmaps = false), (t.minFilter = THREE.LinearFilter);
  return t;
}

/** a soft-edged gouache stroke: a tapered blob along a short line */
export function stroke(g: CanvasRenderingContext2D, x: number, y: number, len: number, wid: number, ang: number, col: string, a = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.globalAlpha = a;
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(-len / 2, 0);
  g.bezierCurveTo(-len / 4, -wid / 2, len / 4, -wid / 2.2, len / 2, 0);
  g.bezierCurveTo(len / 4, wid / 2.4, -len / 4, wid / 2, -len / 2, 0);
  g.fill();
  g.restore();
}
/** a leaf: pointed ellipse with a light vein */
export function leaf(g: CanvasRenderingContext2D, x: number, y: number, s: number, ang: number, col: string) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(s * 0.55, -s * 0.42, s, 0);
  g.quadraticCurveTo(s * 0.55, s * 0.42, 0, 0);
  g.fill();
  g.strokeStyle = 'rgba(255,255,220,.35)';
  g.lineWidth = Math.max(1, s * 0.06);
  g.beginPath();
  g.moveTo(s * 0.1, 0);
  g.lineTo(s * 0.85, 0);
  g.stroke();
  g.restore();
}
/** a five-petal blossom */
export function blossom(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, mid = '#f7d36a', rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = col;
  for (let i = 0; i < 5; i++) {
    g.rotate((Math.PI * 2) / 5);
    g.beginPath();
    g.ellipse(r * 0.55, 0, r * 0.55, r * 0.38, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,.35)';
  g.beginPath();
  g.ellipse(-r * 0.2, -r * 0.25, r * 0.3, r * 0.18, -0.6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = mid;
  g.beginPath();
  g.arc(0, 0, r * 0.22, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
/** an ivy strand hanging along a path of points */
function ivy(g: CanvasRenderingContext2D, pts: [number, number][], R: () => number, s = 14) {
  g.strokeStyle = '#5c8a3a';
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    for (let k = 0; k < 3; k++) {
      const t = R();
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      leaf(g, x, y, s * (0.7 + R() * 0.6), R() * Math.PI * 2, [C.leaf1, C.leaf2, C.leaf3][Math.floor(R() * 3)]);
    }
  }
}

/** one floor band of the round wall (tiles horizontally; repeated per floor vertically): wood boards, a shelf ledge with ivy, the
 *  lantern's warm light painted in the middle of the band */
export function wallTex() {
  const W = 1024, H = 512;
  const [c, g] = canvas(W, H);
  const R = rng(11);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#b97b45');
  grd.addColorStop(0.35, '#d99f60');
  grd.addColorStop(0.62, '#e3ad6b');
  grd.addColorStop(1, '#a8693a');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  // boards
  let x = 0;
  while (x < W) {
    const w = 70 + Math.floor(R() * 50);
    const ww = Math.min(w, W - x);
    g.fillStyle = `rgba(${R() > 0.5 ? '255,226,170' : '120,70,30'},${0.05 + R() * 0.09})`;
    g.fillRect(x, 0, ww, H);
    // grain
    for (let k = 0; k < 9; k++) {
      const gx = x + 6 + R() * (ww - 12);
      g.strokeStyle = `rgba(${R() > 0.4 ? '120,66,30' : '255,230,180'},${0.1 + R() * 0.12})`;
      g.lineWidth = 1 + R() * 2.2;
      g.beginPath();
      g.moveTo(gx, 0);
      for (let y = 0; y <= H; y += 32) g.lineTo(gx + Math.sin(y * 0.02 + k) * 3, y);
      g.stroke();
    }
    if (R() > 0.6) {
      g.fillStyle = 'rgba(110,60,25,.35)';
      g.beginPath();
      g.ellipse(x + ww / 2, 80 + R() * 300, 6, 11, 0, 0, Math.PI * 2);
      g.fill();
    }
    // the seam (a soft dark line with a light edge)
    g.fillStyle = 'rgba(100,55,25,.5)';
    g.fillRect(x + ww - 3, 0, 3, H);
    g.fillStyle = 'rgba(255,225,170,.25)';
    g.fillRect(x + ww, 0, 2, H);
    x += w;
  }
  // the shelf ledge near the top of the band and its shadow
  const sy = 92;
  const sh = g.createLinearGradient(0, sy + 14, 0, sy + 44);
  sh.addColorStop(0, 'rgba(90,48,20,.38)');
  sh.addColorStop(1, 'rgba(90,48,20,0)');
  g.fillStyle = sh;
  g.fillRect(0, sy + 14, W, 30);
  g.fillStyle = '#9a5f33';
  g.fillRect(0, sy, W, 16);
  g.fillStyle = '#c88a50';
  g.fillRect(0, sy, W, 6);
  // little pots and books on the shelf (wrapping)
  for (let i = 0; i < 9; i++) {
    const px = (i / 9) * W + R() * 40;
    if (R() > 0.5) {
      // a pot with a leafy plant
      g.fillStyle = ['#d9785a', '#e7a35d', '#7fb3d9'][i % 3];
      g.beginPath();
      g.moveTo(px - 13, sy);
      g.lineTo(px - 10, sy - 22);
      g.lineTo(px + 10, sy - 22);
      g.lineTo(px + 13, sy);
      g.fill();
      for (let k = 0; k < 6; k++) leaf(g, px, sy - 22, 16 + R() * 8, -Math.PI / 2 + (R() - 0.5) * 2.2, [C.leaf1, C.leaf2, C.leaf3][k % 3]);
    } else {
      for (let k = 0; k < 3 + Math.floor(R() * 3); k++) {
        g.fillStyle = ['#8fb6d9', '#e59a7a', '#f2d37a', '#a7c97f', '#c9a0d9'][Math.floor(R() * 5)];
        const bh = 22 + R() * 14;
        g.fillRect(px + k * 9, sy - bh, 8, bh);
      }
    }
  }
  // ivy draped from the ledge
  for (let i = 0; i < 5; i++) {
    const x0 = (i / 5) * W + R() * 120;
    const pts: [number, number][] = [];
    for (let k = 0; k < 6; k++) pts.push([x0 + Math.sin(k * 1.3 + i) * 26 + k * 6, sy + 10 + k * (18 + R() * 16)]);
    ivy(g, pts, R, 15);
  }
  // the baseboard
  g.fillStyle = 'rgba(80,42,18,.35)';
  g.fillRect(0, H - 34, W, 34);
  g.fillStyle = '#a46636';
  g.fillRect(0, H - 30, W, 8);
  if (RICH) {
    // the richer pass: brushy flow over the boards (mostly vertical, swirling a little), knots, moss at the baseboard, ink on the shelf
    // and baseboard edges, flat light shafts, a soft vignette at the band's top and bottom
    brushFlow(g, W, H, { n: 900, seed: 101, len: [26, 70], wid: [4, 10], angle: (x, y) => Math.PI / 2 + 0.35 * Math.sin(x * 0.013 + y * 0.008), light: 'rgba(255,228,176,1)', dark: 'rgba(112,62,26,1)', a: 0.13 });
    for (let i = 0; i < 7; i++) knot(g, ((i + R()) / 7) * W, 180 + R() * 240, 7 + R() * 5, 300 + i);
    for (let x = 10; x < W; x += 90 + R() * 70) moss(g, x, H - 36, 16 + R() * 8, 500 + x);
    inkRow(g, W, sy, 3.5, 7);
    inkRow(g, W, sy + 16, 3, 8);
    inkRow(g, W, H - 30, 3, 9);
    shafts(g, W, H, 77, 2);
    vignetteY(g, W, H, 0.3, 0.26);
  }
  // lantern light: a warm wash in the middle of the band (painted, no bloom)
  const lw = g.createLinearGradient(0, 0, 0, H);
  lw.addColorStop(0, 'rgba(255,214,150,0)');
  lw.addColorStop(0.5, 'rgba(255,214,150,.22)');
  lw.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = lw;
  g.fillRect(0, 0, W, H);
  return tex(c, { repeat: true });
}

/** the floor: boards, the round rug with a leafy border, a warm light pool, darker toward the wall */
export function floorTex() {
  const S = 1024;
  const [c, g] = canvas(S, S);
  const R = rng(23);
  g.fillStyle = '#c88a50';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 46) {
    g.fillStyle = `rgba(${R() > 0.5 ? '255,220,160' : '110,60,25'},${0.06 + R() * 0.1})`;
    g.fillRect(0, y, S, 46);
    g.fillStyle = 'rgba(100,55,25,.42)';
    g.fillRect(0, y + 44, S, 2);
    let x = R() * 200;
    while (x < S) {
      g.fillRect(x, y, 2, 46);
      x += 180 + R() * 240;
    }
    for (let k = 0; k < 4; k++) stroke(g, R() * S, y + 10 + R() * 26, 120 + R() * 200, 3, 0, 'rgba(120,66,30,.16)');
  }
  const m = S / 2;
  if (RICH) {
    // board grain as brush strokes along the boards, then a slow swirl toward the middle (the Van Gogh flow), knots
    brushFlow(g, S, S, { n: 1400, seed: 211, len: [30, 90], wid: [4, 9], angle: () => 0, light: 'rgba(255,224,168,1)', dark: 'rgba(104,56,22,1)', a: 0.12 });
    brushFlow(g, S, S, { n: 700, seed: 213, len: [24, 60], wid: [5, 11], angle: (x, y) => Math.atan2(y - m, x - m) + Math.PI / 2 + 0.3, light: 'rgba(255,232,186,1)', dark: 'rgba(96,50,20,1)', a: 0.08 });
    for (let i = 0; i < 16; i++) knot(g, R() * S, R() * S, 6 + R() * 6, 700 + i);
  }
  // light pool
  const lp = g.createRadialGradient(m, m, 40, m, m, m);
  lp.addColorStop(0, 'rgba(255,222,160,.35)');
  lp.addColorStop(0.55, 'rgba(255,222,160,.06)');
  lp.addColorStop(1, 'rgba(80,40,15,.55)');
  g.fillStyle = lp;
  g.fillRect(0, 0, S, S);
  // the rug (cream, a green leaf border, a soft inner ring)
  const rr = S * 0.34;
  g.fillStyle = '#e6cc98';
  g.beginPath();
  g.ellipse(m, m, rr, rr, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#d8c497';
  g.lineWidth = 10;
  g.beginPath();
  g.arc(m, m, rr * 0.78, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2;
    leaf(g, m + Math.cos(a) * rr * 0.9, m + Math.sin(a) * rr * 0.9, 26, a + Math.PI / 2 + (i % 2 ? 0.5 : -0.5), i % 3 ? C.leaf1 : C.leaf2);
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.1;
    blossom(g, m + Math.cos(a) * rr * 0.9, m + Math.sin(a) * rr * 0.9, 10, i % 2 ? '#fff4ea' : C.pink);
  }
  g.fillStyle = 'rgba(255,255,255,.1)';
  g.beginPath();
  g.arc(m, m, rr * 0.7, 0, Math.PI * 2);
  g.fill();
  if (RICH) {
    // the rug: woven brush texture and a warm ink edge
    g.save();
    g.beginPath();
    g.arc(m, m, rr, 0, Math.PI * 2);
    g.clip();
    brushFlow(g, rr * 2, rr * 2, { n: 500, seed: 223, len: [14, 30], wid: [3, 6], angle: (x, y) => Math.atan2(y - m, x - m) + Math.PI / 2, light: 'rgba(255,246,220,1)', dark: 'rgba(170,130,80,1)', a: 0.2, x0: m - rr, y0: m - rr });
    g.restore();
    inkLine(g, Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * Math.PI * 2; return [m + Math.cos(a) * rr, m + Math.sin(a) * rr] as [number, number]; }), 5, 31, undefined, true);
  }
  return tex(c);
}

/** the domed ceiling (tiles round the dome): warm boards with darker rafters running up to the crown */
export function ceilTex() {
  const W = 512, H = 512;
  const [c, g] = canvas(W, H);
  const R = rng(17);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#8a5a32');
  grd.addColorStop(1, '#c98f58');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) stroke(g, R() * W, R() * H, 30 + R() * 60, 3 + R() * 4, Math.PI / 2 + (R() - 0.5) * 0.2, R() > 0.5 ? 'rgba(255,220,160,.12)' : 'rgba(90,50,20,.14)');
  if (RICH) brushFlow(g, W, H, { n: 520, seed: 171, len: [24, 64], wid: [4, 9], angle: (x, y) => Math.PI / 2 + 0.5 * Math.sin(y * 0.02 + x * 0.01), light: 'rgba(255,220,160,1)', dark: 'rgba(84,44,18,1)', a: 0.14 });
  for (const x of [0, W / 2]) {
    g.fillStyle = 'rgba(80,44,18,.45)';
    g.fillRect(x - 14, 0, 28, H);
    g.fillStyle = 'rgba(240,190,130,.22)';
    g.fillRect(x - 14, 0, 5, H);
    if (RICH) for (const e of [-14, 14]) inkLine(g, Array.from({ length: 12 }, (_, i) => [x + e + Math.sin(i) * 1.2, (i / 11) * H] as [number, number]), 3, 5 + x + e);
  }
  if (RICH) (shafts(g, W, H, 179, 1, 'rgba(255,236,196,0.08)'), vignetteY(g, W, H, 0.32, 0));
  return tex(c, { repeat: true });
}

/** the central trunk: vertical grain with a spiral of ivy (tiles vertically) */
export function barkTex() {
  const W = 512, H = 512;
  const [c, g] = canvas(W, H);
  const R = rng(5);
  g.fillStyle = '#b97a44';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) {
    const x = R() * W;
    g.strokeStyle = `rgba(${R() > 0.45 ? '110,60,25' : '240,190,130'},${0.15 + R() * 0.2})`;
    g.lineWidth = 2 + R() * 6;
    g.beginPath();
    for (let y = -10; y <= H + 10; y += 24) g.lineTo(x + Math.sin(y * 0.03 + i) * 8, y);
    g.stroke();
  }
  // a light side (the lantern side)
  const lg = g.createLinearGradient(0, 0, W, 0);
  lg.addColorStop(0, 'rgba(255,220,160,0)');
  lg.addColorStop(0.25, 'rgba(255,220,160,.25)');
  lg.addColorStop(0.5, 'rgba(255,220,160,0)');
  lg.addColorStop(1, 'rgba(60,30,10,.2)');
  g.fillStyle = lg;
  g.fillRect(0, 0, W, H);
  if (RICH) {
    // painted grain strokes along the trunk, knots with ink rings, moss on the lower side
    brushFlow(g, W, H, { n: 700, seed: 51, len: [30, 80], wid: [3, 8], angle: (x, y) => Math.PI / 2 + 0.18 * Math.sin(y * 0.03 + x * 0.05), light: 'rgba(250,206,150,1)', dark: 'rgba(96,52,20,1)', a: 0.2 });
    for (let i = 0; i < 5; i++) knot(g, R() * W, R() * H, 9 + R() * 7, 60 + i);
    for (let i = 0; i < 4; i++) moss(g, R() * W, R() * H, 22, 80 + i);
  }
  const pts: [number, number][] = [];
  for (let k = 0; k <= 12; k++) pts.push([((k / 12) * W * 1.0 + 40) % W, (k / 12) * H]);
  ivy(g, pts.slice(0, 7), R, 20);
  ivy(g, pts.slice(6), R, 20);
  return tex(c, { repeat: true });
}

/** the paper lantern (lathe uv: u around, v bottom->top): cream paper lit from inside, ribs, pink blossoms with leaves */
export function lanternTex() {
  const W = 1024, H = 512;
  const [c, g] = canvas(W, H);
  const R = rng(9);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#f3dcb0');
  grd.addColorStop(0.25, '#fff3d6');
  grd.addColorStop(0.55, '#fff8e6');
  grd.addColorStop(0.85, '#f8e2b8');
  grd.addColorStop(1, '#e8c58e');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  // ribs
  for (let i = 0; i < 16; i++) {
    const x = (i / 16) * W;
    g.strokeStyle = 'rgba(190,140,80,.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  for (let y = 40; y < H; y += 56) {
    g.strokeStyle = 'rgba(200,150,90,.18)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }
  // blossom branches (wrapping), the stems in umber-green
  for (let b = 0; b < 4; b++) {
    const x0 = (b / 4) * W + 40;
    const y0 = H * (0.25 + R() * 0.15);
    g.strokeStyle = '#7a8a4a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x0, y0);
    g.bezierCurveTo(x0 + 60, y0 + 70, x0 + 120, y0 + 30, x0 + 190, y0 + 140);
    g.stroke();
    for (let k = 0; k < 9; k++) leaf(g, x0 + R() * 190, y0 + R() * 140, 22 + R() * 10, R() * 6.28, k % 2 ? C.leaf1 : '#87c060');
    for (let k = 0; k < 4; k++) blossom(g, x0 + 20 + R() * 170, y0 + R() * 130, 26 + R() * 14, k % 2 ? C.pink : '#f7b6c8', '#f2c95a', R() * 6);
  }
  if (RICH) {
    // washi fibres (short pale strokes) and warm ink on the ribs' ends and both rims
    brushFlow(g, W, H, { n: 500, seed: 91, len: [10, 26], wid: [2, 4], angle: (x, y) => Math.sin(x * 0.01 + y * 0.03) * 1.2, light: 'rgba(255,255,245,1)', dark: 'rgba(210,170,110,1)', a: 0.18 });
    inkRow(g, W, 6, 5, 91, 0.6);
    inkRow(g, W, H - 6, 5, 92, 0.6);
  }
  return tex(c, { repeat: true });
}

/** a painted wing: soft white feathers in three scalloped rows, lilac shade, a warm outline; hinge at the left edge (u = 0) */
export function wingTex() {
  const W = 256, H = 256;
  const [c, g] = canvas(W, H);
  const rows = [
    { r: 0.98, n: 5, col: '#ffffff', sh: '#e6defa' },
    { r: 0.72, n: 4, col: '#fffaf2', sh: '#efe6fb' },
    { r: 0.46, n: 3, col: '#fff6ea', sh: '#f6ece0' },
  ];
  const hx = 4, hy = H * 0.42;
  for (const row of rows) {
    g.beginPath();
    g.moveTo(hx, hy - 34);
    // the top edge sweeps up and out
    g.quadraticCurveTo(W * row.r * 0.5, hy - 120 * row.r, W * row.r - 6, hy - 70 * row.r);
    // scalloped trailing edge back to the hinge
    for (let i = 0; i < row.n; i++) {
      const t0 = i / row.n, t1 = (i + 1) / row.n;
      const x0 = W * row.r - 6 - (W * row.r - 6 - hx) * t0, x1 = W * row.r - 6 - (W * row.r - 6 - hx) * t1;
      const y0 = hy - 70 * row.r + (110 * row.r + 30) * t0, y1 = hy - 70 * row.r + (110 * row.r + 30) * t1;
      g.quadraticCurveTo((x0 + x1) / 2 + 10, Math.max(y0, y1) + 26 * row.r, x1, y1);
    }
    g.closePath();
    g.fillStyle = row.col;
    g.fill();
    g.strokeStyle = 'rgba(150,110,80,.75)';
    g.lineWidth = 3;
    g.stroke();
    // feather shade
    g.save();
    g.clip();
    g.fillStyle = row.sh;
    g.beginPath();
    g.ellipse(hx + 30, hy + 30, W * row.r * 0.55, 40, 0.2, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  return tex(c, { mips: true });
}

/** the props atlas (2048 x 1024, 4 x 2 cells of 512): window, door, easel, potted plant, mushroom stool, flower, paint dab, leaf cluster */
export const PROP = { window: 0, door: 1, easel: 2, plant: 3, stool: 4, flower: 5, dab: 6, leaves: 7 } as const;
export function propUv(k: number): [number, number, number, number] {
  const col = k % 4, row = Math.floor(k / 4);
  return [col / 4, 1 - (row + 1) / 2, (col + 1) / 4, 1 - row / 2];
}
export function propsTex() {
  const [c, g] = canvas(2048, 1024);
  const R = rng(31);
  const cell = (k: number, f: () => void) => {
    g.save();
    g.translate((k % 4) * 512, Math.floor(k / 4) * 512);
    g.beginPath();
    g.rect(0, 0, 512, 512);
    g.clip();
    f();
    g.restore();
  };
  // the round window: a meadow view (sky, clouds, hills, a small tree) in a thick wooden ring with ivy
  cell(PROP.window, () => {
    g.save();
    g.beginPath();
    g.arc(256, 256, 200, 0, Math.PI * 2);
    g.clip();
    const sk = g.createLinearGradient(0, 56, 0, 456);
    sk.addColorStop(0, '#8cc0f2');
    sk.addColorStop(0.55, '#c9d8f4');
    sk.addColorStop(1, '#fde0c4');
    g.fillStyle = sk;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = 'rgba(255,255,255,.9)';
      const x = 80 + R() * 360, y = 120 + R() * 110;
      for (let k = 0; k < 4; k++) (g.beginPath(), g.arc(x + k * 22 - 30, y + Math.sin(k) * 8, 22 + R() * 10, 0, Math.PI * 2), g.fill());
    }
    g.fillStyle = '#b6e462';
    g.beginPath();
    g.ellipse(160, 470, 300, 150, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = C.grass;
    g.beginPath();
    g.ellipse(400, 500, 280, 160, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#9a6a40';
    g.fillRect(352, 300, 14, 60);
    g.fillStyle = C.leaf1;
    g.beginPath();
    g.arc(359, 290, 44, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f79fbd';
    for (let i = 0; i < 10; i++) (g.beginPath(), g.arc(80 + R() * 360, 400 + R() * 60, 5, 0, Math.PI * 2), g.fill());
    // the glass: two soft white streaks
    stroke(g, 190, 170, 160, 14, -0.8, 'rgba(255,255,255,.35)');
    stroke(g, 230, 200, 90, 8, -0.8, 'rgba(255,255,255,.3)');
    g.restore();
    g.lineWidth = 46;
    g.strokeStyle = '#a8693a';
    g.beginPath();
    g.arc(256, 256, 222, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 12;
    g.strokeStyle = '#d29a5e';
    g.beginPath();
    g.arc(256, 256, 230, Math.PI * 0.9, Math.PI * 1.7);
    g.stroke();
    g.lineWidth = 10;
    g.strokeStyle = '#a8693a';
    g.beginPath();
    g.moveTo(256, 56);
    g.lineTo(256, 456);
    g.moveTo(56, 256);
    g.lineTo(456, 256);
    g.stroke();
    if (RICH) {
      // the frame: grain strokes round the ring, ink on its outer and inner edges and on the cross bars, four little pegs
      g.save();
      g.beginPath();
      g.arc(256, 256, 246, 0, Math.PI * 2);
      g.arc(256, 256, 198, 0, Math.PI * 2, true);
      g.clip();
      brushFlow(g, 512, 512, { n: 300, seed: 37, len: [16, 40], wid: [3, 6], angle: (x, y) => Math.atan2(y - 256, x - 256) + Math.PI / 2, light: 'rgba(240,196,130,1)', dark: 'rgba(110,60,25,1)', a: 0.3 });
      g.restore();
      const ring = (r: number, w: number, sd: number) => inkLine(g, Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return [256 + Math.cos(a) * r, 256 + Math.sin(a) * r] as [number, number]; }), w, sd, undefined, true);
      ring(245, 6, 41);
      ring(199, 5, 42);
      inkLine(g, [[256, 60], [256, 452]], 3, 43);
      inkLine(g, [[60, 256], [452, 256]], 3, 44);
      for (const a of [0.25, 0.75, 1.25, 1.75]) {
        const x = 256 + Math.cos(a * Math.PI) * 222, y = 256 + Math.sin(a * Math.PI) * 222;
        g.fillStyle = '#7a4a26';
        g.beginPath();
        g.arc(x, y, 7, 0, Math.PI * 2);
        g.fill();
      }
    }
    ivy(g, [[40, 300], [70, 220], [120, 130], [190, 60], [260, 36]], R, 24);
  });
  // the round door: planks, iron bands, a small round window, a ring handle, a leafy arch
  cell(PROP.door, () => {
    g.save();
    g.beginPath();
    g.moveTo(86, 500);
    g.lineTo(86, 220);
    g.arc(256, 220, 170, Math.PI, 0);
    g.lineTo(426, 500);
    g.closePath();
    g.fillStyle = '#9a5f33';
    g.fill();
    g.clip();
    for (let x = 86; x < 430; x += 58) {
      g.fillStyle = `rgba(${x % 116 ? '255,220,160' : '90,50,20'},.12)`;
      g.fillRect(x, 0, 58, 512);
      g.fillStyle = 'rgba(70,36,14,.5)';
      g.fillRect(x + 56, 0, 3, 512);
    }
    g.fillStyle = '#6e5a4a';
    g.fillRect(80, 300, 360, 14);
    g.fillRect(80, 420, 360, 14);
    g.restore();
    g.fillStyle = '#fbe2a8';
    g.beginPath();
    g.arc(256, 190, 46, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#6b4423';
    g.lineWidth = 10;
    g.stroke();
    g.beginPath();
    g.moveTo(210, 190);
    g.lineTo(302, 190);
    g.moveTo(256, 144);
    g.lineTo(256, 236);
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = '#d9a94b';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(370, 360, 16, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 22;
    g.strokeStyle = '#7a4a26';
    g.beginPath();
    g.moveTo(80, 505);
    g.lineTo(80, 220);
    g.arc(256, 220, 176, Math.PI, 0);
    g.lineTo(432, 505);
    g.stroke();
    ivy(g, [[70, 420], [80, 300], [120, 140], [200, 60], [300, 50], [400, 120], [440, 260]], R, 22);
  });
  // the easel with a blank canvas and paint pots
  cell(PROP.easel, () => {
    g.lineCap = 'round';
    g.strokeStyle = '#a8693a';
    g.lineWidth = 16;
    g.beginPath();
    g.moveTo(256, 40);
    g.lineTo(140, 500);
    g.moveTo(256, 40);
    g.lineTo(372, 500);
    g.moveTo(256, 60);
    g.lineTo(256, 470);
    g.stroke();
    g.fillStyle = '#8a5530';
    g.fillRect(130, 350, 252, 18);
    g.fillStyle = '#fff8ea';
    g.strokeStyle = '#d9b98a';
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(150, 90, 212, 252, 14);
    g.fill();
    g.stroke();
    // a faint pencil sketch of a little tree on the canvas
    g.strokeStyle = 'rgba(140,110,80,.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(256, 190, 44, 0, Math.PI * 2);
    g.moveTo(256, 234);
    g.lineTo(256, 290);
    g.moveTo(200, 296);
    g.lineTo(312, 296);
    g.stroke();
    const pots = ['#f59bb4', '#7fb3d9', '#f2d37a'];
    pots.forEach((p, i) => {
      g.fillStyle = '#e9dcc4';
      g.fillRect(150 + i * 80, 318, 50, 32);
      g.fillStyle = p;
      g.beginPath();
      g.ellipse(175 + i * 80, 320, 25, 8, 0, 0, Math.PI * 2);
      g.fill();
    });
  });
  // a potted plant
  cell(PROP.plant, () => {
    for (let k = 0; k < 26; k++) leaf(g, 256 + (R() - 0.5) * 40, 300, 90 + R() * 80, -Math.PI / 2 + (R() - 0.5) * 2.6, [C.leaf1, C.leaf2, C.leaf3][k % 3]);
    g.fillStyle = '#d9785a';
    g.beginPath();
    g.moveTo(170, 300);
    g.lineTo(196, 500);
    g.lineTo(316, 500);
    g.lineTo(342, 300);
    g.fill();
    g.fillStyle = '#e99a7a';
    g.fillRect(160, 290, 192, 34);
  });
  // a red-capped mushroom stool
  cell(PROP.stool, () => {
    g.fillStyle = '#fff1dc';
    g.beginPath();
    g.moveTo(200, 500);
    g.quadraticCurveTo(210, 330, 230, 300);
    g.lineTo(282, 300);
    g.quadraticCurveTo(302, 330, 312, 500);
    g.fill();
    g.fillStyle = '#e8684e';
    g.beginPath();
    g.ellipse(256, 300, 200, 120, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#f6d9c0';
    g.beginPath();
    g.ellipse(256, 300, 196, 26, 0, 0, Math.PI);
    g.fill();
    g.fillStyle = '#fff6ea';
    for (const [x, y, r] of [[180, 240, 26], [270, 210, 20], [340, 260, 22], [220, 280, 12], [300, 270, 14]]) (g.beginPath(), g.arc(x, y, r, 0, Math.PI * 2), g.fill());
  });
  // a small blossom sprite (for the plates' rims)
  cell(PROP.flower, () => {
    for (let k = 0; k < 8; k++) leaf(g, 256, 300, 90, (k / 8) * Math.PI * 2, k % 2 ? C.leaf1 : C.leaf2);
    blossom(g, 220, 250, 80, C.pink, '#f2c95a', 0.3);
    blossom(g, 320, 300, 60, '#fff4ea', '#f2c95a', 0.9);
    blossom(g, 240, 340, 46, '#f7b6c8', '#f2c95a', 0.1);
  });
  // a silver paint dab (sparkles / petals)
  cell(PROP.dab, () => {
    stroke(g, 256, 256, 420, 200, -0.4, '#ffffff', 1);
    stroke(g, 230, 240, 260, 90, -0.4, '#eef2fa', 1);
  });
  // a leaf cluster (vines on the plates)
  cell(PROP.leaves, () => {
    for (let k = 0; k < 30; k++) leaf(g, 256 + (R() - 0.5) * 200, 256 + (R() - 0.5) * 120, 70 + R() * 60, R() * 6.28, [C.leaf1, C.leaf2, C.leaf3][k % 3]);
  });
  return tex(c);
}
