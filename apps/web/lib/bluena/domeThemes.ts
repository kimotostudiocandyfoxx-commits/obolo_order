import { rng } from './shelfStyle';

/**
 * The five THEMES of the seated dome space (owner 2026-12-21: "a premium, immersive private world, unlike the rest of the Moon"), `?domestyle=1..5` (the old `?domebg=` variants stay for comparison).
 * Everything is flat hand-painted / brush / paper: no glow, no haze, no confetti dots, no four-point sparkles. One module holds the tokens (colours, frame, label plaque, base ring, vignette)
 * and the PROCEDURAL background painter (a seeded 2D canvas painting, <= 2048 x 1024, painted once; free: no generated image). Used by components/moon3d/domeTheme.ts (the background sphere),
 * DomeBrowser.ts (thumbnail frame + label plaques) and the lab compare sheet (/lab/dome-themes).
 */
export type DomeStyleId = 1 | 2 | 3 | 4 | 5;
export const DOME_STYLES: readonly DomeStyleId[] = [1, 2, 3, 4, 5];
export const domeStyleFrom = (q: string | null | undefined): DomeStyleId | null => { const n = Number(q); return (DOME_STYLES as readonly number[]).includes(n) ? (n as DomeStyleId) : null; };

export type LabelShape = 'paper' | 'plaque' | 'scallop' | 'deckle';
export type DomeTheme = {
  id: DomeStyleId; name: string; nameJa: string;
  /** the thumbnail frame: an extra matte hairline ring outside the cream brush ring (null = none), and an inner dark ring */
  ring: { gold: string | null; goldW: number; inner: string | null; innerW: number };
  /** the folder label: its shape and colours (paper, edge, ink, accent = the brass / gold used on it) */
  label: { shape: LabelShape; paper: string; paper2: string; outline: string; accent: string; ink: string };
  /** the floor: the ring where the dome meets the base (colour, tube radius in world units / avatar heights) */
  base: { color: string; r: number; hair: string | null };
  /** the edge darkening: 0 = none (the host draws one flat radial vignette; it breathes slowly, static in reduced effects) */
  vignette: number;
  /** the gold hairline round the pencil / back buttons */
  button: string | null;
  /** a very small drift of the background (degrees of azimuth) */
  drift: number;
};
export const DOME_THEMES: Record<DomeStyleId, DomeTheme> = {
  1: { id: 1, name: 'Deep-space star observatory', nameJa: 'うちゅうの ほしの てんもんだい',
    ring: { gold: '#c9a24a', goldW: 3.2, inner: '#1b1744', innerW: 3 }, label: { shape: 'plaque', paper: '#f3e6c6', paper2: '#e6d2a4', outline: '#8a6a2a', accent: '#c9a24a', ink: '#3a2a12' },
    base: { color: '#b8913a', r: 0.07, hair: '#e3c778' }, vignette: 0.32, button: '#c9a24a', drift: 0.6 },
  2: { id: 2, name: 'Cosmic silk cocoon', nameJa: 'うちゅうの シルクの まゆ',
    ring: { gold: '#d6b565', goldW: 4, inner: '#3a2150', innerW: 4 }, label: { shape: 'paper', paper: '#f4e4d6', paper2: '#e6cfc0', outline: '#5a3358', accent: '#d6b565', ink: '#3b2142' },
    base: { color: '#8c5c9a', r: 0.09, hair: '#d6b565' }, vignette: 0.3, button: '#d6b565', drift: 0.4 },
  3: { id: 3, name: 'Pearl nebula', nameJa: 'しんじゅの せいうん',
    ring: { gold: '#d9b867', goldW: 3.4, inner: '#fff4f8', innerW: 3 }, label: { shape: 'scallop', paper: '#fff1f4', paper2: '#f0dce8', outline: '#b8924a', accent: '#d9b867', ink: '#5a3d5e' },
    base: { color: '#e6c872', r: 0.08, hair: '#fff0c8' }, vignette: 0.22, button: '#d9b867', drift: 0.5 },
  4: { id: 4, name: 'Orbital gallery salon', nameJa: 'きどうの ギャラリー サロン',
    ring: { gold: '#b8924a', goldW: 3, inner: '#0e2630', innerW: 3 }, label: { shape: 'plaque', paper: '#efe5cd', paper2: '#ddd0b0', outline: '#8a6a2a', accent: '#b8924a', ink: '#23302f' },
    base: { color: '#a8863f', r: 0.06, hair: '#d9bd7a' }, vignette: 0.34, button: '#b8924a', drift: 0.3 },
  5: { id: 5, name: 'Watercolour cosmos', nameJa: 'すいさいの コスモス',
    ring: { gold: null, goldW: 0, inner: '#3a2f5c', innerW: 3 }, label: { shape: 'deckle', paper: '#f7efe0', paper2: '#eadfca', outline: '#3a2f5c', accent: '#c46a86', ink: '#34284f' },
    base: { color: '#3a2f5c', r: 0.05, hair: null }, vignette: 0.25, button: null, drift: 0.8 },
};

// ---- the painting space: the view as seen from the eye: azimuth from the gaze (+-100 deg = 200 deg) and elevation (-8 .. 90 deg) ----
export const AZ_SPAN = 200, EL_TOP = 90, EL_BOT = -8;
/** angles (deg) -> texture uv (0..1, v up) */
export const angToUv = (az: number, el: number, span = AZ_SPAN) => ({ u: Math.min(1, Math.max(0, az / span + 0.5)), v: Math.min(1, Math.max(0, (el - EL_BOT) / (EL_TOP - EL_BOT))) });
/** angles -> canvas pixels */
export const angToPx = (az: number, el: number, w: number, h: number) => { const t = angToUv(az, el); return { x: t.u * w, y: (1 - t.v) * h }; };
/** a direction from the eye -> (azimuth from the gaze, elevation) in degrees */
export function dirToAng(d: { x: number; y: number; z: number }, gazeAz: number) {
  const l = Math.hypot(d.x, d.y, d.z) || 1; let az = ((Math.atan2(d.x, d.z) - gazeAz) * 180) / Math.PI; az = ((az + 540) % 360) - 180;
  return { az, el: (Math.asin(d.y / l) * 180) / Math.PI };
}
/** the quilted lattice of theme 2: rows from the zenith to the horizon, the cells get lower toward the horizon (receding), each row's cells are as wide as they are high on the sphere */
export function quiltRows(): { el: number; h: number; wAz: number }[] {
  const out: { el: number; h: number; wAz: number }[] = []; let e = 88;
  while (e > -6) { const h = 3 + 4 * Math.max(0, Math.min(1, e / 90)); out.push({ el: e - h / 2, h, wAz: (h * 1.15) / Math.max(0.35, Math.cos((Math.max(0, e - h / 2) * Math.PI) / 180)) }); e -= h; }
  return out;
}
/** the constellation of theme 1: seeded stars in the view and which pairs are joined by a hairline (each star to its nearest neighbours, never farther than `maxDeg`) */
export function constellation(seed: number, n = 120, maxDeg = 11) {
  const r = rng(seed), stars = Array.from({ length: n }, () => ({ az: (r() - 0.5) * 110, el: 8 + r() * 80, big: r() < 0.14 }));
  const lines: [number, number][] = [];
  stars.forEach((s, i) => {
    const near = stars.map((t, j) => ({ j, d: Math.hypot((t.az - s.az) * Math.cos((s.el * Math.PI) / 180), t.el - s.el) })).filter((x) => x.j !== i && x.d < maxDeg).sort((a, b) => a.d - b.d).slice(0, 2);
    for (const x of near) { const k: [number, number] = i < x.j ? [i, x.j] : [x.j, i]; if (!lines.some((l) => l[0] === k[0] && l[1] === k[1])) lines.push(k); }
  });
  return { stars, lines };
}

type Ctx = CanvasRenderingContext2D;
const hexA = (c: string, a: number) => { const n = parseInt(c.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
function vgrad(g: Ctx, w: number, h: number, stops: [number, string][]) { const gr = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of stops) gr.addColorStop(t, c); g.fillStyle = gr; g.fillRect(0, 0, w, h); }

// ---- hand-painted celestial motifs: flat shapes (planets with bands, crescents, tapered comet strokes, swirl arms, irregular star marks) ----
type R = () => number;
/** a small hand-made star mark: an irregular blot with a couple of short strokes (never a perfect dot, never a four-point sparkle) */
function starMark(g: Ctx, x: number, y: number, s: number, col: string, r: R) {
  g.fillStyle = col; g.beginPath();
  const n = 5 + Math.floor(r() * 2); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + r() * 0.7, d = s * (0.45 + r() * 0.75); i ? g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d) : g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fill();
  g.strokeStyle = col; g.lineWidth = Math.max(0.6, s * 0.28);
  for (let i = 0; i < 2; i++) { const a = r() * 3.14, d = s * (1.6 + r()); g.beginPath(); g.moveTo(x - Math.cos(a) * d * 0.5, y - Math.sin(a) * d * 0.5); g.lineTo(x + Math.cos(a) * d * 0.5, y + Math.sin(a) * d * 0.5); g.stroke(); }
}
/** a flat painted planet: a disc with a few tilted bands, an ink outline, optionally a ring (an ellipse behind and in front) */
function planet(g: Ctx, x: number, y: number, rad: number, c: { base: string; band: string; ink: string; ring?: string }, tilt = -0.25) {
  const ring = (front: boolean) => { if (!c.ring) return; g.save(); g.translate(x, y); g.rotate(tilt); g.strokeStyle = c.ring; g.lineWidth = rad * 0.16; g.beginPath(); g.ellipse(0, 0, rad * 1.85, rad * 0.5, 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI); g.stroke(); g.strokeStyle = c.ink; g.lineWidth = Math.max(1, rad * 0.05); g.beginPath(); g.ellipse(0, 0, rad * 1.95, rad * 0.55, 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI); g.stroke(); g.restore(); };
  ring(false);
  g.save(); g.beginPath(); g.arc(x, y, rad, 0, 6.2832); g.clip(); g.fillStyle = c.base; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  g.save(); g.translate(x, y); g.rotate(tilt); g.fillStyle = c.band; for (const [o, t] of [[-0.5, 0.18], [-0.05, 0.28], [0.42, 0.16]]) g.fillRect(-rad, o * rad, rad * 2, t * rad); g.restore();
  g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.arc(x + rad * 0.45, y + rad * 0.3, rad * 1.05, 0, 6.2832); g.arc(x, y, rad, 0, 6.2832, true); g.fill('evenodd'); g.restore();
  g.strokeStyle = c.ink; g.lineWidth = Math.max(1.2, rad * 0.06); g.beginPath(); g.arc(x, y, rad, 0, 6.2832); g.stroke();
  ring(true);
}
/** a crescent moon: the outer disc minus an offset disc */
function crescent(g: Ctx, x: number, y: number, rad: number, col: string, ink: string) {
  g.save(); g.fillStyle = col; g.beginPath(); g.arc(x, y, rad, Math.PI * 0.62, Math.PI * 1.38, true); g.arc(x + rad * 0.5, y, rad * 0.82, Math.PI * 1.32, Math.PI * 0.68, false); g.closePath(); g.fill(); g.strokeStyle = ink; g.lineWidth = Math.max(1, rad * 0.07); g.stroke(); g.restore();
}
/** a comet: a long tapered brush stroke (thick head, thin tail), no dots */
function comet(g: Ctx, x: number, y: number, len: number, ang: number, w: number, col: string) {
  g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = col; g.beginPath(); g.moveTo(0, -w / 2); g.quadraticCurveTo(-len * 0.25, -w * 0.42, -len, 0); g.quadraticCurveTo(-len * 0.25, w * 0.42, 0, w / 2); g.quadraticCurveTo(w * 0.55, 0, 0, -w / 2); g.closePath(); g.fill(); g.restore();
}
/** a galaxy arm: a swirl painted as a tapering stroke that winds out of a centre (hard-ish brush edge) */
function swirl(g: Ctx, cx: number, cy: number, r0: number, r1: number, turns: number, w: number, col: string, a0: number) {
  g.save(); g.fillStyle = col; const n = 90, L: [number, number][] = [], Rr: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + t * turns * 6.2832, rad = r0 + (r1 - r0) * t, ww = (w * Math.sin(Math.PI * Math.min(1, t * 1.05))) / 2; L.push([cx + Math.cos(a) * (rad - ww), cy + Math.sin(a) * (rad - ww) * 0.62]); Rr.push([cx + Math.cos(a) * (rad + ww), cy + Math.sin(a) * (rad + ww) * 0.62]); }
  g.beginPath(); L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); for (let i = n; i >= 0; i--) g.lineTo(Rr[i][0], Rr[i][1]); g.closePath(); g.fill(); g.restore();
}
/** a flat nebula veil: a few wide brush strokes of two colours clipped to the current path (the caller sets the clip) */
function veil(g: Ctx, x0: number, y0: number, w: number, h: number, cols: string[], r: R, n = 26) {
  for (let i = 0; i < n; i++) { g.strokeStyle = cols[i % cols.length]; g.lineWidth = h * (0.1 + r() * 0.22); const y = y0 + r() * h, x = x0 + r() * w * 0.4; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + w * 0.25, y + (r() - 0.5) * h * 0.4, x + w * 0.5, y + (r() - 0.5) * h * 0.4, x + w * 0.6 + r() * w * 0.4, y + (r() - 0.5) * h * 0.3); g.stroke(); }
}
const STAR_COLS = ['#f1e6c8', '#e8d9a8', '#cfd6f0'];

/** paint the background of a theme into a canvas context of size w x h (painted once; seeded, so the same every time) */
export function paintDomeBackground(g: Ctx, id: DomeStyleId, w: number, h: number, seed = 7): void {
  const r = rng(seed * 977 + id), P = (az: number, el: number) => angToPx(az, el, w, h), k = w / 2048, pxA = w / AZ_SPAN;
  const stars = (n: number, cols: string[], size: number, azMax = 60, elMin = 3) => { for (let i = 0; i < n; i++) { const p = P((r() - 0.5) * 2 * azMax, elMin + r() * (88 - elMin)); starMark(g, p.x, p.y, size * (0.6 + r() * 0.8) * k, cols[Math.floor(r() * cols.length)], r); } };
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  if (id === 1) {
    // a private star observatory in deep space: velvet-black indigo, the gold constellation map, a ringed planet and a crescent at the horizon, brass armillary rings
    vgrad(g, w, h, [[0, '#231c5a'], [0.45, '#15113c'], [1, '#0b0925']]);
    for (let i = 0; i < 5200 * k * k; i++) { const x = r() * w, y = r() * h, l = (5 + r() * 10) * k; g.strokeStyle = r() < 0.5 ? 'rgba(120,110,200,0.05)' : 'rgba(0,0,10,0.07)'; g.lineWidth = 1.2 * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3 * k, y + l); g.stroke(); }
    stars(120, STAR_COLS, 1.6);
    const { stars: cs, lines } = constellation(seed);
    g.strokeStyle = 'rgba(214,176,86,0.92)'; g.lineWidth = 0.9 * k;
    for (const [i, j] of lines) { const a = P(cs[i].az, cs[i].el), b = P(cs[j].az, cs[j].el); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    for (const s2 of cs) { const p = P(s2.az, s2.el); starMark(g, p.x, p.y, (s2.big ? 3.4 : 2) * k, '#e2be64', r); }
    // brass armillary rings: two tilted great-circle arcs with small tick marks
    for (const [tilt, ph, col] of [[22, 0.4, 'rgba(201,162,74,0.85)'], [-16, 2.1, 'rgba(201,162,74,0.6)']] as const) {
      g.strokeStyle = col; g.lineWidth = 1.7 * k; g.beginPath();
      for (let a = -100; a <= 100; a += 2) { const p = P(a, 40 + tilt * Math.sin((a / 100) * 2.6 + ph) + (tilt > 0 ? 8 : 18)); a === -100 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y); } g.stroke();
      g.lineWidth = 1 * k; for (let a = -95; a <= 95; a += 10) { const e = 40 + tilt * Math.sin((a / 100) * 2.6 + ph) + (tilt > 0 ? 8 : 18), p = P(a, e), q = P(a, e + 1.4); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
    }
    { const p = P(-15, 68); planet(g, p.x, p.y, 3.6 * pxA, { base: '#caa070', band: '#a87a4c', ink: '#2a1d10', ring: '#e8d29a' }); }
    { const p = P(16, 73); crescent(g, p.x, p.y, 3.2 * pxA, '#efe2b8', '#4a3a1a'); }
  } else if (id === 2) {
    // a cosmic cocoon: deep plum / indigo silk tufting; the buttons are tiny painted stars and planets; a nebula shows through some windows; gold thread like orbit lines
    vgrad(g, w, h, [[0, '#4a2c6e'], [0.5, '#3b2260'], [1, '#22123c']]);
    const rows = quiltRows();
    rows.forEach((row, ri) => {
      let ci = 0;
      for (let a = -110 - row.wAz; a < 110 + row.wAz; a += row.wAz, ci++) {
        const cx = a + (ri % 2 ? row.wAz / 2 : 0), cy = row.el, hh = row.h / 2, ww = row.wAz / 2;
        const poly = (sc: number) => [P(cx, cy + hh * sc), P(cx + ww * sc, cy), P(cx, cy - hh * sc), P(cx - ww * sc, cy)];
        const path = (pts: { x: number; y: number }[]) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); };
        const shade = 0.55 + 0.45 * Math.max(0, Math.min(1, cy / 90));
        path(poly(1)); g.fillStyle = `rgb(${Math.round(66 * shade + 16)},${Math.round(36 * shade + 10)},${Math.round(98 * shade + 22)})`; g.fill();
        if ((ci * 7 + ri * 3) % 11 === 0 && cy > 12) { // a window: a flat nebula seen through the seam
          g.save(); path(poly(0.86)); g.clip(); const q = poly(1); const bx = Math.min(...q.map((p) => p.x)), by = Math.min(...q.map((p) => p.y)), bw = Math.max(...q.map((p) => p.x)) - bx, bh = Math.max(...q.map((p) => p.y)) - by;
          g.fillStyle = '#1a1346'; g.fillRect(bx, by, bw, bh); veil(g, bx, by, bw, bh, ['#3f8f9c', '#b0508f', '#5e4fbf', '#d98aa6'], r, 9); for (let m = 0; m < 5; m++) starMark(g, bx + r() * bw, by + r() * bh, 1.3 * k, '#f3e8cc', r); g.restore();
        } else { path(poly(0.7)); g.fillStyle = `rgb(${Math.round(104 * shade + 14)},${Math.round(64 * shade + 10)},${Math.round(136 * shade + 18)})`; g.fill(); path(poly(0.38)); g.fillStyle = `rgb(${Math.round(126 * shade + 12)},${Math.round(82 * shade + 8)},${Math.round(156 * shade + 14)})`; g.fill(); }
        path(poly(1)); g.strokeStyle = 'rgba(226,192,110,0.9)'; g.lineWidth = 1 * k; g.setLineDash([5 * k, 3.5 * k]); g.stroke(); g.setLineDash([]);
      }
      let bi = 0; for (let a = -110; a < 110; a += row.wAz, bi++) { const p = P(a, row.el + row.h / 2); if ((bi + ri) % 6 === 0) planet(g, p.x, p.y, 5 * k, { base: '#e9d6a8', band: '#c79ad0', ink: 'rgba(40,20,60,0.9)' }); else starMark(g, p.x, p.y, 3.4 * k, '#f2e4cf', r); }
    });
    g.strokeStyle = 'rgba(226,192,110,0.55)'; g.lineWidth = 1.2 * k; for (const [e, ry] of [[44, 26], [30, 16]]) { const c = P(0, e); g.beginPath(); g.ellipse(c.x, c.y, pxA * 70, (h / (EL_TOP - EL_BOT)) * ry, 0, 0.1, 3.0); g.stroke(); }
  } else if (id === 3) {
    // a pearl nebula: nacre ribs that read as nebula veils and galaxy arms; painted moons and planets as pearls along the rim
    vgrad(g, w, h, [[0, '#c3a4d4'], [0.5, '#9780c2'], [1, '#574292']]);
    for (let i = -22; i <= 22; i++) { const a0 = i * 9, p0 = P(a0, EL_BOT), p1 = P(a0 + 9, EL_BOT), q0 = P(a0, EL_TOP), q1 = P(a0 + 9, EL_TOP); g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.lineTo(q1.x, q1.y); g.lineTo(q0.x, q0.y); g.closePath(); g.fillStyle = i % 2 ? 'rgba(255,225,236,0.15)' : 'rgba(70,50,130,0.14)'; g.fill(); }
    const c1 = P(-30, 58), c2 = P(46, 36);
    swirl(g, c1.x, c1.y, 16 * k, 330 * k, 1.6, 70 * k, 'rgba(255,228,240,0.30)', 0.4); swirl(g, c1.x, c1.y, 16 * k, 330 * k, 1.6, 40 * k, 'rgba(250,200,225,0.32)', 3.5); swirl(g, c2.x, c2.y, 12 * k, 250 * k, 1.5, 54 * k, 'rgba(210,190,255,0.30)', 1.9); swirl(g, c2.x, c2.y, 12 * k, 250 * k, 1.5, 30 * k, 'rgba(255,236,246,0.32)', 5);
    g.lineWidth = 2 * k; for (let a = -100; a <= 100; a += 9) { const p = P(a, EL_BOT), q = P(a, EL_TOP); g.strokeStyle = 'rgba(78,58,132,0.4)'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
    stars(70, ['#fff4f8', '#f6e3ee'], 1.6);
    for (let a = -100; a < 100; a += 6) { const p = P(a, 5), q = P(a + 3, 9.5), s2 = P(a + 6, 5); g.beginPath(); g.moveTo(p.x, p.y); g.quadraticCurveTo(q.x, q.y, s2.x, s2.y); g.lineTo(s2.x, P(a, EL_BOT).y); g.lineTo(p.x, P(a, EL_BOT).y); g.closePath(); g.fillStyle = '#f0d98c'; g.fill(); g.strokeStyle = '#b8924a'; g.lineWidth = 1.6 * k; g.stroke(); }
    { const a = P(-14, 70), b = P(15, 62); planet(g, a.x, a.y, 3.4 * pxA, { base: '#f6e6ee', band: '#e3c3dc', ink: '#b8924a' }); crescent(g, b.x, b.y, 3 * pxA, '#fff2f6', '#b8924a'); }
    [-66, -34, 30, 62, 84].forEach((a, i) => { const p = P(a, 4.6 + (i % 2) * 1.2); if (i % 2) crescent(g, p.x, p.y, 7 * k * 2.6, '#fff2f6', '#b8924a'); else planet(g, p.x, p.y, 7 * k * 2.2, { base: '#f6e6ee', band: '#e3c3dc', ink: '#b8924a', ring: i === 2 ? '#fff0c8' : undefined }); });
  } else if (id === 4) {
    // an orbital gallery salon: dark panelled wall, round and arched viewports onto a painted starfield with planets and a crescent, brass rails as orbit tracks
    vgrad(g, w, h, [[0, '#123239'], [0.5, '#0e2630'], [1, '#08171e']]);
    for (let i = 0; i < 2600 * k; i++) { const x = r() * w, y = r() * h, l = (30 + r() * 120) * k; g.strokeStyle = r() < 0.6 ? 'rgba(120,170,170,0.05)' : 'rgba(0,0,0,0.08)'; g.lineWidth = (0.8 + r() * 1.6) * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2 * k, y + l); g.stroke(); }
    for (const e of [27, 48, 69]) { const c = P(0, e), rx = pxA * 58, ry = (h / (EL_TOP - EL_BOT)) * 11; g.beginPath(); g.ellipse(c.x, c.y, rx, ry, 0, 0, 6.2832); g.fillStyle = '#2b4448'; g.fill(); g.strokeStyle = 'rgba(184,146,74,0.35)'; g.lineWidth = 1.4 * k; g.stroke(); g.beginPath(); g.ellipse(c.x, c.y, rx * 0.7, ry * 0.7, 0, 0, 6.2832); g.fillStyle = '#34504f'; g.fill(); }
    const vp = (az: number, el: number, rad: number, arch: boolean, kind: number) => {
      const c = P(az, el), rr = rad * pxA, path = () => { g.beginPath(); if (arch) { g.moveTo(c.x - rr, c.y + rr * 1.5); g.lineTo(c.x - rr, c.y - rr * 0.3); g.arc(c.x, c.y - rr * 0.3, rr, Math.PI, 0); g.lineTo(c.x + rr, c.y + rr * 1.5); g.closePath(); } else g.arc(c.x, c.y, rr, 0, 6.2832); };
      path(); g.fillStyle = '#070a24'; g.fill(); g.save(); path(); g.clip();
      for (let i = 0; i < 26; i++) starMark(g, c.x + (r() - 0.5) * rr * 2, c.y + (r() - 0.5) * rr * 2.6, 1.3 * k, STAR_COLS[i % 3], r);
      if (kind === 0) planet(g, c.x + rr * 0.15, c.y + rr * 0.1, rr * 0.5, { base: '#c97a5a', band: '#9c4e3a', ink: '#1a0c08' }); else if (kind === 1) planet(g, c.x - rr * 0.1, c.y, rr * 0.38, { base: '#d9c08a', band: '#b8924a', ink: '#1a1208', ring: '#efe0b0' }); else crescent(g, c.x, c.y, rr * 0.55, '#efe2b8', '#4a3a1a');
      g.restore(); path(); g.strokeStyle = '#2a1d08'; g.lineWidth = 7 * k; g.stroke(); g.strokeStyle = '#b8924a'; g.lineWidth = 5 * k; g.stroke(); g.strokeStyle = '#e3c778'; g.lineWidth = 1 * k; g.stroke();
    };
    vp(-26, 60, 5.5, false, 0); vp(27, 52, 5, true, 2); vp(-32, 34, 4.5, true, 1); vp(31, 74, 4.5, false, 1); vp(-70, 50, 11, false, 0); vp(70, 46, 10, true, 2);
    g.strokeStyle = 'rgba(184,146,74,0.45)'; g.lineWidth = 0.9 * k; for (let a = -96; a <= 96; a += 24) { const p = P(a, EL_BOT), q = P(a, 20); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
    for (const e of [36.5, 58, 79]) { const a = P(-100, e), b = P(100, e); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 4.4 * k; g.beginPath(); g.moveTo(a.x, a.y + 3 * k); g.lineTo(b.x, b.y + 3 * k); g.stroke(); g.strokeStyle = '#b8924a'; g.lineWidth = 2.6 * k; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.strokeStyle = '#e3c778'; g.lineWidth = 0.8 * k; g.beginPath(); g.moveTo(a.x, a.y - 0.8 * k); g.lineTo(b.x, b.y - 0.8 * k); g.stroke(); }
  } else {
    // a watercolour cosmos: indigo-to-rose nebula washes on textured paper, painted planets, a ringed planet, comet strokes, thin ink linework
    vgrad(g, w, h, [[0, '#2a2870'], [0.45, '#58488e'], [0.8, '#b86e90'], [1, '#e2988a']]);
    const wash = (y: number) => { const t = y / h; return t < 0.45 ? [60, 52, 130] : t < 0.8 ? [150, 100, 150] : [226, 150, 140]; };
    for (let i = 0; i < 420; i++) { const y = r() * h, x = r() * w - 200 * k, L = (300 + r() * 800) * k, [cr, cg, cb] = wash(y); g.strokeStyle = `rgba(${cr + (r() - 0.5) * 50},${cg + (r() - 0.5) * 40},${cb + (r() - 0.5) * 50},${0.07 + r() * 0.08})`; g.lineWidth = (30 + r() * 70) * k; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + L * 0.3, y + (r() - 0.5) * 30 * k, x + L * 0.7, y + (r() - 0.5) * 30 * k, x + L, y + (r() - 0.5) * 20 * k); g.stroke(); }
    const nb = P(-10, 64); swirl(g, nb.x, nb.y, 20 * k, 420 * k, 1.3, 90 * k, 'rgba(236,150,190,0.30)', 0.7); swirl(g, nb.x, nb.y, 20 * k, 420 * k, 1.3, 50 * k, 'rgba(120,200,210,0.26)', 3.9);
    stars(90, ['#fbf3dc', '#efe0b8'], 1.7, 98, 8);
    { const p = P(-15, 30); planet(g, p.x, p.y, 4.4 * pxA, { base: '#e8b98a', band: '#c97d6a', ink: '#34284f', ring: '#f3e2b4' }); }
    { const p = P(15, 58); planet(g, p.x, p.y, 3 * pxA, { base: '#9fd0d8', band: '#6fa8c4', ink: '#34284f' }); }
    { const p = P(13, 74); crescent(g, p.x, p.y, 3.2 * pxA, '#fbf0d0', '#34284f'); }
    for (const [a, e, len, ang] of [[-12, 70, 150, 0.45], [20, 42, 130, 0.35], [8, 80, 110, 0.5]] as const) { const p = P(a, e); comet(g, p.x, p.y, len * k, ang, 8 * k, 'rgba(255,244,214,0.92)'); }
    for (let i = 0; i < 70000 * k * k; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,248,235,0.06)' : 'rgba(20,10,40,0.05)'; g.fillRect(r() * w, r() * h, 1.4 * k, 1.4 * k); }
    const hy = P(0, 0).y; g.strokeStyle = 'rgba(40,30,80,0.85)'; g.lineWidth = 2.4 * k; g.beginPath(); for (let x = 0; x <= w; x += 24 * k) { const y = hy + Math.sin(x * 0.012) * 3 * k + Math.sin(x * 0.041) * 1.5 * k; x === 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
    g.strokeStyle = 'rgba(40,30,80,0.55)'; g.lineWidth = 1.2 * k; for (const [e, ry] of [[52, 30], [36, 20]]) { const c = P(0, e); g.beginPath(); g.ellipse(c.x, c.y, pxA * 84, (h / (EL_TOP - EL_BOT)) * ry, 0, 0.2, 3.3); g.stroke(); }
  }
  g.restore();
}
export { hexA };
