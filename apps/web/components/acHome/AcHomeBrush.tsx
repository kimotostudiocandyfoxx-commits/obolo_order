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
const DENSITY: Record<AcFxPattern, number> = { sparse: 0.5, calm: 1.4, rich: 2 };
/** client 2026-12-13 (多少賑やかでもいい、ただしカタつかない): the density follows the device — the frame time is measured while
 *  the home is shown and the effects thin out on a slow phone (down to 35%) and come back up when it keeps up */
const ADAPT = { min: 0.35, max: 1, slowMs: 24, fastMs: 18 };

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
    const base = DENSITY[pattern];
    // the live density: base × adapt (adapt 0.35…1 from the measured frame time)
    let adapt = 1;
    let raf = 0;
    let prev = 0;
    let avg = 16.7;
    const watch = (now: number) => {
      // ?acadapt=off keeps the full density (for reviewing recordings on a slow machine)
    if (new URLSearchParams(window.location.search).get('acadapt') !== 'off') raf = requestAnimationFrame(watch);
      if (prev && !document.hidden) {
        const dt = Math.min(100, now - prev);
        avg = avg * 0.95 + dt * 0.05;
        if (avg > ADAPT.slowMs) adapt = Math.max(ADAPT.min, adapt - 0.004);
        else if (avg < ADAPT.fastMs) adapt = Math.min(ADAPT.max, adapt + 0.0015);
      }
      prev = now;
    };
    // ?acadapt=off keeps the full density (for reviewing recordings on a slow machine)
    if (new URLSearchParams(window.location.search).get('acadapt') !== 'off') raf = requestAnimationFrame(watch);
    const kNow = () => base * adapt;
    const k = base;
    const at = (u: number, v: number) => onScreen(cover, stage, [u, v]);
    const timers: number[] = [];
    // one element on its own beat: `every` seconds on average (shorter with more density), a little random
    const beat = (every: number, fn: () => void, first = Math.random() * every) => {
      const go = () => {
        if (!document.hidden) fn();
        timers.push(window.setTimeout(go, ((every / kNow()) * (0.7 + Math.random() * 0.6)) * 1000));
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
    // client 2026-12-13 (月：人が浮いてる時点で魔法 — もっとキラキラ): sparkles round the members, glitter drifting down,
    // a soft light shaft sweeping down from above now and then (the white and silver temple palette)
    const figures = () => Array.from(document.querySelectorAll<HTMLElement>('[data-testid=ac-figure]')).filter((el) => el.offsetWidth > 0);
    if (fx?.sparkle) {
      // now and then a halo of light sweeps round one of the floating members
      beat(9, () => {
        const fly = figures().filter((el) => el.dataset.role === 'fly');
        const f = fly[Math.floor(Math.random() * fly.length)];
        if (f) brush.preset('divine.halo', f.offsetLeft + f.offsetWidth / 2, f.offsetTop + f.offsetHeight * 0.45, Math.max(50, f.offsetHeight * 0.6));
      }, 2.5);
    }
    if (fx?.sparkle)
      beat(0.38, () => {
        const fs = figures();
        const f = fs[Math.floor(Math.random() * fs.length)];
        if (!f) return;
        const side = Math.random() < 0.5 ? 0.12 : 0.88;
        const x = f.offsetLeft + f.offsetWidth * (side + (Math.random() - 0.5) * 0.25);
        const y = f.offsetTop + f.offsetHeight * (0.15 + Math.random() * 0.7);
        brush.preset('star.sparkle', x, y, Math.max(90, f.offsetHeight * 0.7));
      });
    if (fx?.glitter) beat(0.32, () => brush.preset('glitter.fall', W * (0.05 + Math.random() * 0.9), H * (0.02 + Math.random() * 0.3), W * 0.14));
    if (fx?.snow) beat(0.6, () => brush.preset('weather.snow', W * (0.1 + Math.random() * 0.8), -H * 0.02, W * 0.15));
    if (fx?.pools) {
      const [v0, v1] = fx.pools;
      // now and then a ring of light opens on the wet floor / water
      beat(1.6, () => {
        const [x, y] = at(0.05 + Math.random() * 0.9, v0 + Math.random() * (v1 - v0));
        brush.preset('water.ripple', x, y, W * 0.22);
      });
    }
    if (fx?.shafts) beat(11, () => brush.preset('light.ray', W * (0.2 + Math.random() * 0.6), -H * 0.02, H * 0.75), 3);
    (window as unknown as { __acFx?: () => { adapt: number; avg: number } }).__acFx = () => ({ adapt, avg });
    return () => {
      cancelAnimationFrame(raf);
      for (const t of timers) window.clearTimeout(t);
      brush.motes(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brush, key, stage.src]);
  return <BrushLayer ref={brush.ref} planet={planet} max={260} zIndex={1} />;
}
