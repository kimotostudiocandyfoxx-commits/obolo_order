'use client';

import { useEffect, useRef } from 'react';
import { dab, erase, makeStrokes, type Stroke } from '@/components/transition/SceneWipe';
import { DIVE } from '@/lib/showtime/dive';

/**
 * The painted strokes of the cinematic Showtime entry / exit (lib/showtime/dive.ts): the shared Van Gogh dabs (SceneWipe's makeStrokes / dab /
 * erase), but only a vignette of them: they sweep in from the edges toward the middle (the edges fully painted, the middle mostly open so
 * the camera move stays visible), hold while the scenes hand over, then peel off. One 2D canvas, each dab drawn once; no glow.
 * phase: 'in' paints, 'out' peels, 'idle' clears. Palette: the planet's (Jupiter warm pastel, Mercury mint / pearl / coral).
 */
/** at most this much painting per frame (ms) */
const BUDGET_MS = 4;
export const DIVE_PALETTES: Record<string, string[]> = {
  jupiter: ['#f3d6a6', '#fbeed6', '#e9b7c4', '#cfe2ad', '#f6c9a2', '#d9c6ee'],
  mercury: ['#bfeadf', '#f7f0e6', '#f3b8ad', '#d6eaf6', '#e6d4f0', '#f6dcc6'],
};

export function DiveStrokes({ phase, run, palette, slow = 1 }: { phase: 'in' | 'out' | 'idle'; run: number; palette: string[]; slow?: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const st = useRef<{ strokes: Stroke[]; drawn: Stroke[]; g: CanvasRenderingContext2D | null; W: number; H: number }>({ strokes: [], drawn: [], g: null, W: 0, H: 0 });

  // a fresh set for every run: the vignette selection, ordered from the edges inward
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const W = window.innerWidth, H = window.innerHeight;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(1.0e6 / (W * H)));
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    let s = (run * 2654435761 + 7) >>> 0;
    const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    // 0 in the middle, 1 in the corners (an oval vignette): the middle stays open so the camera move reads, the corners fill
    const edgeOf = (x: number, y: number) => Math.min(1, Math.hypot((x / W - 0.5) * 2, (y / H - 0.5) * 2) / Math.SQRT2);
    const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const all = makeStrokes(W, H, palette, run + 3);
    const pick = all.filter((k) => r() < 0.03 + 0.95 * sm(0.42, 0.92, edgeOf(k.pts[0][0], k.pts[0][1])));
    pick.forEach((k) => (k.t = 1 - edgeOf(k.pts[0][0], k.pts[0][1]) + r() * 0.25));
    pick.sort((a, b) => a.t - b.t);
    st.current = { strokes: pick, drawn: [], g, W, H };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  useEffect(() => {
    const S = st.current;
    if (!S.g) return;
    let raf = 0, alive = true;
    const t0 = performance.now();
    if (phase === 'in') {
      const tick = (now: number) => {
        if (!alive) return;
        const k = Math.min(1, (now - t0) / (DIVE.strokesIn * slow));
        const want = Math.floor(S.strokes.length * (1 - Math.pow(1 - k, 2)));
        // (R132 perf: a time budget per frame, so painting never makes a long frame; what is left goes on the next frames)
        const f0 = performance.now();
        while (S.drawn.length < want && performance.now() - f0 < BUDGET_MS) {
          const d = S.strokes[S.drawn.length];
          dab(S.g!, d);
          S.drawn.push(d);
        }
        if (k < 1 || S.drawn.length < want) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } else if (phase === 'out') {
      const order = [...S.drawn].sort(() => 0.5 - Math.random());
      S.g.globalCompositeOperation = 'destination-out';
      S.g.strokeStyle = '#000';
      let gone = 0;
      const tick = (now: number) => {
        if (!alive) return;
        const k = Math.min(1, (now - t0) / (DIVE.strokesOut * slow));
        const want = Math.floor(order.length * k);
        const f0 = performance.now();
        for (; gone < want && performance.now() - f0 < BUDGET_MS; gone++) erase(S.g!, order[gone]);
        if (k < 1 || gone < order.length) raf = requestAnimationFrame(tick);
        else ((S.g!.globalCompositeOperation = 'source-over'), S.g!.clearRect(0, 0, S.W, S.H), (S.drawn = []));
      };
      raf = requestAnimationFrame(tick);
    } else {
      S.g.clearRect(0, 0, S.W, S.H);
      S.drawn = [];
    }
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      if (S.g) S.g.globalCompositeOperation = 'source-over';
    };
  }, [phase, slow]);

  return <canvas ref={cv} aria-hidden data-testid="dive-strokes" data-phase={phase} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 40 }} />;
}
