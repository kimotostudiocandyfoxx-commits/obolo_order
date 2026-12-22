import { PLANETS, isPlanetId } from '@/lib/planet/planets';
import type { WarpDest } from '@/lib/planet/warp';

import { MEMBER_COLORS } from '@/lib/planet/memberColor';

/**
 * The planet icons (owner 2026-12-19: each planet in its member colour, 8 colours = 8 planets): the warp carousel, the HUD planet token
 * and the planet painted in the sky all use this one painter. Stylised, soft, painterly, a little deformed and cute; the recognisable
 * feature of each planet; a soft brown ink outline like the UI; no glow, no text (R-LOOK-01/02/03).
 *   Jupiter わかば: sage + cocoa stripes + a cream band (G-J2) · Saturn たまご: ring · Mercury ミント: sea teal with a sand swirl · Venus コーラル: apricot cloudy swirls
 *   Mars さくら: pink · Uranus そら: ice-blue pastel bands, heart icon, cream ring · Neptune るり: azure-indigo swirls · Pluto ふじ: lilac, open-book icon
 *   the Moon: pale blue-grey with a few cream patches and tiny stitch crosses (M-F, owner pick 2026-12-22).
 * The painted sprites (public/ui/planets/wc) are the clean redraws of 2026-12-22 (design/spec/planet-discs.md): no orbit line, no tiny moon; the procedural painter below is only the ?planeticon=proc fallback.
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
/**
 * 'water' (default, owner 2026-12-19: style B of design/style-ac/planetmini/picons1): the painted watercolour sprites in
 * public/ui/planets/wc (<id>-{64,128,256}.webp, dimmed <id>-dim-*.webp, each planet in its member colour with its content emblem);
 * 'clean' (?planeticon=proc) = the procedural painter below; 'old' (?planeticon=old) = the first painterly version.
 */
export type IconStyle = 'water' | 'clean' | 'old';
export const iconStyle = (): IconStyle => {
  const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('planeticon') : null;
  return q === 'old' ? 'old' : q === 'proc' ? 'clean' : 'water';
};
/** the watercolour sprite of a destination at the smallest painted size >= px (64 / 128 / 256), dimmed = washed toward the paper */
export const waterIconUrl = (id: WarpDest, px: number, dim = false): string => `/ui/planets/wc/${id}${dim ? '-dim' : ''}-${px <= 64 ? 64 : px <= 128 ? 128 : 256}.webp`;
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

export function paintDisc(g: CanvasRenderingContext2D, id: WarpDest, style: IconStyle = iconStyle(), mv: MercuryVariant = mercuryVariant(), motif: boolean = motifOn()) {
  // the canvas painters: 'water' falls back to the procedural clean disc where a synchronous paint is needed (discCanvas)
  if (style !== 'old') return paintClean(g, id, mv, motif);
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
      band(g, cy + 46, 58, tone(MEMBER_COLORS.sky.hex, 0.4), 0.5, 7);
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
export function discIcon(id: WarpDest, px: number, dim = false, style: IconStyle = iconStyle(), mv: MercuryVariant = mercuryVariant(), motif: boolean = motifOn()): string {
  if (style === 'water') return waterIconUrl(id, px, dim);
  const key = `${id}:${px}:${dim ? 1 : 0}:${style}:${id === 'mercury' ? mv : ''}:${motif ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  g.scale(px / 256, px / 256);
  paintDisc(g, id, style, mv, motif);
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
function paintClean(g: CanvasRenderingContext2D, id: WarpDest, mv: MercuryVariant = mercuryVariant(), motif = motifOn()) {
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
      paintMercury(g, cx, cy, R, mv);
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
      if (motif) break; // the content motif (a book) takes the heart's place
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
  if (motif) paintMotif(g, id, c, cx, cy, R);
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

/**
 * Mercury from its own floor (owner 12/19): the plaza's shallow aqua sea (components/planet/reef/reefWorld.ts SEA light / mid / deep, the
 * sea tile's ripples) with pale sand (the reef's sand lip) and a thin foam edge. ミント stays the hue family: the sea colours are mint-aqua.
 *   a = aqua sphere with beige islet patches (default)   b = aqua-to-sand bands like a shoreline   c = aqua with a sandy spiral wave
 * `?mercuryicon=a|b|c`
 */
export type MercuryVariant = 'a' | 'b' | 'c';
export const mercuryVariant = (): MercuryVariant => {
  const v = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('mercuryicon') : null;
  return v === 'b' || v === 'c' ? v : 'a';
};
const SEA = { light: '#b9ecd9', mid: '#8fdcc8', deep: '#5fc6c3' };
const SAND = { pale: '#f5e6c4', warm: '#ecd3a0' };
const FOAM = '#fffaf0';
/** a soft island blob (a few overlapping ellipses), with a thin foam rim under it */
function islet(g: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) {
  const blobs: [number, number, number, number][] = [[0, 0, 1, 0.62], [0.55, 0.12, 0.55, 0.4], [-0.5, 0.1, 0.5, 0.38]];
  const draw = (grow: number) => {
    g.beginPath();
    for (const [dx, dy, rx, ry] of blobs) {
      const px = x + (dx * Math.cos(rot) - dy * Math.sin(rot)) * s, py = y + (dx * Math.sin(rot) + dy * Math.cos(rot)) * s;
      g.moveTo(px + rx * s + grow, py);
      g.ellipse(px, py, rx * s + grow, ry * s + grow, rot, 0, Math.PI * 2);
    }
  };
  g.fillStyle = FOAM;
  g.globalAlpha = 0.9;
  draw(4);
  g.fill();
  g.globalAlpha = 1;
  const gr = g.createLinearGradient(x - s, y - s, x + s, y + s);
  gr.addColorStop(0, SAND.pale);
  gr.addColorStop(1, SAND.warm);
  g.fillStyle = gr;
  draw(0);
  g.fill();
}
function paintMercury(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, v: MercuryVariant) {
  // the shallow sea: light in the middle-top, deeper toward the rim (like the plaza)
  const gr = g.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 1.05);
  gr.addColorStop(0, '#d6f6ea');
  gr.addColorStop(0.35, SEA.light);
  gr.addColorStop(0.75, SEA.mid);
  gr.addColorStop(1, SEA.deep);
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  // the sea tile's ripples: a few thin light wavy lines (flat, soft)
  g.save();
  g.strokeStyle = '#e8fbf3';
  g.globalAlpha = 0.55;
  g.lineCap = 'round';
  for (const [y, w] of [[70, 3], [96, 2.5], [150, 3], [176, 2.5], [200, 2]]) {
    g.lineWidth = w;
    g.beginPath();
    for (let x = 30; x <= 226; x += 12) g.lineTo(x, y + Math.sin(x * 0.09 + y) * 3);
    g.stroke();
  }
  g.restore();
  if (v === 'a') {
    islet(g, cx + 26, cy + 30, 38, -0.2);
    islet(g, cx - 42, cy - 22, 24, 0.4);
    islet(g, cx + 44, cy - 46, 13, 0.1);
  } else if (v === 'b') {
    // a shoreline: sand across the lower third, a foam line on its wavy edge, a pale sandbar above
    const shore = (y: number, amp: number) => { g.beginPath(); g.moveTo(0, 256); g.lineTo(0, y); for (let x = 0; x <= 256; x += 8) g.lineTo(x, y + Math.sin(x * 0.05 + 1.2) * amp); g.lineTo(256, 256); g.closePath(); };
    g.fillStyle = FOAM; shore(cy + 26, 7); g.fill();
    const sg = g.createLinearGradient(0, cy + 30, 0, 256);
    sg.addColorStop(0, SAND.pale); sg.addColorStop(1, SAND.warm);
    g.fillStyle = sg; shore(cy + 32, 7); g.fill();
    g.save(); g.globalAlpha = 0.7; g.fillStyle = SAND.pale;
    g.beginPath(); g.ellipse(cx - 10, cy - 30, 70, 9, -0.05, 0, Math.PI * 2); g.fill(); g.restore();
  } else {
    // a sandy spiral wave
    g.save();
    g.lineCap = 'round';
    const spiral = () => { g.beginPath(); for (let t = 0; t <= 1; t += 0.02) { const a = 0.4 + t * Math.PI * 3.1, rr = 12 + t * R * 0.78; t ? g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.9) : g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.9); } };
    g.strokeStyle = FOAM; g.lineWidth = 24; spiral(); g.stroke();
    g.strokeStyle = SAND.pale; g.lineWidth = 17; spiral(); g.stroke();
    g.restore();
  }
}

/**
 * The content motif (owner 12/19): each icon carries a soft tone-on-tone imprint of what lives on the planet, so colour + motif tell the
 * planet at a glance. Simple silhouettes readable at 56-64 px, painted flat in a lighter / darker tone of the planet's own colour, slightly
 * foreshortened on the sphere (an imprint, not a sticker); no outline, no glow, no text, no emoji glyphs. `?planetmotif=on|off` (default on).
 *   Jupiter 絵 = a painter's palette · Saturn 声 = a small microphone · Mercury 曲 = a music note · Venus ラジオ = an antenna with waves
 *   Pluto 本 = an open book · Mars 映像 = a play triangle · Uranus = a heart (owner 2026-12-22: decoration for now; the 3D data meaning stays in planets.ts) · Neptune ゲーム = a game controller · the Moon = a crescent
 */
export const motifOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('planetmotif') !== 'off';
function paintMotif(g: CanvasRenderingContext2D, id: WarpDest, c: string, cx: number, cy: number, R: number) {
  // tone-on-tone: a lighter tone on the deeper colours, a deeper tone on the pale ones (たまご, そら) so it always reads at 56-64 px
  const pale = id === 'saturn' || id === 'uranus';
  const hi = pale ? tone(c, -0.3) : tone(c, 0.62), lo = pale ? tone(c, 0.5) : tone(c, -0.22);
  g.save();
  // on the front of the sphere, a little below the light, gently foreshortened (it follows the curve)
  g.translate(cx + R * 0.04, cy + R * 0.1);
  g.rotate(-0.12);
  g.scale((R / 108) * 1.22, (R / 108) * 1.22 * 0.9);
  g.globalAlpha = 0.9;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const fill = (col: string, f: () => void) => { g.fillStyle = col; g.beginPath(); f(); g.fill(); };
  switch (id) {
    case 'jupiter': // a painter's palette: a soft kidney shape with a thumb hole and three paint dots
      fill(hi, () => { g.ellipse(0, 0, 44, 32, 0, 0, Math.PI * 2); });
      fill(c, () => { g.ellipse(22, 12, 8, 7, 0, 0, Math.PI * 2); });
      for (const [x, y, k] of [[-22, -8, -0.25], [-4, -18, -0.1], [14, -14, -0.32]] as const) fill(tone(c, k), () => g.arc(x, y, 7, 0, Math.PI * 2));
      break;
    case 'saturn': // a small microphone
      fill(hi, () => { g.roundRect(-14, -44, 28, 46, 14); });
      g.strokeStyle = hi; g.lineWidth = 7;
      g.beginPath(); g.arc(0, -12, 24, 0.15, Math.PI - 0.15); g.stroke();
      g.beginPath(); g.moveTo(0, 12); g.lineTo(0, 30); g.moveTo(-14, 32); g.lineTo(14, 32); g.stroke();
      break;
    case 'mercury': // a music note, a deeper aqua on the water and sand
      fill('#3fa9a6', () => { g.ellipse(-12, 22, 15, 11, -0.4, 0, Math.PI * 2); });
      g.strokeStyle = '#3fa9a6'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(1, 20); g.lineTo(1, -38); g.stroke();
      g.lineWidth = 8; g.beginPath(); g.moveTo(1, -38); g.quadraticCurveTo(22, -30, 24, -10); g.stroke();
      break;
    case 'venus': // a little radio antenna with waves
      g.strokeStyle = hi; g.lineWidth = 7;
      g.beginPath(); g.moveTo(0, 34); g.lineTo(0, -6); g.stroke();
      fill(hi, () => g.arc(0, -12, 9, 0, Math.PI * 2));
      g.lineWidth = 6;
      for (const r of [22, 36]) { g.beginPath(); g.arc(0, -12, r, -0.75, 0.75); g.stroke(); g.beginPath(); g.arc(0, -12, r, Math.PI - 0.75, Math.PI + 0.75); g.stroke(); }
      fill(hi, () => { g.roundRect(-16, 30, 32, 10, 5); });
      break;
    case 'pluto': // an open book
      fill(hi, () => { g.moveTo(0, -18); g.quadraticCurveTo(-22, -30, -46, -22); g.lineTo(-46, 22); g.quadraticCurveTo(-22, 14, 0, 26); g.quadraticCurveTo(22, 14, 46, 22); g.lineTo(46, -22); g.quadraticCurveTo(22, -30, 0, -18); g.closePath(); });
      g.strokeStyle = lo; g.lineWidth = 3; g.globalAlpha = 0.5;
      g.beginPath(); g.moveTo(0, -16); g.lineTo(0, 24); g.stroke();
      for (const y of [-8, 2, 12]) { g.beginPath(); g.moveTo(-36, y - 4); g.quadraticCurveTo(-20, y - 9, -8, y - 2); g.moveTo(8, y - 2); g.quadraticCurveTo(20, y - 9, 36, y - 4); g.stroke(); }
      break;
    case 'mars': // a soft play triangle
      fill(hi, () => { g.moveTo(-20, -30); g.quadraticCurveTo(-26, -36, -20, -36); g.lineTo(30, -4); g.quadraticCurveTo(36, 0, 30, 4); g.lineTo(-20, 36); g.quadraticCurveTo(-26, 36, -26, 30); g.lineTo(-26, -30); g.closePath(); });
      break;
    case 'uranus': { // a small heart (owner 2026-12-22, was a cube): two round lobes and a point
      const h0 = 26;
      fill(tone(c, 0.55), () => { g.moveTo(0, h0 * 0.95); g.bezierCurveTo(-h0 * 1.55, -h0 * 0.1, -h0 * 0.75, -h0 * 1.25, 0, -h0 * 0.45); g.bezierCurveTo(h0 * 0.75, -h0 * 1.25, h0 * 1.55, -h0 * 0.1, 0, h0 * 0.95); g.closePath(); });
      break;
    }
    case 'neptune': // a game controller: rounded body with grips, a cross pad and two buttons
      fill(hi, () => { g.roundRect(-42, -18, 84, 36, 18); g.ellipse(-30, 16, 14, 16, 0.3, 0, Math.PI * 2); g.ellipse(30, 16, 14, 16, -0.3, 0, Math.PI * 2); });
      fill(lo, () => { g.rect(-31, -3, 18, 6); g.rect(-25, -9, 6, 18); });
      fill(lo, () => { g.arc(20, -4, 4.5, 0, Math.PI * 2); g.arc(30, 4, 4.5, 0, Math.PI * 2); });
      break;
    case 'moon': // a tiny crescent
      g.fillStyle = tone(c, 0.5);
      g.beginPath(); g.arc(0, 0, 28, 0, Math.PI * 2); g.arc(12, -8, 24, 0, Math.PI * 2, true); g.fill('evenodd');
      break;
  }
  g.restore();
}
