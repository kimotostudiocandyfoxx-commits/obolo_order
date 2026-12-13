'use client';

/**
 * client 2026-12-13 — the brush-sweep wipe: one huge painted stroke is dragged across the screen from lower left to upper
 * right — drawn on from its tip (client 2026-12-13 (2): never all at once), widening until it covers, then its tail lifts
 * off the same way. onCovered fires at the moment the screen is hidden (swap the scene there); onDone at the end.
 * Two copies of the stroke side by side make the cover solid. prefers-reduced-motion: a plain 0.4 s fade through the colour.
 *   <BrushSweep run={n} planet="mars" onCovered={swap} />   (each new `run` value plays it once)
 */
import { useEffect, useRef, useState } from 'react';
import { loadBrushAtlas } from '@/lib/brush/atlas';
import { sweepAt, sweepReveal } from '@/lib/brush/field';
import { brushPalette, type BrushPlanet } from '@/lib/brush/palette';
import { reducedMotion } from './BrushLayer';

export function BrushSweep({ run, planet = 'mars', ms = 1100, colour, onCovered, onDone, zIndex = 40 }: { run: number; planet?: BrushPlanet; ms?: number; colour?: string; onCovered?: () => void; onDone?: () => void; zIndex?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [fade, setFade] = useState(0);
  const cb = useRef({ onCovered, onDone });
  cb.current = { onCovered, onDone };
  const pal = brushPalette(planet);
  const ink = colour ?? pal.shade;

  useEffect(() => {
    if (!run) return;
    let raf = 0;
    let alive = true;
    if (reducedMotion()) {
      setFade(1);
      const a = setTimeout(() => (cb.current.onCovered?.(), setFade(0)), 400);
      const b = setTimeout(() => cb.current.onDone?.(), 800);
      return () => (clearTimeout(a), clearTimeout(b));
    }
    void loadBrushAtlas().then((atlas) => {
      const c = canvas.current;
      const g = c?.getContext('2d');
      const name = atlas.byKind.sweep[0] ?? atlas.byKind.bold[0];
      if (!alive || !c || !g || !name) return (cb.current.onCovered?.(), cb.current.onDone?.());
      const glow = atlas.byKind.sweep[1] ?? name;
      const body = atlas.tint(name, ink);
      const edge = atlas.tint(glow, pal.light);
      const f = atlas.manifest.frames[name];
      const r = c.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      const W = r.width;
      const H = r.height;
      const ang = -Math.atan2(H, W);
      const t0 = performance.now();
      let covered = false;
      const frame = (now: number) => {
        const t = (now - t0) / ms;
        const s = sweepAt(t, W, H);
        const v = sweepReveal(t);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, W, H);
        // the stroke lies along the diagonal through the middle; its head runs out from the lower left (drawn on), its body
        // widens to cover at the middle, then its tail lifts off towards the upper right
        const len = Math.hypot(W, H) * 1.6;
        const thick = (len * f.h) / f.w;
        const sy = 0.6 + 2.4 * s.cover;
        g.translate(W / 2, H / 2);
        g.rotate(ang);
        const run = (img: HTMLCanvasElement | null, u0: number, u1: number, y: number, hh: number, k: number) => {
          if (!img || u1 <= u0) return;
          g.globalAlpha = k;
          g.drawImage(img, u0 * img.width, 0, (u1 - u0) * img.width, img.height, -len / 2 + u0 * len, y, (u1 - u0) * len, hh);
        };
        const head = v.b < 0.999 ? Math.min(0.06, v.b - v.a) : 0;
        for (const k of [-0.33, 0, 0.33]) {
          const y = -thick * sy * (0.5 - k);
          run(body, v.a, v.b - head, y, thick * sy, 1);
          if (head) [0.7, 0.4, 0.15].forEach((a, i) => run(body, v.b - head + (i * head) / 3, v.b - head + ((i + 1) * head) / 3, y + Math.sin(now / 19 + i) * thick * 0.02, thick * sy, a));
        }
        g.globalCompositeOperation = 'lighter';
        run(edge, v.a, v.b, -thick * sy * 0.9, thick * 0.5, 0.55 * s.cover);
        g.globalCompositeOperation = 'source-over';
        if (!covered && s.covered) {
          covered = true;
          cb.current.onCovered?.();
        }
        if (t < 1) raf = requestAnimationFrame(frame);
        else {
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.clearRect(0, 0, c.width, c.height);
          cb.current.onDone?.();
        }
      };
      raf = requestAnimationFrame(frame);
    }).catch(() => (cb.current.onCovered?.(), cb.current.onDone?.()));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  return (
    <>
      <canvas ref={canvas} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex }} />
      {fade > 0 && <div aria-hidden style={{ position: 'absolute', inset: 0, background: ink, opacity: 1, transition: 'opacity 0.4s', pointerEvents: 'none', zIndex }} />}
    </>
  );
}
