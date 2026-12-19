'use client';

import { useEffect, useRef, useState } from 'react';
import { DAY_WASH } from './exitFx';
import { dab, erase, hexToHsl, hsl, type Stroke } from './SceneWipe';

/**
 * The WINDOW HAND-OFF (?exitfx=new, owner 12/19): leaving a room through its top-floor window. The room's cinematic ends on the painted
 * daylight (DAY_WASH); this starts on the very same paint, so the cut is invisible. Paper-brush strokes gather at the screen EDGES only (a
 * painted frame, never a full ink wipe) while the plaza mounts under the daylight with its camera up at the tree's crown (MeadowCanvas
 * view.dive(..., 'crown')); when the plaza has drawn, the daylight thins away and the camera comes down in a short flourish to the door,
 * the edge strokes lifting off from the inside out.
 * Cheap: one 2D canvas, ~120-220 strokes drawn once, dpr <= 1.5. Reduced motion: the daylight cross fades, no strokes.
 */
export const handoffTiming = { edgeMs: 300, revealMs: 760 } as const;

/** strokes in a band along the four edges, laid along the edge (paper torn round a frame), t = paint order, out = lift order (inside first) */
export function edgeStrokes(W: number, H: number, colors: string[], seed: number): (Stroke & { d: number })[] {
  let s = (seed * 2654435761) >>> 0;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const m = Math.min(W, H), B = m * 0.17, P = 2 * (W + H);
  const N = Math.round(Math.max(120, Math.min(220, P / 14)));
  const base = colors.map(hexToHsl);
  const out: (Stroke & { d: number })[] = [];
  for (let i = 0; i < N; i++) {
    // a place on the perimeter and a depth into the band (more near the edge: d^1.6)
    const u = r() * P, d = Math.pow(r(), 1.6) * B;
    let x: number, y: number, tx: number, ty: number, nx: number, ny: number;
    if (u < W) (x = u), (y = d), (tx = 1), (ty = 0), (nx = 0), (ny = 1);
    else if (u < W + H) (x = W - d), (y = u - W), (tx = 0), (ty = 1), (nx = -1), (ny = 0);
    else if (u < 2 * W + H) (x = u - W - H), (y = H - d), (tx = -1), (ty = 0), (nx = 0), (ny = -1);
    else (x = d), (y = u - 2 * W - H), (tx = 0), (ty = -1), (nx = 1), (ny = 0);
    const L = m * (0.12 + r() * 0.1), w = m * (0.035 + r() * 0.03) * (1.15 - (d / B) * 0.5);
    const bend = (r() - 0.5) * 0.5, inward = (r() - 0.3) * 0.18;
    const pts: [number, number][] = [];
    for (let k = 0; k <= 5; k++) {
      const q = k / 5 - 0.5;
      pts.push([x + tx * L * q + nx * (L * inward * q + L * bend * q * q), y + ty * L * q + ny * (L * inward * q + L * bend * q * q)]);
    }
    const [h0, s0, l0] = base[Math.floor(r() * base.length)];
    const jh = h0 + (r() - 0.5) * 10, js = s0 + (r() - 0.5) * 0.1, jl = l0 + (r() - 0.5) * 0.1;
    const bristles = Array.from({ length: 5 }, () => hsl(jh + (r() - 0.5) * 6, js + (r() - 0.5) * 0.08, jl + (r() - 0.5) * 0.1));
    out.push({ pts, w, col: hsl(jh, js, jl), bristles, t: r(), out: 1 - d / B + (r() - 0.5) * 0.15, d });
  }
  return out;
}

export function WindowHandoff({ run, onCovered, ready, onDone, palette }: { run: number; onCovered: () => void; ready?: () => boolean; onDone?: () => void; palette: string[] }) {
  const [phase, setPhase] = useState<'idle' | 'on'>('idle');
  const cv = useRef<HTMLCanvasElement>(null);
  const day = useRef<HTMLDivElement>(null);
  const cb = useRef({ onCovered, ready, onDone });
  cb.current = { onCovered, ready, onDone };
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
    const W = window.innerWidth, H = window.innerHeight;
    const cvs = cv.current!, dy = day.current!;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(1.4e6 / (W * H)));
    cvs.width = Math.round(W * dpr);
    cvs.height = Math.round(H * dpr);
    const g = cvs.getContext('2d')!;
    g.scale(dpr, dpr);
    // the light paper colours of the planet (cream / pearl first) with the daylight's sky blue
    const cols = [palette[1], palette[5] ?? palette[1], palette[3] ?? palette[0], '#cfe2f6', '#fde6c8'];
    const strokes = calm ? [] : edgeStrokes(W, H, cols, run + 11);
    const order = [...strokes].sort((a, b) => a.t - b.t), outOrder = [...strokes].sort((a, b) => a.out - b.out);
    let raf = 0, alive = true, drawn = 0, erased = 0, swapped = false, stage: 'edge' | 'reveal' = 'edge', tRev = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      if (!alive) return;
      if (!swapped) (swapped = true), cb.current.onCovered();
      if (stage === 'edge') {
        const k = Math.min(1, (now - t0) / (handoffTiming.edgeMs * SL));
        const want = Math.floor(order.length * k);
        for (; drawn < want; drawn++) dab(g, order[drawn]);
        const dt = now - t0;
        if (k >= 1 && (dt >= 2600 || !cb.current.ready || cb.current.ready())) {
          for (; drawn < order.length; drawn++) dab(g, order[drawn]);
          stage = 'reveal';
          tRev = now;
          g.globalCompositeOperation = 'destination-out';
          g.strokeStyle = '#000';
        }
      } else {
        const k = Math.min(1, (now - tRev) / ((calm ? 260 : handoffTiming.revealMs) * SL));
        // the daylight thins first (the camera's descent shows), the frame of strokes lifts a little behind it
        const e = Math.min(1, k / 0.7);
        dy.style.opacity = String(1 - e * e * (3 - 2 * e));
        const want = Math.floor(outOrder.length * Math.max(0, (k - 0.15) / 0.85));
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
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 50, overflow: 'hidden', pointerEvents: 'auto' }} aria-hidden data-scene-wipe="window">
      <div ref={day} style={{ position: 'absolute', inset: 0, background: DAY_WASH }} />
      <canvas ref={cv} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
    </div>
  );
}
