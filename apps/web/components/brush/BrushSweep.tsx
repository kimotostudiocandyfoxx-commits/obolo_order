'use client';

/**
 * client 2026-12-13 — the brush-sweep wipe: one huge painted stroke drags across the screen from lower left to upper right,
 * covers it, and drags off. onCovered fires at the moment the screen is hidden (swap the scene there); onDone at the end.
 * Two copies of the stroke side by side make the cover solid. prefers-reduced-motion: a plain 0.4 s fade through the colour.
 *   <BrushSweep run={n} planet="mars" onCovered={swap} />   (each new `run` value plays it once)
 */
import { useEffect, useRef, useState } from 'react';
import { loadBrushAtlas } from '@/lib/brush/atlas';
import { sweepAt } from '@/lib/brush/field';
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
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, W, H);
        // the stroke is drawn huge and rotated along the diagonal; its width grows to cover as it reaches the middle
        const len = Math.hypot(W, H) * 1.6;
        const thick = (len * f.h) / f.w;
        const sy = 0.6 + 2.4 * s.cover;
        g.translate(s.x + W / 2, s.y - H / 2);
        g.rotate(ang);
        g.globalAlpha = 1;
        if (body) for (const k of [-0.33, 0, 0.33]) g.drawImage(body, -len / 2, -thick * sy * (0.5 - k), len, thick * sy);
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.55 * s.cover;
        if (edge) g.drawImage(edge, -len / 2, -thick * sy * 0.9, len, thick * 0.5);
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
