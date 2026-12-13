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
import { arcAngle, BrushField, particleAlpha, revealWindow, type BrushParticle, type BrushPreset, type MotesOpts, type StreaksOpts } from '@/lib/brush/field';
import { brushPalette, type BrushPlanet } from '@/lib/brush/palette';

export interface BrushHandle {
  trail: (x: number, y: number, colour?: string) => void;
  trailBreak: () => void;
  glitter: (x: number, y: number, n?: number) => void;
  bloom: (x: number, y: number, size?: number, colour?: string) => void;
  motes: (o: MotesOpts | null) => void;
  streaks: (o: StreaksOpts | null) => void;
  /** a mood preset: 'mystic.aura' | 'mystic.veil' | 'magic.cast' | 'magic.trail' | 'divine.descend' | 'divine.halo' */
  preset: (name: BrushPreset, x: number, y: number, size?: number) => void;
  stroke: (x1: number, y1: number, x2: number, y2: number, o?: { colour?: string; width?: number; seconds?: number; kind?: BrushKind; glints?: boolean }) => void;
}

/** the soft head of a drawn-on stroke: this share of its length, in slices getting fainter */
const EDGE = 0.07;
const EDGE_SLICES = [0.75, 0.45, 0.2];

/** one sprite, drawn whole, drawn on along its long axis, or traced round its centre (the transform is already set) */
function drawPart(g: CanvasRenderingContext2D, img: HTMLCanvasElement, p: BrushParticle, alpha: number, x0: number, y0: number, w: number, h: number) {
  const win = revealWindow(p);
  const arc = arcAngle(p);
  if (!win && arc === null) {
    g.globalAlpha = alpha;
    g.drawImage(img, x0, y0, w, h);
    return;
  }
  if (arc !== null) {
    // a ring traced round: the drawn part is a pie slice from arcStart, with a fainter slice at the brush's head
    const R = Math.hypot(w, h);
    const head = Math.min(0.22, arc);
    const wedge = (from: number, to: number, k: number) => {
      if (to <= from) return;
      g.save();
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, R, p.arcStart + from, p.arcStart + to);
      g.closePath();
      g.clip();
      g.globalAlpha = alpha * k;
      g.drawImage(img, x0, y0, w, h);
      g.restore();
    };
    const done = arc >= Math.PI * 2 - 0.001;
    wedge(0, done ? arc : arc - head, 1);
    if (!done) wedge(arc - head, arc, 0.45 * (0.8 + 0.2 * Math.sin(p.age * 38)));
    return;
  }
  if (!win) return;
  // drawn on along the long axis: u runs 0 → 1 from the end the brush started at
  const upright = img.height > img.width;
  const len = upright ? h : w;
  const src = upright ? img.height : img.width;
  const seg = (u0: number, u1: number, k: number, jitter = 0) => {
    if (u1 <= u0) return;
    // the sprite's own coordinate (0 → 1 along its axis) for this run of the stroke
    const flip = upright ? p.revealFrom === 0 : p.revealFrom === 1;
    const s0 = flip ? 1 - u1 : u0;
    const s1 = flip ? 1 - u0 : u1;
    g.globalAlpha = alpha * k;
    if (upright) g.drawImage(img, 0, s0 * src, img.width, (s1 - s0) * src, x0 + jitter, y0 + s0 * len, w, (s1 - s0) * len);
    else g.drawImage(img, s0 * src, 0, (s1 - s0) * src, img.height, x0 + s0 * len, y0 + jitter, (s1 - s0) * len, h);
  };
  if (!win.edge) return seg(win.a, win.b, 1);
  const e = Math.min(EDGE, win.b - win.a);
  seg(win.a, win.b - e, 1);
  // the head: fainter slices, flickering and a little out of line like the bristles of a dragged brush
  const step = e / EDGE_SLICES.length;
  EDGE_SLICES.forEach((k, i) => {
    const shimmer = 0.75 + 0.25 * Math.sin(p.age * 41 + i * 2.1 + p.x * 0.05);
    seg(win.b - e + i * step, win.b - e + (i + 1) * step, k * shimmer, Math.sin(p.age * 53 + i) * (upright ? w : h) * 0.012);
  });
}

export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const BrushLayer = forwardRef<BrushHandle, { planet?: BrushPlanet; max?: number; className?: string; style?: React.CSSProperties; zIndex?: number }>(function BrushLayer(
  { planet = 'mars', max, className, style, zIndex = 5 },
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
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, field.w, field.h);
    for (const p of field.particles) {
      const img = a.tint(p.frame, p.colour);
      const f = a.manifest.frames[p.frame];
      if (!img || !f) continue;
      const alpha = particleAlpha(p);
      if (alpha <= 0.01) continue;
      const sc = p.size / f.w;
      const w = f.w * sc * p.stretch;
      const h = f.h * sc;
      g.globalCompositeOperation = p.comp;
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      drawPart(g, img, p, alpha, -w * (0.5 + p.anchor * 0.5), -h / 2, w, h);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }, [field]);

  const tick = useCallback(
    (now: number) => {
      const dt = last.current ? (now - last.current) / 1000 : 0;
      last.current = now;
      field.step(dt);
      draw();
      if (field.busy) raf.current = requestAnimationFrame(tick);
      else {
        raf.current = 0;
        last.current = 0;
      }
    },
    [field, draw],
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
      const dpr = Math.min(2, window.devicePixelRatio || 1);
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
  }, [field, wake]);

  useImperativeHandle(
    ref,
    () => ({
      trail: (x, y, colour) => (field.trail(x, y, colour), wake()),
      trailBreak: () => field.trailBreak(),
      glitter: (x, y, n) => (field.glitter(x, y, n), wake()),
      bloom: (x, y, size, colour) => (field.bloom(x, y, size, colour), wake()),
      motes: (o) => (field.motes(o), wake()),
      streaks: (o) => (field.streaks(o), wake()),
      preset: (name, x, y, size) => (field.preset(name, x, y, size), wake()),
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
      preset: (name: BrushPreset, x: number, y: number, size?: number) => ref.current?.preset(name, x, y, size),
      stroke: (x1: number, y1: number, x2: number, y2: number, o?: Parameters<BrushHandle['stroke']>[4]) => ref.current?.stroke(x1, y1, x2, y2, o),
    }),
    [],
  );
}
