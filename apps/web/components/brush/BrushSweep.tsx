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
import { drawBristled } from './bristle';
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
      const seed = Math.random();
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
        // client 2026-12-13 (3): each of the three passes has its own rounded, ragged bristle head and lifting tail
        const secs = (now - t0) / 1000;
        [-0.33, 0, 0.33].forEach((k, i) => {
          const y = -thick * sy * (0.5 - k);
          if (body) drawBristled(g, body, { x0: -len / 2, y0: y, w: len, h: thick * sy, upright: false, flip: false, a: v.a, b: v.b, moving: v.b < 0.999, seed: seed + i * 0.29, t: secs, alpha: 1 });
        });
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
