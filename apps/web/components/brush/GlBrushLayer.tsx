'use client';

/**
 * A living-painting layer (client 2026-12-13): dab layers (lib/brush/gl/dabs.ts) drawn over a still with the WebGL2
 * brush renderer — thousands of painted dabs, all motion on the GPU. The canvas covers its box the way the still does
 * (object-fit: cover of a 1024×1536 stage), so dabs placed in the still's pixels land on the painting.
 * Without WebGL2 it falls back to canvas2D with at most `fallbackMax` dabs. Reduced motion: one still frame.
 * Hidden tab: stopped. `adaptive`: draws fewer dabs while frames run long, more again when there is room.
 */
import { useEffect, useRef } from 'react';
import { loadBrushAtlas } from '@/lib/brush/atlas';
import { CanvasDabs } from '@/lib/brush/gl/canvasDabs';
import { coverFit, nextLod, shuffled, type DabLayer, type DabLook } from '@/lib/brush/gl/dabs';
import { GlBrush, type GlBrushStats } from '@/lib/brush/gl/glBrush';
import { reducedMotion } from './BrushLayer';
import { screenCovered } from '@/lib/brush/covered';

export interface GlBrushLayerProps {
  layers: DabLayer[];
  looks?: Record<string, DabLook>;
  stageW?: number;
  stageH?: number;
  /** canvas pixels per CSS pixel at most (default 1.5) */
  dprCap?: number;
  /** adaptive density (default on) */
  adaptive?: boolean;
  /** force the canvas2D path (the benchmark) */
  mode?: 'auto' | 'canvas';
  fallbackMax?: number;
  timeScale?: number;
  className?: string;
  style?: React.CSSProperties;
  onStats?: (s: GlBrushStats & { mode: 'gl' | 'canvas'; fps: number }) => void;
  /** where the stage sits in the box (CSS px: scale and top-left), when it is not centred (a home's focus); default centred cover */
  cover?: { s: number; x: number; y: number } | null;
  /**
   * client 2026-12-14 (水星が重い): stop drawing while something opaque covers the whole screen over this layer (a show,
   * a full-screen card): checked twice a second, drawing again the moment it is uncovered.
   */
  pauseCovered?: boolean;
}

export function GlBrushLayer({ layers, looks, stageW = 1024, stageH = 1536, dprCap = 1.5, adaptive = true, mode = 'auto', fallbackMax = 600, timeScale = 1, className, style, onStats, cover, pauseCovered = false }: GlBrushLayerProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const statsCb = useRef(onStats);
  statsCb.current = onStats;
  const coverRef = useRef(cover);
  coverRef.current = cover;
  const refit = useRef<() => void>(() => {});
  useEffect(() => refit.current(), [cover?.s, cover?.x, cover?.y]);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    let dead = false;
    let raf = 0;
    let nap = 0;
    let ro: ResizeObserver | null = null;
    let r: GlBrush | CanvasDabs | null = null;
    const still = reducedMotion();

    const start = async () => {
      const atlas = await loadBrushAtlas();
      if (dead) return;
      const useGl = mode !== 'canvas' && GlBrush.supported();
      if (useGl) {
        const g = new GlBrush(c, { frames: atlas.manifest.frames, sheets: atlas.manifest.sheets }, atlas.sheets);
        g.setLayers(layers, looks);
        r = g;
      } else {
        const total = layers.reduce((n, l) => n + l.dabs.length, 0);
        const keep = mode === 'canvas' ? 1 : Math.min(1, fallbackMax / Math.max(1, total));
        const cv = new CanvasDabs(c, atlas);
        cv.setLayers(layers.map((l, i) => ({ ...l, dabs: shuffled(l.dabs, 7 + i * 131).slice(0, Math.ceil(l.dabs.length * keep)) })), looks);
        r = cv;
      }
      const fit = () => {
        const b = c.getBoundingClientRect();
        const dpr = Math.min(dprCap, window.devicePixelRatio || 1);
        const cv = coverRef.current;
        r?.resize(b.width, b.height, dpr, cv ? { s: cv.s, ox: cv.x, oy: cv.y } : coverFit(b.width, b.height, stageW, stageH));
      };
      fit();
      refit.current = fit;
      ro = new ResizeObserver(fit);
      ro.observe(c);

      const t0 = performance.now();
      let last = t0;
      let ema = 1000 / 60;
      let frames = 0;
      let fpsT = t0;
      let fps = 0;
      const frame = (now: number) => {
        if (dead || !r) return;
        if (pauseCovered && screenCovered(c)) {
          // under a full-screen cover: no drawing, a look again in half a second
          nap = window.setTimeout(() => {
            if (!dead && !document.hidden) raf = requestAnimationFrame(frame);
          }, 500);
          last = performance.now();
          return;
        }
        const dt = now - last;
        last = now;
        if (dt < 250) ema = ema * 0.9 + dt * 0.1;
        if (adaptive && !still && now - t0 > 1500) r.lod = nextLod(r.lod, ema);
        const t = still ? 8 : ((now - t0) / 1000) * timeScale;
        const drawn = r.render(t);
        frames++;
        if (now - fpsT >= 1000) {
          fps = (frames * 1000) / (now - fpsT);
          frames = 0;
          fpsT = now;
          const s = r instanceof GlBrush ? r.stats : { layers: layers.length, dabs: layers.reduce((n, l) => n + l.dabs.length, 0), drawn: typeof drawn === 'number' ? drawn : 0, lod: r.lod, cached: 0 };
          statsCb.current?.({ ...s, mode: r instanceof GlBrush ? 'gl' : 'canvas', fps });
        }
        if (!still && !document.hidden) raf = requestAnimationFrame(frame);
      };
      const wake = () => {
        if (!document.hidden && !still && !dead) {
          cancelAnimationFrame(raf);
          last = performance.now();
          raf = requestAnimationFrame(frame);
        }
      };
      document.addEventListener('visibilitychange', wake);
      c.addEventListener('webglcontextlost', (e) => (e.preventDefault(), cancelAnimationFrame(raf)));
      raf = requestAnimationFrame(frame);
      cleanup.push(() => document.removeEventListener('visibilitychange', wake));
    };
    const cleanup: (() => void)[] = [];
    start().catch(() => {});
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      clearTimeout(nap);
      ro?.disconnect();
      cleanup.forEach((f) => f());
      if (r instanceof GlBrush) r.dispose();
    };
  }, [layers, looks, stageW, stageH, dprCap, adaptive, mode, fallbackMax, timeScale, pauseCovered]);

  return <canvas ref={ref} aria-hidden className={className} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', ...style }} />;
}
