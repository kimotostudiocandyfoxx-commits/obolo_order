'use client';

/**
 * client 2026-12-13 — the brush effects' one canvas: painted strokes, motes, glitter and ink blooms (lib/brush/field.ts)
 * drawn from the tinted white sprites (lib/brush/atlas.ts). Put it over a scene (pointer-events: none) and drive it through
 * its handle or useBrush():
 *   const brush = useBrush();  <BrushLayer ref={brush.ref} planet="mars" />
 *   brush.bloom(x, y); brush.glitter(x, y); brush.trail(x, y) every frame; brush.motes({ dir, rate }); brush.streaks(...)
 *   brush.preset('magic.cast', x, y) — the three moods: mystic.aura / mystic.veil, magic.cast / magic.trail, divine.descend / divine.halo
 *   brush.stroke(x1, y1, x2, y2) — one long stroke drawn on from its tip
 * client 2026-12-13 (2): long strokes are drawn on from one end (a moving soft edge that shimmers like bristles, the tail
 * lifting off after), rings are traced round, and big effects unfold part by part — all by cropping and clipping the
 * same tinted sprite, no per-frame filter.
 * The loop sleeps when nothing is on it. The pixel ratio is capped at 2. prefers-reduced-motion: no motes, streaks or trails,
 * and bursts are a still fade.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { loadBrushAtlas, type BrushAtlas } from '@/lib/brush/atlas';
import type { BrushKind } from '@/lib/brush/atlas';
import { drawBristled, drawTraced } from './bristle';
import { arcAngle, BrushField, particleAlpha, revealWindow, type BrushParticle, type BrushPreset, type InkColour, type InkOpts, type MotesOpts, type StreaksOpts } from '@/lib/brush/field';
import { brushPalette, type BrushPlanet } from '@/lib/brush/palette';
import { spriteScale } from '@/lib/brush/paintover';

export interface BrushHandle {
  trail: (x: number, y: number, colour?: string) => void;
  trailBreak: () => void;
  glitter: (x: number, y: number, n?: number) => void;
  bloom: (x: number, y: number, size?: number, colour?: string) => void;
  motes: (o: MotesOpts | null) => void;
  streaks: (o: StreaksOpts | null) => void;
  /** a mood preset: 'mystic.aura' | 'mystic.veil' | 'magic.cast' | 'magic.trail' | 'divine.descend' | 'divine.halo' */
  preset: (name: BrushPreset, x: number, y: number, size?: number, colour?: InkColour, opts?: InkOpts) => void;
  stroke: (x1: number, y1: number, x2: number, y2: number, o?: { colour?: string; width?: number; seconds?: number; kind?: BrushKind; glints?: boolean }) => void;
}

/** one sprite, drawn whole, drawn on along its long axis, or traced round its centre (the transform is already set).
 *  client 2026-12-13 (3): the moving head is a rounded, ragged bristle front, never a straight cut (bristle.ts) */
function drawPart(g: CanvasRenderingContext2D, img: HTMLCanvasElement, p: BrushParticle, alpha: number, x0: number, y0: number, w: number, h: number) {
  const win = revealWindow(p);
  const arc = arcAngle(p);
  const seed = p.seed ?? ((p.x * 0.013 + p.y * 0.007) % 1);
  if (!win && arc === null) {
    g.globalAlpha = alpha;
    g.drawImage(img, x0, y0, w, h);
    return;
  }
  if (arc !== null) return drawTraced(g, img, x0, y0, w, h, p.arcStart, arc, seed, p.age, alpha);
  if (!win) return;
  // drawn on along the long axis: u runs 0 → 1 from the end the brush started at
  const upright = img.height > img.width;
  drawBristled(g, img, { x0, y0, w, h, upright, flip: upright ? p.revealFrom === 0 : p.revealFrom === 1, a: win.a, b: win.b, moving: win.edge, seed, t: p.age, alpha });
}

export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const BrushLayer = forwardRef<BrushHandle, { planet?: BrushPlanet; max?: number; className?: string; style?: React.CSSProperties; zIndex?: number; /** slow motion for the lab (1: real time) */ timeScale?: number; /** the canvas's pixel-ratio cap (default 2; the homes' small ink layers use less) */ dprCap?: number; /** at most this many redraws a second (default: every frame; a function: read each frame) */ fps?: number | (() => number) }>(function BrushLayer(
  { planet = 'mars', max, className, style, zIndex = 5, timeScale = 1, dprCap = 2, fps = 0 },
  ref,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useMemo(() => new BrushField(brushPalette(planet), { max }), [planet, max]);
  const atlas = useRef<BrushAtlas | null>(null);
  const raf = useRef(0);
  const last = useRef(0);

  const draw = useCallback(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    const a = atlas.current;
    if (!c || !g || !a) return;
    // client 2026-12-13 (「カタカタ」): the canvas's own pixels per CSS pixel (its size was rounded), so sprites land
    // where the field puts them; smooth sub-pixel sampling
    const dpr = field.w > 0 ? c.width / field.w : Math.min(2, window.devicePixelRatio || 1);
    const dpy = field.h > 0 ? c.height / field.h : dpr;
    g.setTransform(dpr, 0, 0, dpy, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.clearRect(0, 0, field.w, field.h);
    for (const p of field.particles) {
      const img = a.tint(p.frame, p.colour);
      const f = a.manifest.frames[p.frame];
      if (!img || !f) continue;
      const alpha = particleAlpha(p);
      if (alpha <= 0.01) continue;
      // client 2026-12-13 (4): uniform scale only, capped so a sprite stays crisp (never stretched, never blown up)
      const sc = spriteScale(p.size, f.w, dpr);
      const w = f.w * sc;
      const h = f.h * sc;
      g.globalCompositeOperation = p.comp;
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      drawPart(g, img, p, alpha, -w * (0.5 + p.anchor * 0.5), -h / 2, w, h);
      g.setTransform(dpr, 0, 0, dpy, 0, 0);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }, [field]);

  const tick = useCallback(
    (now: number) => {
      // the homes' many small ink layers redraw at a lower rate (each redraw is a canvas the page has to composite again)
      const cap = typeof fps === 'function' ? fps() : fps;
      if (cap && last.current && now - last.current < 1000 / cap - 2) {
        raf.current = requestAnimationFrame(tick);
        return;
      }
      // (capped: after a stall or a hidden tab the effects carry on from where they were — never a leap)
      const dt = last.current ? (Math.min(50, now - last.current) / 1000) * timeScale : 0;
      last.current = now;
      field.step(dt);
      draw();
      if (field.busy) raf.current = requestAnimationFrame(tick);
      else {
        raf.current = 0;
        last.current = 0;
      }
    },
    [field, draw, timeScale, fps],
  );

  const wake = useCallback(() => {
    if (!raf.current && atlas.current) raf.current = requestAnimationFrame(tick);
  }, [tick]);

  useEffect(() => {
    field.reduced = reducedMotion();
    let alive = true;
    void loadBrushAtlas()
      .then((a) => {
        if (!alive) return;
        atlas.current = a;
        field.setFrames(a.byKind);
        wake();
      })
      .catch(() => undefined);
    const fit = () => {
      const c = canvas.current;
      if (!c) return;
      const r = c.getBoundingClientRect();
      const dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      c.width = Math.max(1, Math.round(r.width * dpr));
      c.height = Math.max(1, Math.round(r.height * dpr));
      field.resize(r.width, r.height);
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    if (canvas.current) ro?.observe(canvas.current);
    return () => {
      alive = false;
      ro?.disconnect();
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [field, wake, dprCap]);

  useImperativeHandle(
    ref,
    () => ({
      trail: (x, y, colour) => (field.trail(x, y, colour), wake()),
      trailBreak: () => field.trailBreak(),
      glitter: (x, y, n) => (field.glitter(x, y, n), wake()),
      bloom: (x, y, size, colour) => (field.bloom(x, y, size, colour), wake()),
      motes: (o) => (field.motes(o), wake()),
      streaks: (o) => (field.streaks(o), wake()),
      preset: (name, x, y, size, colour, opts) => (field.preset(name, x, y, size, colour, opts), wake()),
      stroke: (x1, y1, x2, y2, o) => (field.stroke(x1, y1, x2, y2, o), wake()),
    }),
    [field, wake],
  );

  return <canvas ref={canvas} aria-hidden className={className} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex, ...style }} />;
});

/** a handle to call from event handlers; every call is a no-op until the layer is mounted */
export function useBrush() {
  const ref = useRef<BrushHandle>(null);
  return useMemo(
    () => ({
      ref,
      trail: (x: number, y: number, colour?: string) => ref.current?.trail(x, y, colour),
      trailBreak: () => ref.current?.trailBreak(),
      glitter: (x: number, y: number, n?: number) => ref.current?.glitter(x, y, n),
      bloom: (x: number, y: number, size?: number, colour?: string) => ref.current?.bloom(x, y, size, colour),
      motes: (o: MotesOpts | null) => ref.current?.motes(o),
      streaks: (o: StreaksOpts | null) => ref.current?.streaks(o),
      preset: (name: BrushPreset, x: number, y: number, size?: number, colour?: InkColour, opts?: InkOpts) => ref.current?.preset(name, x, y, size, colour, opts),
      stroke: (x1: number, y1: number, x2: number, y2: number, o?: Parameters<BrushHandle['stroke']>[4]) => ref.current?.stroke(x1, y1, x2, y2, o),
    }),
    [],
  );
}
