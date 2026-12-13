'use client';

/**
 * client 2026-12-13 (4) — the chapter wipe as a Van Gogh-like paint-over (lib/brush/paintover.ts): hundreds of small and
 * medium strokes swirl over the screen along a flow field, each drawn on from its own ragged bristle tip, in a wave from
 * the lower left; at the moment it is covered onCovered fires (swap the scene there); then eraser strokes lift the paint
 * off in a wave the same way, uncovering the new scene. Every sprite is scaled uniformly (capped, so it stays crisp) and no
 * edge is ever a straight cut. onDone at the end.
 * Cheap on iPhone: a finished part of a stroke is committed once to the paint canvas and never drawn again; a second, thin
 * canvas over it holds only the tips still moving (cleared each frame). The two canvases are layered by the browser, so no
 * frame ever copies the whole screen; the paint buffer is at most 1.25× CSS px. The lift erases from the paint canvas; the
 * last breath is a CSS opacity fade.
 * prefers-reduced-motion: a plain 0.4 s fade through the colour.
 *   <BrushSweep run={n} planet="mars" onCovered={swap} />   (each new `run` value plays it once)
 */
import { useEffect, useRef, useState } from 'react';
import { loadBrushAtlas, type BrushAtlas } from '@/lib/brush/atlas';
import { bristleLanes, easeOut } from '@/lib/brush/field';
import { planPaintOver, spriteScale, type PaintStroke } from '@/lib/brush/paintover';
import { brushPalette, type BrushPlanet } from '@/lib/brush/palette';
import { reducedMotion } from './BrushLayer';

/** bristle lanes across a small stroke, and the fading slices at a bristle's tip */
const LANES = 2;
const TIP = [0.45];

interface Live {
  s: PaintStroke;
  img: HTMLCanvasElement;
  w: number;
  h: number;
  /** how far along each lane is already committed to the paint canvas (0 → 1) */
  done: Float32Array;
  head: number;
  ragged: number;
  finished: boolean;
  /** an eraser lifts the paint with soft round dabs laid along its path as its head passes (never a straight-cut lane) */
  dabs?: { img: HTMLCanvasElement; dx: number; dy: number; size: number; rot: number }[];
  dabsDone?: number;
}

export function BrushSweep({ run, planet = 'mars', ms = 1500, colour, onCovered, onDone, zIndex = 40 }: { run: number; planet?: BrushPlanet; ms?: number; colour?: string; onCovered?: () => void; onDone?: () => void; zIndex?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tips = useRef<HTMLCanvasElement>(null);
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
    void loadBrushAtlas()
      .then((atlas) => {
        const c = canvas.current;
        const tc = tips.current;
        const pg = c?.getContext('2d');
        const g = tc?.getContext('2d');
        if (!alive || !c || !tc || !pg || !g) return (cb.current.onCovered?.(), cb.current.onDone?.());
        const r = c.getBoundingClientRect();
        // the paint buffer: at most 1.25× CSS px (the strokes are soft paint; a full 2× buffer only costs fill rate)
        const dpr = Math.min(1.25, window.devicePixelRatio || 1);
        for (const k of [c, tc]) {
          k.width = Math.max(1, Math.round(r.width * dpr));
          k.height = Math.max(1, Math.round(r.height * dpr));
          k.style.opacity = '1';
        }
        const W = r.width;
        const H = r.height;
        const plan = planPaintOver(W, H, atlas.byKind, { ...pal, shade: ink }, { seed: Math.random(), seconds: ms / 1000 });
        const prep = (list: PaintStroke[]) => list.map((s) => live(atlas, s, dpr)).filter((x): x is Live => !!x);
        const cover = prep(plan.cover);
        const lift = prep(plan.lift);
        const t0 = performance.now();
        let covered = false;
        let seeped = false;
        const seep = (alpha: number) => {
          pg.setTransform(1, 0, 0, 1, 0, 0);
          pg.globalCompositeOperation = 'destination-over';
          pg.globalAlpha = alpha;
          pg.fillStyle = ink;
          pg.fillRect(0, 0, c.width, c.height);
          pg.globalAlpha = 1;
          pg.globalCompositeOperation = 'source-over';
        };
        let fading = false;
        const frame = (now: number) => {
          if (!alive) return;
          const t = (now - t0) / 1000;
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.clearRect(0, 0, tc.width, tc.height);
          if (t < plan.liftAt) {
            // the wave of paint: each stroke whose tip is moving commits what lies behind its tip; its tips are drawn live
            for (const L of cover) step(pg, g, L, t, dpr);
            // near the end of the cover the deep colour seeps in once behind the strokes, closing pinholes
            if (!seeped && t >= plan.coveredAt * 0.8) {
              seeped = true;
              seep(0.6);
            }
            if (!covered && t >= plan.coveredAt) {
              covered = true;
              seep(1);
              cb.current.onCovered?.();
            }
          } else {
            if (!covered) {
              covered = true;
              seep(1);
              cb.current.onCovered?.();
            }
            // the wave of lifting: eraser strokes take the paint off as their tips run
            for (const L of lift) step(pg, null, L, t - plan.liftAt, dpr);
          }
          // the last breath: what little paint is left thins away (a CSS fade, no pop)
          if (!fading && t >= plan.end - 0.2) {
            fading = true;
            c.style.transition = 'opacity 0.2s linear';
            c.style.opacity = '0';
          }
          if (t < plan.end) raf = requestAnimationFrame(frame);
          else {
            pg.setTransform(1, 0, 0, 1, 0, 0);
            pg.clearRect(0, 0, c.width, c.height);
            c.style.transition = '';
            cb.current.onDone?.();
          }
        };
        raf = requestAnimationFrame(frame);
      })
      .catch(() => (cb.current.onCovered?.(), cb.current.onDone?.()));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  return (
    <>
      <canvas ref={canvas} aria-hidden data-brush-sweep style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex }} />
      <canvas ref={tips} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex }} />
      {fade > 0 && <div aria-hidden style={{ position: 'absolute', inset: 0, background: ink, opacity: 1, transition: 'opacity 0.4s', pointerEvents: 'none', zIndex }} />}
    </>
  );
}
/** a planned stroke made ready to draw: its tinted sprite and its uniformly scaled size */
function live(atlas: BrushAtlas, s: PaintStroke, dpr: number): Live | null {
  const f = atlas.manifest.frames[s.frame];
  const img = atlas.tint(s.frame, s.comp === 'destination-out' ? '#ffffff' : s.colour);
  if (!f || !img) return null;
  const sc = spriteScale(s.size, f.w, dpr);
  const w = f.w * sc;
  const h = f.h * sc;
  const ratio = h / Math.max(1, w);
  const L: Live = { s, img, w, h, done: new Float32Array(LANES), head: Math.max(0.05, Math.min(0.24, ratio * 0.9)), ragged: Math.max(0.02, Math.min(0.08, ratio * 0.3)), finished: false };
  if (s.comp === 'destination-out') {
    // soft dabs (round motes and blooms, tinted white so only their alpha counts) every ~third of the stroke's width
    const names = [...(atlas.byKind.mote ?? []), ...(atlas.byKind.bloom ?? [])];
    const thick = Math.max(36, h * 1.7);
    const n = Math.max(3, Math.ceil(w / (thick * 0.38)));
    let k = Math.floor(s.seed * 9973);
    L.dabs = [];
    for (let i = 0; i < n && names.length; i++) {
      const name = names[(k = (k * 31 + 7) % 9973) % names.length];
      const img2 = atlas.tint(name, '#ffffff');
      const f2 = atlas.manifest.frames[name];
      if (!img2 || !f2) continue;
      const u = (i + 0.5) / n;
      const wob = Math.sin(i * 1.7 + s.seed * 20) * thick * 0.12;
      L.dabs.push({ img: img2, dx: -w / 2 + u * w, dy: wob, size: spriteScale(thick * (0.9 + 0.3 * ((k % 100) / 100)), f2.w, dpr) * f2.w, rot: (k % 628) / 100 });
    }
    L.dabsDone = 0;
  }
  return L;
}

/**
 * one stroke at time t of its phase: the part behind every bristle's feathered tip is committed to the paint canvas (only
 * the new stretch since the last frame), and the feathered tips are drawn on the screen canvas (live, redrawn each frame).
 * An eraser (destination-out) commits its whole run, tips included: lifting paint only ever takes more away.
 */
function step(pg: CanvasRenderingContext2D, g: CanvasRenderingContext2D | null, L: Live, t: number, dpr: number) {
  if (L.finished) return;
  const { s } = L;
  const k = (t - s.start) / s.dur;
  if (k <= 0) return;
  const b = easeOut(k);
  if (L.dabs) {
    // an eraser: lay the dabs its head has passed, each once, twice over (a dab's soft alpha alone would only thin the paint)
    const upTo = k >= 1 ? L.dabs.length : Math.floor(b * L.dabs.length);
    if (upTo > (L.dabsDone ?? 0)) {
      const cos = Math.cos(s.rot) * dpr;
      const sin = Math.sin(s.rot) * dpr;
      pg.globalCompositeOperation = 'destination-out';
      for (let i = L.dabsDone ?? 0; i < upTo; i++) {
        const d = L.dabs[i];
        pg.setTransform(cos, sin, -sin, cos, s.x * dpr, s.y * dpr);
        pg.translate(d.dx, d.dy);
        pg.rotate(d.rot);
        const hgt = (d.size * d.img.height) / d.img.width;
        pg.globalAlpha = 1;
        pg.drawImage(d.img, -d.size / 2, -hgt / 2, d.size, hgt);
        pg.drawImage(d.img, -d.size / 2, -hgt / 2, d.size, hgt);
      }
      pg.globalCompositeOperation = 'source-over';
      L.dabsDone = upTo;
    }
    if (k >= 1) L.finished = true;
    return;
  }
  const lanes = bristleLanes(s.seed, LANES, 0, b, t, k >= 1 ? 0 : L.head, L.ragged);
  const feather = L.head * 0.5;
  const erase = s.comp === 'destination-out';
  const set = (ctx: CanvasRenderingContext2D) => {
    const cos = Math.cos(s.rot) * dpr;
    const sin = Math.sin(s.rot) * dpr;
    ctx.setTransform(cos, sin, -sin, cos, s.x * dpr, s.y * dpr);
    ctx.globalCompositeOperation = s.comp;
  };
  set(pg);
  let tipsOn = false;
  for (let i = 0; i < LANES; i++) {
    const l = lanes[i];
    const to = k >= 1 ? 1 : erase ? l.b : Math.max(0, l.b - feather);
    if (to > L.done[i]) {
      crop(pg, L, L.done[i], to, i, s.alpha);
      L.done[i] = to;
    }
    if (!erase && k < 1 && l.b > L.done[i]) tipsOn = true;
  }
  pg.globalAlpha = 1;
  pg.globalCompositeOperation = 'source-over';
  if (tipsOn && g) {
    set(g);
    for (let i = 0; i < LANES; i++) {
      const from = L.done[i];
      const span = lanes[i].b - from;
      if (span <= 0.001) continue;
      const shimmer = 0.85 + 0.15 * Math.sin(t * 37 + i * 1.7 + s.seed * 9);
      TIP.forEach((a, j) => crop(g, L, from + (span * j) / TIP.length, from + (span * (j + 1)) / TIP.length, i, a * shimmer * s.alpha));
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
  if (k >= 1) L.finished = true;
}

/** one lane's stretch of the sprite (u along the stroke, the lane across it), in the stroke's own frame (centred) */
function crop(ctx: CanvasRenderingContext2D, L: Live, u0: number, u1: number, lane: number, alpha: number) {
  if (u1 - u0 < 1e-4 || alpha <= 0.004) return;
  const v0 = Math.max(0, lane / LANES - 0.004);
  const v1 = Math.min(1, (lane + 1) / LANES + 0.004);
  ctx.globalAlpha = alpha;
  const iw = L.img.width;
  const ih = L.img.height;
  ctx.drawImage(L.img, u0 * iw, v0 * ih, (u1 - u0) * iw, (v1 - v0) * ih, -L.w / 2 + u0 * L.w, -L.h / 2 + v0 * L.h, (u1 - u0) * L.w, (v1 - v0) * L.h);
}
