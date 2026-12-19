'use client';

import { useEffect, useRef, useState } from 'react';
import { dab, erase, hexToHsl, hsl, type Stroke } from './SceneWipe';

/**
 * The DOOR DIVE (owner 2026-12-19: "entering a tree or a shell should feel like going inside"): replaces the full-screen wipe for door
 * entries and door exits. Same API shape as SceneWipe (run counter, onCovered, ready), plus where the door is on the screen.
 *
 *   in   the meadow camera pushes in to the door (MeadowCanvas view.dive, started by the caller with the same run); flat painted warm light
 *        opens from the doorway (cream wedges and a warm oval: flat shapes, no glow); brush strokes sweep in from the screen edges toward
 *        the door, a closing tunnel (edges first, the door last); covered -> onCovered (the room mounts at its bottom floor) -> hold until
 *        ready (<= 2.6 s) -> the strokes clear from the middle outward, the room opening up as if stepping out of the doorway
 *   out  (leaving through the door) the room closes into a tunnel toward the middle; covered -> onCovered (the plaza returns with its camera
 *        close at the door and pulling back) -> the strokes clear from the middle outward
 * Cheap: one 2D canvas, strokes drawn once (never a full repaint), ~300-640 by viewport, dpr <= 1.5 and <= 1.4 Mpx. Reduced motion: a
 * short cross fade of the underpaint only. Lab: ?enterfx=dive (default) | wipe (the old wipe); ?wipeslow=N slows it for captures.
 */
export type DiveDir = 'in' | 'out';
export const enterFxOf = (search: string): 'dive' | 'wipe' => (new URLSearchParams(search).get('enterfx') === 'wipe' ? 'wipe' : 'dive');
/** per planet: Jupiter warm honey and cream; Mercury mint, pearl and coral */
export const DIVE_PALETTES: Record<string, string[]> = {
  jupiter: ['#c98a4e', '#fff1d0', '#d9a94b', '#e9c27a', '#b87a38', '#f6e2b4'],
  mercury: ['#7cc8bd', '#f6efe4', '#f2a7a0', '#bfe8e0', '#e9d9f0', '#9fd8cf'],
};
export const diveTiming = { pushMs: 560, coverMs: 620, revealMs: 480 } as const;

/** the tunnel: strokes laid on rays toward the door point (fx, fy), each pointing inward with a little swirl; t = when it is painted (edges first) */
export function tunnelStrokes(W: number, H: number, fx: number, fy: number, colors: string[], seed: number): (Stroke & { rho: number })[] {
  let s = (seed * 2654435761) >>> 0;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const area = W * H;
  const N = Math.round(Math.max(320, Math.min(640, (area / (390 * 844)) * 360)));
  const K = Math.sqrt(area / N);
  // the farthest screen corner from the door: every ray reaches past it
  const R = Math.max(Math.hypot(fx, fy), Math.hypot(W - fx, fy), Math.hypot(fx, H - fy), Math.hypot(W - fx, H - fy)) + K;
  const base = colors.map(hexToHsl);
  const out: (Stroke & { rho: number })[] = [];
  // candidates over the whole disc round the door; only those on screen are kept, so ~N land on the screen
  const M = Math.round((N * Math.PI * R * R) / area);
  for (let i = 0; i < M; i++) {
    // uniform over the area (sqrt), so the outer ring is as dense as the inside
    const rho = Math.sqrt(r()) * R, th = r() * Math.PI * 2;
    const x0 = fx + Math.cos(th) * rho, y0 = fy + Math.sin(th) * rho;
    if (x0 < -K * 2 || x0 > W + K * 2 || y0 < -K * 2 || y0 > H + K * 2) continue;
    const big = r() < 0.6;
    const w = K * (big ? 0.95 + r() * 0.5 : 0.6 + r() * 0.4) * (0.75 + 0.45 * (rho / R));
    const L = K * (big ? 2.4 + r() * 1.3 : 1.6 + r()) * (0.7 + 0.5 * (rho / R));
    const pts: [number, number][] = [[x0, y0]];
    // inward along the ray, swirling a little (a vortex into the doorway); directions blended as vectors (no angle wrap)
    const sw = 0.42 + (r() - 0.5) * 0.3;
    let dx = Math.cos(th + Math.PI + sw), dy = Math.sin(th + Math.PI + sw);
    let x = x0, y = y0;
    for (let k = 0; k < 6; k++) {
      const ta = Math.atan2(fy - y, fx - x) + sw + (r() - 0.5) * 0.12;
      dx = dx * 0.6 + Math.cos(ta) * 0.4;
      dy = dy * 0.6 + Math.sin(ta) * 0.4;
      const l = Math.hypot(dx, dy) || 1;
      (dx /= l), (dy /= l);
      x += dx * (L / 6);
      y += dy * (L / 6);
      pts.push([x, y]);
    }
    const [h0, s0, l0] = base[Math.floor(r() * base.length)];
    const jh = h0 + (r() - 0.5) * 12, js = s0 + (r() - 0.5) * 0.12, jl = l0 + (r() - 0.5) * 0.14;
    const bristles = Array.from({ length: 5 }, () => hsl(jh + (r() - 0.5) * 6, js + (r() - 0.5) * 0.08, jl + (r() - 0.5) * 0.1));
    out.push({ pts, w, col: hsl(jh, js, jl), bristles, t: 1 - rho / R + (r() - 0.5) * 0.12, out: rho / R + (r() - 0.5) * 0.1, rho });
  }
  return out;
}

export function DoorDive({ run, dir, onCovered, ready, onDone, palette, focus }: { run: number; dir: DiveDir; onCovered: () => void; ready?: () => boolean; onDone?: () => void; palette: string[]; /** the door on the screen now (CSS px; polled every frame while the camera pushes in); null = the screen middle */ focus?: () => { x: number; y: number } | null }) {
  const [phase, setPhase] = useState<'idle' | 'on'>('idle');
  const cv = useRef<HTMLCanvasElement>(null);
  const under = useRef<HTMLDivElement>(null);
  const light = useRef<SVGSVGElement>(null);
  const cb = useRef({ onCovered, ready, onDone, focus, dir });
  cb.current = { onCovered, ready, onDone, focus, dir };

  // plays once per CHANGE of `run` (a remount or React's dev double effect never plays one)
  const seen = useRef(run);
  useEffect(() => {
    if (run === seen.current) return;
    seen.current = run;
    setPhase('on');
  }, [run]);

  useEffect(() => {
    if (phase !== 'on') return;
    const SL = Math.max(1, Number(new URLSearchParams(window.location.search).get('wipeslow')) || 1);
    const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const goIn = cb.current.dir === 'in';
    const W = window.innerWidth, H = window.innerHeight;
    const cvs = cv.current!, ud = under.current!, lt = light.current;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(1.4e6 / (W * H)));
    cvs.width = Math.round(W * dpr);
    cvs.height = Math.round(H * dpr);
    const g = cvs.getContext('2d')!;
    g.scale(dpr, dpr);
    // the strokes aim at the door where the push has brought it when they start (in), or at the room's middle (out)
    const mid = { x: W / 2, y: H * 0.5 };
    const doorNow = () => (goIn ? cb.current.focus?.() ?? null : null) ?? mid;
    let strokes: ReturnType<typeof tunnelStrokes> = [], order: typeof strokes = [], outOrder: typeof strokes = [];
    const build = (f: { x: number; y: number }) => {
      strokes = calm ? [] : tunnelStrokes(W, H, f.x, f.y, palette, run + 7);
      order = [...strokes].sort((a, b) => a.t - b.t);
      outOrder = [...strokes].sort((a, b) => a.out - b.out);
    };
    let built = false;
    // the underpaint is the doorway's light (warm cream on Jupiter, pearl on Mercury): the middle closes into light, not a flat dark
    ud.style.background = palette[1] ?? palette[0];
    let raf = 0, alive = true, drawn = 0, erased = 0, swapped = false;
    const t0 = performance.now();
    // in: the push and the doorway light first, the strokes start a little after; out: the strokes at once
    const delay = goIn && !calm ? diveTiming.pushMs * 0.45 * SL : 0;
    let stage: 'cover' | 'hold' | 'reveal' = 'cover';
    let tHold = 0, tRev = 0;
    const frame = (now: number) => {
      if (!alive) return;
      if (stage === 'cover') {
        const tl = now - t0;
        if (lt && goIn && !calm) {
          // the doorway's painted light, on the door as the camera pushes in: opens a little, then the strokes close over it
          const k = Math.min(1, tl / ((diveTiming.pushMs + diveTiming.coverMs * 0.5) * SL));
          const f = doorNow();
          lt.style.opacity = String(Math.min(1, k * 2.2));
          lt.style.transform = `translate(${f.x - 160}px, ${f.y - 160}px) scale(${0.25 + k * k * 1.1})`;
        }
        if (!built && tl >= delay) (built = true), build(doorNow());
        const k = !built ? 0 : Math.min(1, Math.max(0, (tl - delay) / ((calm ? 200 : diveTiming.coverMs) * SL)));
        // the underpaint only at the very end (the middle closes last, it must not flood early)
        ud.style.opacity = String(calm ? k : Math.max(0, (k - 0.82) / 0.18));
        const want = calm ? 0 : Math.floor(order.length * Math.min(1, k * 1.05));
        for (; drawn < want; drawn++) dab(g, order[drawn]);
        if (k >= 1 && drawn >= order.length) {
          stage = 'hold';
          tHold = now;
          ud.style.opacity = '1';
          if (lt) lt.style.opacity = '0';
        }
      }
      if (stage === 'hold') {
        if (!swapped) (swapped = true), cb.current.onCovered();
        const dt = now - tHold;
        if (dt >= 140 && (dt >= 2600 || !cb.current.ready || cb.current.ready())) {
          stage = 'reveal';
          tRev = now;
          g.globalCompositeOperation = 'destination-out';
          g.strokeStyle = '#000';
        }
      } else if (stage === 'reveal') {
        const k = Math.min(1, (now - tRev) / ((calm ? 200 : diveTiming.revealMs) * SL));
        ud.style.opacity = String(1 - Math.min(1, k / 0.3));
        const want = calm ? 0 : Math.floor(outOrder.length * k);
        for (; erased < want; erased++) erase(g, outOrder[erased]);
        if (k >= 1) {
          alive = false;
          setPhase('idle');
          cb.current.onDone?.();
          return;
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  if (phase === 'idle') return null;
  const warm = palette[1] ?? '#fff1d0', deep = palette[3] ?? '#e9c27a';
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 50, overflow: 'hidden', pointerEvents: 'auto' }} aria-hidden data-scene-wipe="dive" data-dir={dir}>
      {/* the doorway's light: flat painted wedges and an oval round the door (no glow, no blur) */}
      <svg ref={light} width="320" height="320" viewBox="-160 -160 320 320" style={{ position: 'absolute', left: 0, top: 0, opacity: 0, transformOrigin: '160px 160px', pointerEvents: 'none' }}>
        {Array.from({ length: 9 }, (_, i) => {
          const a = (i / 9) * Math.PI * 2 + 0.2, b = a + 0.13, R = 150;
          return <path key={i} d={`M0 0 L${Math.cos(a) * R} ${Math.sin(a) * R} L${Math.cos(b) * R} ${Math.sin(b) * R} Z`} fill={warm} opacity={0.3} />;
        })}
        <ellipse cx="0" cy="6" rx="30" ry="40" fill={deep} opacity={0.6} />
        <ellipse cx="0" cy="8" rx="19" ry="27" fill={warm} opacity={0.9} />
      </svg>
      <div ref={under} style={{ position: 'absolute', inset: 0, opacity: 0 }} />
      <canvas ref={cv} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
    </div>
  );
}
/** lab ?wipeslow=N: the dive's camera stretches with the strokes (frame captures) */
export const diveSlow = () => (typeof window === 'undefined' ? 1 : Math.max(1, Number(new URLSearchParams(window.location.search).get('wipeslow')) || 1));

/**
 * the dive's hold: the next scene is on screen. In: the room's canvas exists and has had a moment to draw (rooms have no frame counter);
 * out: the plaza's NEW renderer has drawn a few frames (the sky / meadow handles, like the scene wipe)
 */
export function diveReady(dir: DiveDir, since: unknown, sceneReady: (since: unknown) => boolean): () => boolean {
  let seenAt: number | null = null;
  return () => {
    if (dir === 'out') return sceneReady(since);
    const c = typeof document === 'undefined' ? null : document.querySelector('[data-testid=oshi-room] canvas, [data-testid=interior-room] canvas');
    if (!c) return false;
    seenAt ??= performance.now();
    return performance.now() - seenAt > 450;
  };
}
