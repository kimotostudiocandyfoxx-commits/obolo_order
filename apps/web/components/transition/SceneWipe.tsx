'use client';

import { useEffect, useRef, useState } from 'react';
import { debugOn } from '@/lib/debugHandle';

/**
 * THE scene-change wipe (owner 2026-12-19: the few huge flat bands looked cheap; "many small brush strokes, Van Gogh"). One shared component for every scene
 * change (sky <-> island, lift-off, landing, oshi tree door, My Tree interior, sofa / Showtime, planet enter): SkyWipe and InkWipe delegate here, same API.
 *
 *   cover   400-900 short, thick, curved oil-paint dabs (each: 5 bristle lines of slightly different shades, uneven ends) are painted progressively
 *           into ONE 2D canvas over ~0.5 s, their directions following a swirling flow field (two vortices + waves: Starry-Night-like); an underpaint of the
 *           palette's first colour fades in beneath them (CSS) so no gap shows
 *   hold    until the next scene reports ready (`ready()`, at most 2.6 s) and at least 140 ms; `onCovered` swaps the scene
 *   reveal  the same strokes peel off in random order (~0.4 s: destination-out along the same curves) while the underpaint fades
 * Cheap: strokes are drawn a few hundred per frame at most, never redrawn (no per-frame full repaint), no glow / blend modes, the count adapts to the viewport,
 * the canvas pixel count is capped (dpr <= 1.5, <= 1.4 Mpx). Reduced motion: a short cross fade of the underpaint only.
 * Flags: ?wipe=vangogh (default) | bands (the old flat bands) | cream (the sky's cream layers; sky only).
 */
export type WipeMode = 'vangogh' | 'bands' | 'cream';
export const wipeModeOf = (search: string): WipeMode => {
  const v = new URLSearchParams(search).get('wipe');
  return v === 'bands' || v === 'cream' ? v : 'vangogh';
};
export const WIPE_PALETTES = {
  gold: ['#d9a94b', '#fff1d0', '#c98a4e', '#b87a38', '#f2d89a'],
  lilac: ['#b9a6e0', '#f3e9ff', '#8f7cc4', '#d9c9f2', '#a893d6'],
} as const;
const DEFAULT_COLORS = [...WIPE_PALETTES.gold, '#c9b8e8'];

export type Stroke = { pts: [number, number][]; w: number; col: string; bristles: string[]; t: number; out: number };

export function hexToHsl(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let hh = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh *= 60;
    if (hh < 0) hh += 360;
  }
  return [hh, s, l];
}
export const hsl = (h: number, s: number, l: number) => `hsl(${h.toFixed(0)} ${(Math.max(0, Math.min(1, s)) * 100).toFixed(0)}% ${(Math.max(0.05, Math.min(0.96, l)) * 100).toFixed(0)}%)`;

/** the swirling flow field: two vortices (Starry-Night skies) plus gentle waves; returns an angle in radians */
function flowAngle(x: number, y: number, W: number, H: number, ph: number): number {
  const nx = x / W, ny = y / H;
  let ax = Math.sin(nx * 5.2 + ph) * 0.9 + Math.cos(ny * 4.1 - ph) * 0.7;
  for (const [cx, cy, k] of [[0.28, 0.32, 1], [0.74, 0.66, -1]] as const) {
    const dx = nx - cx, dy = (ny - cy) * (H / W), d = Math.hypot(dx, dy) + 0.02;
    ax += k * (Math.atan2(dy, dx) + Math.PI / 2) * Math.exp(-d * 2.2) * 1.2;
  }
  return ax;
}

export function makeStrokes(W: number, H: number, colors: string[], seed: number): Stroke[] {
  let s = (seed * 2654435761) >>> 0;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const area = W * H;
  // adaptive count: ~400 on a phone-sized viewport up to 900 on an iPad (area-proportional, clamped)
  const N = Math.round(Math.max(400, Math.min(900, (area / (390 * 844)) * 460)));
  const K = Math.sqrt(area / N); // the average cell edge: a stroke's length is ~2.6 K so neighbours overlap
  const base = colors.map(hexToHsl);
  const ph = r() * 6;
  const out: Stroke[] = [];
  const cols = Math.ceil(W / K) + 1, rows = Math.ceil(H / K) + 1;
  // a jittered grid (no holes) in random order: big underpaint dabs first, smaller detail dabs after
  const cells: [number, number][] = [];
  for (let j = -1; j < rows; j++) for (let i = -1; i < cols; i++) cells.push([i, j]);
  for (let i = cells.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [cells[i], cells[k]] = [cells[k], cells[i]]; }
  cells.forEach(([ci, cj], n) => {
    const x0 = (ci + r()) * K, y0 = (cj + r()) * K;
    const big = n < cells.length * 0.55;
    const w = K * (big ? 0.95 + r() * 0.5 : 0.55 + r() * 0.4);
    const L = K * (big ? 2.4 + r() * 1.4 : 1.6 + r());
    const segs = 6;
    const pts: [number, number][] = [[x0, y0]];
    let a = flowAngle(x0, y0, W, H, ph) + (r() - 0.5) * 0.5;
    let x = x0, y = y0;
    for (let k = 0; k < segs; k++) {
      a = a * 0.6 + flowAngle(x, y, W, H, ph) * 0.4 + (r() - 0.5) * 0.14; // the dab curves with the flow
      x += Math.cos(a) * (L / segs);
      y += Math.sin(a) * (L / segs);
      pts.push([x, y]);
    }
    const [h0, s0, l0] = base[Math.floor(r() * base.length)];
    const jh = h0 + (r() - 0.5) * 14, js = s0 + (r() - 0.5) * 0.12, jl = l0 + (r() - 0.5) * 0.16;
    const bristles = Array.from({ length: 5 }, () => hsl(jh + (r() - 0.5) * 6, js + (r() - 0.5) * 0.08, jl + (r() - 0.5) * 0.1));
    const sweep = 0.55 * (x0 / W * 0.5 + y0 / H * 0.5) + 0.45 * r();
    out.push({ pts, w, col: hsl(jh, js, jl), bristles, t: sweep, out: r() });
  });
  return out;
}

export function dab(g: CanvasRenderingContext2D, st: Stroke) {
  // the dab: one wide base stroke, then 5 thin bristle lines offset across it, uneven ends
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const pts = st.pts, n = pts.length;
  const trace = (ox: number, oy: number, from: number, to: number) => {
    g.beginPath();
    for (let i = from; i <= to; i++) i === from ? g.moveTo(pts[i][0] + ox, pts[i][1] + oy) : g.lineTo(pts[i][0] + ox, pts[i][1] + oy);
  };
  const a0 = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]), nx = -Math.sin(a0), ny = Math.cos(a0);
  g.strokeStyle = st.col;
  g.lineWidth = st.w * 0.72;
  trace(0, 0, 0, n - 1);
  g.stroke();
  st.bristles.forEach((c, i) => {
    const o = (i / 4 - 0.5) * st.w * 0.9;
    g.strokeStyle = c;
    g.lineWidth = st.w * (0.16 + (i % 2) * 0.05);
    trace(nx * o, ny * o, i % 3 === 0 ? 1 : 0, i % 2 ? n - 1 : n - 2);
    g.stroke();
  });
}
export function erase(g: CanvasRenderingContext2D, st: Stroke) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = st.w * 1.2;
  g.beginPath();
  st.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.stroke();
}

export const WIPE_COVER_MS = 520;
export const WIPE_REVEAL_MS = 420;
const HOLD_MIN = 140, HOLD_MAX = 2600;

/** measuring (debug only, window.__wipeStats): ms of main-thread drawing per frame and totals of the last wipe */
export const wipeStats = { strokes: 0, frames: 0, drawMs: 0, maxFrameMs: 0, pixels: 0, canvases: 1 };

export function SceneWipe({ run, onCovered, ready, onDone, palette }: { run: number; onCovered: () => void; ready?: () => boolean; onDone?: () => void; palette?: readonly string[] }) {
  const [phase, setPhase] = useState<'idle' | 'on'>('idle');
  const cv = useRef<HTMLCanvasElement>(null);
  const under = useRef<HTMLDivElement>(null);
  // the run it last played (not a first-time flag: React's dev double effect re-ran the mount and played a wipe on every mount)
  const last = useRef(run);
  const cb = useRef({ onCovered, ready, onDone });
  cb.current = { onCovered, ready, onDone };
  const pal = (palette ?? DEFAULT_COLORS) as string[];

  useEffect(() => {
    if (run === last.current) return;
    last.current = run;
    setPhase('on');
  }, [run]);

  useEffect(() => {
    if (phase !== 'on') return;
    // ?wipeslow=N: slow motion for the screenshots (lab only)
    const SL = Math.max(1, Number(new URLSearchParams(window.location.search).get('wipeslow')) || 1);
    const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const W = window.innerWidth, H = window.innerHeight;
    const cvs = cv.current!, ud = under.current!;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(1.4e6 / (W * H)));
    cvs.width = Math.round(W * dpr);
    cvs.height = Math.round(H * dpr);
    const g = cvs.getContext('2d')!;
    g.scale(dpr, dpr);
    ud.style.background = pal[0];
    const strokes = calm ? [] : makeStrokes(W, H, pal, run + 1);
    Object.assign(wipeStats, { strokes: strokes.length, frames: 0, drawMs: 0, maxFrameMs: 0, pixels: cvs.width * cvs.height });
    let raf = 0, alive = true;
    const t0 = performance.now();
    let stage: 'cover' | 'hold' | 'reveal' = 'cover';
    let tHold = 0, tRev = 0, drawn = 0, erased = 0, swapped = false;
    const order = [...strokes].sort((a, b) => a.t - b.t);
    const outOrder = [...strokes].sort((a, b) => a.out - b.out);
    const frame = (now: number) => {
      if (!alive) return;
      const f0 = performance.now();
      if (stage === 'cover') {
        const k = Math.min(1, (now - t0) / (calm ? 200 : WIPE_COVER_MS * SL));
        ud.style.opacity = String(calm ? k : Math.min(1, Math.max(0, (k - 0.35) / 0.65)));
        const want = calm ? 0 : Math.floor(order.length * Math.min(1, k * 1.08));
        for (; drawn < want; drawn++) dab(g, order[drawn]);
        if (k >= 1 && drawn >= order.length) {
          stage = 'hold';
          tHold = now;
          ud.style.opacity = '1';
        }
      }
      if (stage === 'hold') {
        if (!swapped) {
          swapped = true;
          cb.current.onCovered();
        }
        const dt = now - tHold;
        if (dt >= HOLD_MIN && (dt >= HOLD_MAX || !cb.current.ready || cb.current.ready())) {
          stage = 'reveal';
          tRev = now;
          g.globalCompositeOperation = 'destination-out';
          g.strokeStyle = '#000';
        }
      } else if (stage === 'reveal') {
        const k = Math.min(1, (now - tRev) / (calm ? 200 : WIPE_REVEAL_MS * SL));
        ud.style.opacity = String(1 - Math.min(1, k / 0.4)); // the underpaint goes first: the strokes peel off the scene, not off a flat colour
        const want = calm ? 0 : Math.floor(outOrder.length * k);
        for (; erased < want; erased++) erase(g, outOrder[erased]);
        if (k >= 1) {
          alive = false;
          setPhase('idle');
          cb.current.onDone?.();
          return;
        }
      }
      const ms = performance.now() - f0;
      wipeStats.frames++;
      wipeStats.drawMs += ms;
      wipeStats.maxFrameMs = Math.max(wipeStats.maxFrameMs, ms);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    if (debugOn()) (window as unknown as { __wipeStats?: unknown }).__wipeStats = wipeStats;
  }, []);

  if (phase === 'idle') return null;
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 50, overflow: 'hidden', pointerEvents: 'auto' }} aria-hidden data-scene-wipe="vangogh">
      <div ref={under} style={{ position: 'absolute', inset: 0, opacity: 0 }} />
      <canvas ref={cv} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
    </div>
  );
}
