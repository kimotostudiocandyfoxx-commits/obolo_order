'use client';

/**
 * client 2026-12-13 — a painted rim light along a cut-out (a figure, a UFO, the pouch): a few tinted rim strokes laid along its
 * lit edge, added with 'screen', so the cut-out sits in the painting's light instead of on top of it. Wrap the cut-out:
 *   <RimStroke side="right" planet="mars"><img … /></RimStroke>
 * The strokes are drawn once into a small canvas (no animation, no filter).
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { loadBrushAtlas } from '@/lib/brush/atlas';
import { brushPalette, type BrushPlanet } from '@/lib/brush/palette';

export function RimStroke({ children, side = 'right', planet = 'mars', colour, strength = 0.8 }: { children: ReactNode; side?: 'left' | 'right'; planet?: BrushPlanet; colour?: string; strength?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tint = colour ?? brushPalette(planet).glow;
  useEffect(() => {
    let alive = true;
    void loadBrushAtlas()
      .then((a) => {
        const c = canvas.current;
        const g = c?.getContext('2d');
        if (!alive || !c || !g) return;
        const r = c.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        c.width = Math.max(1, Math.round(r.width * dpr));
        c.height = Math.max(1, Math.round(r.height * dpr));
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const rims = a.byKind.rim.length ? a.byKind.rim : a.byKind.thin;
        const dir = side === 'right' ? 1 : -1;
        // three arcs down the lit side: shoulder, flank, lower edge — shorter and fainter as they go down
        [0.18, 0.45, 0.72].forEach((yy, i) => {
          const name = rims[i % rims.length];
          const img = name ? a.tint(name, tint) : null;
          const f = name ? a.manifest.frames[name] : null;
          if (!img || !f) return;
          const w = r.width * (0.5 - i * 0.1);
          const h = (w * f.h) / f.w;
          g.save();
          g.globalAlpha = strength * (1 - i * 0.25);
          g.translate(r.width * (side === 'right' ? 0.78 : 0.22), r.height * yy);
          g.rotate(dir * (Math.PI / 2.4));
          g.scale(dir, 1);
          g.drawImage(img, -w / 2, -h / 2, w, h);
          g.restore();
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [side, tint, strength]);
  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      {children}
      <canvas ref={canvas} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', mixBlendMode: 'screen' }} />
    </div>
  );
}
