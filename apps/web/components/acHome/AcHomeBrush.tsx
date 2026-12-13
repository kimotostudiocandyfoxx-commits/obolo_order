'use client';

/**
 * Client 2026-12-13 (ホームの動く部分も筆のエフェクトで、ホーム自体にも芸術的なエフェクトをちらほら): the home's moving
 * elements drawn in the brush touch over the painting (one BrushLayer per home, the planet's palette, under the figures and
 * every bar): falling-water strokes and spray down the painted falls, flame licks and embers on the lamps, slow cloud
 * wisps and star sparkles in the sky band, now and then a slow light-stroke arc across the sky, and the drifting motes.
 * Each element repeats on its own rhythm (a little random, never all at once); a hidden tab skips its beats; reduced
 * motion: nothing moves (the brush field draws no emitters and the scheduler does not start).
 *
 * Density (client: 美しく、うるさくない) is a pattern: 'calm' (the chosen default) or 'rich' / 'sparse' for the review
 * (`?acfx=rich|sparse|off`).
 */
import { useEffect } from 'react';
import { BrushLayer, useBrush } from '@/components/brush';
import type { BrushPlanet } from '@/lib/brush/palette';
import type { AcStage } from '@/lib/acHome/stages';
import { onScreen, type AcCover } from '@/lib/acHome/layout';

export type AcFxPattern = 'calm' | 'rich' | 'sparse';
const DENSITY: Record<AcFxPattern, number> = { sparse: 0.5, calm: 1, rich: 1.8 };

export function AcHomeBrush({ stage, cover, W, H, planet }: { stage: AcStage; cover: AcCover; W: number; H: number; planet: BrushPlanet }) {
  const brush = useBrush();
  const fx = stage.fx;
  const motes = stage.motes;
  const key = `${W}x${H}:${cover.x.toFixed(1)},${cover.y.toFixed(1)},${cover.s.toFixed(4)}`;
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const q = new URLSearchParams(window.location.search).get('acfx');
    if (q === 'off') return;
    const pattern: AcFxPattern = q === 'rich' || q === 'sparse' ? q : 'calm';
    const k = DENSITY[pattern];
    const at = (u: number, v: number) => onScreen(cover, stage, [u, v]);
    const timers: number[] = [];
    // one element on its own beat: `every` seconds on average (shorter with more density), a little random
    const beat = (every: number, fn: () => void, first = Math.random() * every) => {
      const go = () => {
        if (!document.hidden) fn();
        timers.push(window.setTimeout(go, ((every / k) * (0.7 + Math.random() * 0.6)) * 1000));
      };
      timers.push(window.setTimeout(go, first * 1000));
    };
    const scale = cover.s * stage.ih; // px per one painting height
    if (motes) timers.push(window.setTimeout(() => brush.motes({ dir: motes.dir, rate: motes.rate * k, speed: motes.speed }), 600));
    for (const [u, v0, v1] of fx?.falls ?? []) {
      const [x, y0] = at(u, v0);
      const len = (v1 - v0) * scale;
      beat(0.45, () => brush.preset('water.fall', x, y0, len));
    }
    for (const [u, v] of fx?.flames ?? []) {
      const [x, y] = at(u, v);
      beat(0.6, () => brush.preset('fire.flame', x, y, Math.max(10, scale * 0.02)));
    }
    if (fx?.sky) {
      const [v0, v1] = fx.sky;
      const sky = () => {
        const [x, y] = at(Math.random(), v0 + Math.random() * (v1 - v0));
        return [x, y] as const;
      };
      beat(7, () => {
        const [x, y] = sky();
        brush.preset('sky.cloud', x - W * 0.25, y, W * 0.5);
      }, 1.5);
      beat(1.4, () => {
        const [x, y] = sky();
        brush.preset('star.sparkle', x, y, W * 0.35);
      });
      if (fx.arcs)
        // now and then a slow light stroke arcs across the sky (a brush dragged through the air)
        beat(14, () => {
          const [x1, y1] = at(0.05 + Math.random() * 0.2, v0 + (v1 - v0) * (0.35 + Math.random() * 0.4));
          brush.preset('light.arc', x1, y1, W * (0.45 + Math.random() * 0.25));
        }, 4);
    }
    return () => {
      for (const t of timers) window.clearTimeout(t);
      brush.motes(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brush, key, stage.src]);
  return <BrushLayer ref={brush.ref} planet={planet} max={160} zIndex={1} />;
}
