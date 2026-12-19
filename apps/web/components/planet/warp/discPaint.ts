import { PLANETS, isPlanetId } from '@/lib/planet/planets';
import type { WarpDest } from '@/lib/planet/warp';

import { MEMBER_COLORS } from '@/lib/planet/memberColor';

/**
 * The planet icons (owner 2026-12-19: each planet in its member colour, 8 colours = 8 planets): the warp carousel, the HUD planet token
 * and the planet painted in the sky all use this one painter. Stylised, soft, painterly, a little deformed and cute; the recognisable
 * feature of each planet; a soft brown ink outline like the UI; no glow, no text (R-LOOK-01/02/03).
 *   Jupiter わかば: bands + spot · Saturn たまご: ring · Mercury ミント: small cratered ball, sea tint · Venus コーラル: cloudy swirls
 *   Mars さくら: rose with a polar cap · Uranus そら: pale, tilted ring · Neptune るり: swirls + storm spot · Pluto ふじ: heart patch
 *   the Moon: silver with craters.
 * The colour is the planet's `planetColor` (lib/planet/planets.ts, a member colour id; るり = the soft indigo that replaced すな). Drawn once per (planet, size, dim) into a small canvas / data URL (a few KB each, nine of them).
 * Dimmed (not open yet): the same disc washed into the paper colour, a quiet silhouette.
 */
const cache = new Map<string, string>();
const INK = '#6b4a2e';
/** the Moon's silver (it has no member colour) */
const MOON_SILVER = '#DADFE8';
/** the main hue of a destination's icon: the planet's member colour (lib/planet/planets.ts planetColor -> memberColor.ts MEMBER_COLORS) */
export function iconColor(id: WarpDest): string {
  return isPlanetId(id) ? MEMBER_COLORS[PLANETS[id].planetColor].hex : MOON_SILVER;
}
const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** mix toward white (k > 0) or toward a warm dark (k < 0) */
const tone = (h: string, k: number) => {
  const [r, g, b] = rgb(h), t = k > 0 ? [255, 252, 244] : [86, 60, 74], a = Math.abs(k);
  return `rgb(${Math.round(r + (t[0] - r) * a)},${Math.round(g + (t[1] - g) * a)},${Math.round(b + (t[2] - b) * a)})`;
};
const seeded = (seed: number) => { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
/** a slightly hand-drawn circle path (the ink wobbles a little) */
function wobblyCircle(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, r: () => number) {
  g.beginPath();
  const n = 28, ph = r() * 6;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, rr = R * (1 + Math.sin(a * 3 + ph) * 0.012 + Math.sin(a * 5 - ph) * 0.008);
    i ? g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
}
/** short soft brush dabs of a colour inside the current clip (painterly texture, no outline) */
function dabs(g: CanvasRenderingContext2D, r: () => number, col: string, n: number, cx: number, cy: number, R: number, w = 10, alpha = 0.35, dir = 0) {
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = col;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, L = 10 + r() * 16, t = dir + (r() - 0.5) * 0.6;
    g.lineWidth = w * (0.6 + r() * 0.6);
    g.beginPath();
    g.moveTo(x - Math.cos(t) * L / 2, y - Math.sin(t) * L / 2);
    g.quadraticCurveTo(x, y + (r() - 0.5) * 6, x + Math.cos(t) * L / 2, y + Math.sin(t) * L / 2);
    g.stroke();
  }
  g.restore();
}
/** a soft wavy band across the ball (y = centre line, h = thickness) */
function band(g: CanvasRenderingContext2D, y: number, h: number, col: string, ph: number, amp = 4) {
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(0, y - h / 2);
  for (let x = 0; x <= 256; x += 16) g.lineTo(x, y - h / 2 + Math.sin(x * 0.04 + ph) * amp);
  for (let x = 256; x >= 0; x -= 16) g.lineTo(x, y + h / 2 + Math.sin(x * 0.04 + ph + 1) * amp);
  g.closePath();
  g.fill();
}
function ring(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, rot: number, col: string, front: boolean, w: number) {
  g.save();
  g.translate(cx, cy);
  g.rotate(rot);
  const [a0, a1] = front ? [0, Math.PI] : [Math.PI, Math.PI * 2];
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.globalAlpha = 0.8;
  g.lineWidth = w + 6;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, a0, a1);
  g.stroke();
  g.globalAlpha = 1;
  g.strokeStyle = col;
  g.lineWidth = w;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, a0, a1);
  g.stroke();
  g.restore();
}

/** draw the icon of `id` on a 256 x 256 canvas space */
/**
 * the icon style (owner 12/19): 'clean' (default) = smooth spheres with soft shading, no rock-like lumps or crater bumps, no polar cap, no
 * dark spot; 'old' = the first painterly version (brush dabs, craters, Mars's cap, Jupiter's spot). `?planeticon=old|clean`
 */
export type IconStyle = 'clean' | 'old';
export const iconStyle = (): IconStyle => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('planeticon') === 'old' ? 'old' : 'clean');
/** a soft flat patch (no outline, no highlight: it reads as surface tone, never as a lump) */
const patch = (g: CanvasRenderingContext2D, col: string, a: number, x: number, y: number, rx: number, ry: number, rot = 0) => {
  g.save();
  g.globalAlpha = a;
  g.fillStyle = col;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  g.fill();
  g.restore();
};

export function paintDisc(g: CanvasRenderingContext2D, id: WarpDest, style: IconStyle = iconStyle()) {
  if (style === 'clean') return paintClean(g, id);
  const c = iconColor(id), r = seeded([...id].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7));
  const small = id === 'mercury' || id === 'moon' || id === 'pluto';
  const ringed = id === 'saturn' || id === 'uranus';
  const cx = 128, cy = 128, R = small ? 98 : ringed ? 84 : 108;
  if (id === 'saturn') ring(g, cx, cy, 122, 34, -0.32, tone(c, -0.12), false, 12);
  if (id === 'uranus') ring(g, cx, cy, 104, 26, -1.0, tone(c, 0.4), false, 8);
  // the ball: the member colour, lit softly from the upper left (flat paint, no glow)
  g.save();
  wobblyCircle(g, cx, cy, R, r);
  g.clip();
  const gr = g.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.15, cx, cy, R * 1.05);
  gr.addColorStop(0, tone(c, 0.38));
  gr.addColorStop(0.55, c);
  gr.addColorStop(1, tone(c, -0.18));
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  dabs(g, r, tone(c, 0.3), 18, cx, cy, R, 12, 0.3, -0.2);
  dabs(g, r, tone(c, -0.15), 12, cx, cy, R, 10, 0.25, 0.3);
  switch (id) {
    case 'jupiter':
      [-62, -30, 4, 36, 66].forEach((dy, i) => band(g, cy + dy, i % 2 ? 14 : 20, i % 2 ? tone(c, 0.35) : tone(c, -0.14), i * 1.3, 4));
      g.fillStyle = tone(MEMBER_COLORS.coral.hex, -0.05);
      g.strokeStyle = INK;
      g.globalAlpha = 0.9;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(cx + 34, cy + 40, 22, 13, -0.1, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 0.5;
      g.stroke();
      g.globalAlpha = 1;
      break;
    case 'saturn':
      [-34, 0, 30].forEach((dy, i) => band(g, cy + dy, 14, i === 1 ? tone(c, 0.3) : tone(c, -0.1), i, 3));
      break;
    case 'mercury':
      // the sea tint across the lower half, then a few soft craters
      band(g, cy + 46, 58, tone(MEMBER_COLORS.sora.hex, 0.4), 0.5, 7);
      g.globalAlpha = 0.7;
      for (const [x, y, rr] of [[96, 98, 16], [160, 84, 10], [148, 150, 18], [86, 160, 9], [182, 124, 7]]) {
        g.fillStyle = tone(c, -0.22);
        g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
        g.fillStyle = tone(c, 0.4);
        g.beginPath(); g.arc(x - rr * 0.25, y - rr * 0.25, rr * 0.55, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      break;
    case 'venus':
      // cloudy swirls of cream
      g.strokeStyle = tone(c, 0.55);
      g.lineCap = 'round';
      for (const [y, w, k] of [[80, 14, 1], [118, 18, -1], [156, 14, 1], [190, 10, -1]]) {
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(40, y);
        g.bezierCurveTo(90, y - 26 * k, 150, y + 26 * k, 216, y - 6 * k);
        g.stroke();
      }
      g.beginPath(); g.lineWidth = 12; g.arc(150, 118, 20, 0.3, Math.PI * 1.7); g.stroke();
      break;
    case 'mars':
      // darker rose patches and a small white polar cap
      g.fillStyle = tone(c, -0.2);
      g.globalAlpha = 0.6;
      for (const [x, y, rx, ry] of [[100, 140, 30, 16], [160, 112, 22, 12], [140, 176, 26, 10]]) { g.beginPath(); g.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
      g.fillStyle = '#fffaf2';
      g.beginPath(); g.ellipse(cx - 6, cy - R + 14, 40, 20, -0.08, 0, Math.PI * 2); g.fill();
      break;
    case 'uranus':
      band(g, cy - 10, 40, tone(c, 0.4), 0.4, 3);
      break;
    case 'neptune':
      g.strokeStyle = tone(c, 0.4);
      g.lineCap = 'round';
      for (const [y, w] of [[84, 10], [126, 14], [168, 10]]) { g.lineWidth = w; g.beginPath(); g.moveTo(36, y); g.bezierCurveTo(100, y - 18, 160, y + 18, 222, y - 4); g.stroke(); }
      g.fillStyle = tone(c, -0.3);
      g.beginPath(); g.ellipse(cx - 30, cy + 26, 22, 12, -0.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = tone(c, 0.5); g.lineWidth = 3; g.globalAlpha = 0.8; g.stroke(); g.globalAlpha = 1;
      break;
    case 'pluto': {
      // the heart (Tombaugh Regio), cream on lilac
      g.fillStyle = tone(c, 0.6);
      const hx = cx + 18, hy = cy + 16, k = 1.5;
      g.beginPath();
      g.moveTo(hx, hy + 26 * k);
      g.bezierCurveTo(hx - 36 * k, hy + 4 * k, hx - 30 * k, hy - 24 * k, hx - 12 * k, hy - 22 * k);
      g.bezierCurveTo(hx - 4 * k, hy - 22 * k, hx, hy - 14 * k, hx, hy - 10 * k);
      g.bezierCurveTo(hx, hy - 14 * k, hx + 4 * k, hy - 22 * k, hx + 12 * k, hy - 22 * k);
      g.bezierCurveTo(hx + 30 * k, hy - 24 * k, hx + 36 * k, hy + 4 * k, hx, hy + 26 * k);
      g.fill();
      break;
    }
    case 'moon':
      for (const [x, y, rr] of [[92, 96, 18], [158, 84, 11], [146, 160, 22], [84, 160, 10], [186, 130, 8]]) {
        g.fillStyle = tone(c, -0.16); g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
        g.fillStyle = tone(c, 0.45); g.beginPath(); g.arc(x - rr * 0.25, y - rr * 0.25, rr * 0.5, 0, Math.PI * 2); g.fill();
      }
      break;
  }
  // the soft shade on the lower right (the ball's roundness) and a small flat white paint dab of light (R-LOOK-02: tiny, flat, white)
  const sh = g.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.5, cx, cy, R * 1.05);
  sh.addColorStop(0, 'rgba(255,255,255,0)');
  sh.addColorStop(1, 'rgba(90,70,110,0.22)');
  g.fillStyle = sh;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(255,253,246,0.85)';
  g.beginPath(); g.ellipse(cx - R * 0.45, cy - R * 0.5, R * 0.14, R * 0.08, -0.6, 0, Math.PI * 2); g.fill();
  g.restore();
  // the soft brown ink outline (like the UI's)
  g.save();
  wobblyCircle(g, cx, cy, R, seeded(3));
  g.strokeStyle = INK;
  g.globalAlpha = 0.78;
  g.lineWidth = 6;
  g.stroke();
  g.restore();
  if (id === 'saturn') ring(g, cx, cy, 122, 34, -0.32, tone(c, -0.12), true, 12);
  if (id === 'uranus') ring(g, cx, cy, 104, 26, -1.0, tone(c, 0.4), true, 8);
}

/** a data URL of the disc (px = canvas size), dim = washed into the paper colour */
export function discIcon(id: WarpDest, px: number, dim = false, style: IconStyle = iconStyle()): string {
  const key = `${id}:${px}:${dim ? 1 : 0}:${style}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  g.scale(px / 256, px / 256);
  paintDisc(g, id, style);
  if (dim) {
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(240,232,214,0.5)';
    g.fillRect(0, 0, 256, 256);
  }
  const url = c.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

/** the disc as a canvas (the sky's texture when a planet other than Jupiter hangs in a sky) */
export function discCanvas(id: WarpDest, px = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  g.scale(px / 256, px / 256);
  paintDisc(g, id);
  return c;
}

/** the clean icon: a smooth sphere in the member colour, soft shading, the planet's feature flat-painted, soft brown outline, tiny white dab */
function paintClean(g: CanvasRenderingContext2D, id: WarpDest) {
  const c = iconColor(id);
  const small = id === 'mercury' || id === 'moon' || id === 'pluto';
  const ringed = id === 'saturn' || id === 'uranus';
  const cx = 128, cy = 128, R = small ? 98 : ringed ? 84 : 108;
  if (id === 'saturn') ring(g, cx, cy, 122, 34, -0.32, tone(c, -0.12), false, 12);
  if (id === 'uranus') ring(g, cx, cy, 104, 26, -1.0, tone(c, 0.4), false, 8);
  g.save();
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.clip();
  const gr = g.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.1, cx, cy, R * 1.05);
  gr.addColorStop(0, tone(c, 0.42));
  gr.addColorStop(0.5, c);
  gr.addColorStop(1, tone(c, -0.16));
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  switch (id) {
    case 'jupiter':
      // soft bands only; the storm is a gentle oval in a nearby tone (no dark hole)
      [-62, -30, 4, 36, 66].forEach((dy, i) => band(g, cy + dy, i % 2 ? 12 : 18, i % 2 ? tone(c, 0.3) : tone(c, -0.1), i * 1.3, 2));
      patch(g, tone(c, 0.38), 0.75, cx + 32, cy + 22, 20, 10, -0.05);
      break;
    case 'saturn':
      [-34, 0, 30].forEach((dy, i) => band(g, cy + dy, 14, i === 1 ? tone(c, 0.3) : tone(c, -0.08), i, 2));
      break;
    case 'mercury':
      // a faint sea tint and a few very subtle flat tone patches (no craters)
      band(g, cy + 50, 56, tone(MEMBER_COLORS.sora.hex, 0.45), 0.5, 4);
      patch(g, tone(c, -0.12), 0.35, 100, 96, 18, 12, 0.3);
      patch(g, tone(c, 0.35), 0.45, 158, 120, 16, 10, -0.2);
      break;
    case 'venus':
      g.save();
      g.globalAlpha = 0.8;
      g.strokeStyle = tone(c, 0.5);
      g.lineCap = 'round';
      for (const [y, w, k] of [[88, 12, 1], [128, 16, -1], [168, 12, 1]]) {
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(36, y);
        g.bezierCurveTo(90, y - 22 * k, 150, y + 22 * k, 220, y - 6 * k);
        g.stroke();
      }
      g.restore();
      break;
    case 'mars':
      // soft darker / lighter rose patches, no cap
      patch(g, tone(c, -0.14), 0.45, 98, 132, 32, 15, 0.2);
      patch(g, tone(c, -0.1), 0.4, 164, 104, 22, 11, 0.1);
      patch(g, tone(c, 0.3), 0.5, 146, 168, 26, 10, -0.1);
      break;
    case 'uranus':
      band(g, cy - 10, 40, tone(c, 0.35), 0.4, 2);
      break;
    case 'neptune':
      g.save();
      g.globalAlpha = 0.7;
      g.strokeStyle = tone(c, 0.38);
      g.lineCap = 'round';
      for (const [y, w] of [[90, 10], [130, 13], [170, 9]]) { g.lineWidth = w; g.beginPath(); g.moveTo(36, y); g.bezierCurveTo(100, y - 16, 160, y + 16, 222, y - 4); g.stroke(); }
      g.restore();
      patch(g, tone(c, -0.12), 0.55, cx - 30, cy + 30, 18, 10, -0.2);
      break;
    case 'pluto': {
      g.fillStyle = tone(c, 0.55);
      const hx = cx + 18, hy = cy + 16, k = 1.5;
      g.beginPath();
      g.moveTo(hx, hy + 26 * k);
      g.bezierCurveTo(hx - 36 * k, hy + 4 * k, hx - 30 * k, hy - 24 * k, hx - 12 * k, hy - 22 * k);
      g.bezierCurveTo(hx - 4 * k, hy - 22 * k, hx, hy - 14 * k, hx, hy - 10 * k);
      g.bezierCurveTo(hx, hy - 14 * k, hx + 4 * k, hy - 22 * k, hx + 12 * k, hy - 22 * k);
      g.bezierCurveTo(hx + 30 * k, hy - 24 * k, hx + 36 * k, hy + 4 * k, hx, hy + 26 * k);
      g.fill();
      break;
    }
    case 'moon':
      patch(g, tone(c, -0.1), 0.4, 96, 100, 20, 14, 0.3);
      patch(g, tone(c, -0.08), 0.35, 150, 156, 24, 14, -0.2);
      break;
  }
  const sh = g.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.5, cx, cy, R * 1.05);
  sh.addColorStop(0, 'rgba(255,255,255,0)');
  sh.addColorStop(1, 'rgba(90,70,110,0.2)');
  g.fillStyle = sh;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(255,253,246,0.85)';
  g.beginPath(); g.ellipse(cx - R * 0.45, cy - R * 0.5, R * 0.13, R * 0.075, -0.6, 0, Math.PI * 2); g.fill();
  g.restore();
  g.save();
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.strokeStyle = INK;
  g.globalAlpha = 0.72;
  g.lineWidth = 6;
  g.stroke();
  g.restore();
  if (id === 'saturn') ring(g, cx, cy, 122, 34, -0.32, tone(c, -0.12), true, 12);
  if (id === 'uranus') ring(g, cx, cy, 104, 26, -1.0, tone(c, 0.4), true, 8);
}
