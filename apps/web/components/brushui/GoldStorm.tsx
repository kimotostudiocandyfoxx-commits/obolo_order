'use client';

/**
 * The gold brush-storm layer (lib/brushui/goldStorm.ts): fills its parent with thousands of small strokes in many golds
 * piled up as focus lines towards `focus` (fractions of the parent), leaving the oval `clear` (fractions of the parent's
 * width / height) round it. Each new `run` lays it again; `out` breaks it away (onGone after). WebGL2 when there is one,
 * else canvas2D with fewer strokes. The stroke count follows the area (and drops for the next run on a device whose
 * frames ran long).
 *
 * Cheap: the painter (context, brush sheets, program) is made once per page and its canvas moved into whichever cut-in is
 * playing; finished strokes are kept in a texture (only the ones being laid are redrawn); the hold draws nothing.
 * warmGoldStorm() makes the painter ahead of time (on an idle moment) so the first cut-in starts at once.
 *   <GoldStorm run={n} focus={[0.5, 0.42]} clear={[0.26, 0.2]} out={leaving} onGone={…} />
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import { loadBrushAtlas, type BrushAtlas } from '@/lib/brush/atlas';
import { GoldStormCanvas, GoldStormGl, planGoldStorm, BREAK_S } from '@/lib/brushui/goldStorm';

/** strokes per 1000 css px² (WebGL); the canvas fallback draws a quarter */
const DENSITY = 8.5;
const MAX_GL = 5200;
const MAX_CANVAS = 900;
/** a run whose frames were slow lowers the next run's count (kept for the page's life) */
let budget = 1;

type Painter = GoldStormGl | GoldStormCanvas;
let shared: { canvas: HTMLCanvasElement; painter: Painter; busy: boolean } | null = null;

function makePainter(atlas: BrushAtlas): { canvas: HTMLCanvasElement; painter: Painter } {
  const style = { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' };
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, style);
  try {
    if (GoldStormGl.supported()) return { canvas, painter: new GoldStormGl(canvas, atlas) };
  } catch {
    /* a context refused: canvas2D below (a canvas that asked for webgl2 cannot give a 2d context) */
  }
  const c2 = document.createElement('canvas');
  c2.setAttribute('aria-hidden', 'true');
  Object.assign(c2.style, style);
  return { canvas: c2, painter: new GoldStormCanvas(c2, atlas) };
}

/** the page's painter, or a fresh one when it is already playing elsewhere (two at once: the second is its own) */
function takePainter(atlas: BrushAtlas): { canvas: HTMLCanvasElement; painter: Painter; release: () => void } {
  if (!shared) shared = { ...makePainter(atlas), busy: false };
  if (!shared.busy) {
    const s = shared;
    s.busy = true;
    return {
      canvas: s.canvas,
      painter: s.painter,
      release: () => {
        s.canvas.remove();
        s.busy = false;
      },
    };
  }
  const own = makePainter(atlas);
  return {
    ...own,
    release: () => {
      own.canvas.remove();
      own.painter.dispose();
    },
  };
}

/** make the painter and load the brush sheets ahead of the first cut-in (call when one may come soon) */
export function warmGoldStorm() {
  if (typeof window === 'undefined' || shared) return;
  const go = () =>
    loadBrushAtlas()
      .then((a) => {
        shared ??= { ...makePainter(a), busy: false };
      })
      .catch(() => {});
  const idle = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(go, { timeout: 2500 });
  else setTimeout(go, 600);
}

export function GoldStorm({ run, focus = [0.5, 0.45], clear = [0.24, 0.17], out = false, seed, formS = 0.3, bleed = true, onFormed, onGone, style, className, testId }: { run: number; focus?: readonly [number, number]; clear?: readonly [number, number]; out?: boolean; seed?: number; formS?: number; bleed?: boolean; onFormed?: () => void; onGone?: () => void; style?: CSSProperties; className?: string; testId?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef<{ start: number; brk: number } | null>(null);
  const kick = useRef<() => void>(() => {});
  const outRef = useRef(out);
  outRef.current = out;
  const cb = useRef({ onFormed, onGone });
  cb.current = { onFormed, onGone };
  const [fx, fy] = focus;
  const [cx, cy] = clear;

  useEffect(() => {
    const box = host.current;
    if (!run || !box) return;
    let alive = true;
    let raf = 0;
    let release = () => {};
    (async () => {
      const atlas = await loadBrushAtlas().catch(() => null);
      if (!alive || !atlas) return;
      const r = box.getBoundingClientRect();
      const w = Math.max(1, r.width);
      const h = Math.max(1, r.height);
      const taken = takePainter(atlas);
      release = taken.release;
      const { painter, canvas } = taken;
      const gl = painter instanceof GoldStormGl;
      const count = Math.round(Math.min(gl ? MAX_GL : MAX_CANVAS, ((w * h) / 1000) * DENSITY * (gl ? 1 : 0.25)) * budget);
      const plan = planGoldStorm({ w, h, fx: fx * w, fy: fy * h, rx: cx * w, ry: cy * h, count, seed: seed ?? run * 97 + 13, formS, bleed }, atlas.manifest.frames, atlas.byKind);
      painter.resize(w, h, Math.min(window.devicePixelRatio || 1, gl ? 1.25 : 1));
      painter.setPlan(plan);
      box.appendChild(canvas);
      const start = performance.now() / 1000;
      // already told to leave while the sheets were loading: break as soon as it is laid
      live.current = { start, brk: outRef.current ? plan.formed : Infinity };
      let formedSent = false;
      let goneSent = false;
      let frames = 0;
      let slow = 0;
      let last = performance.now();
      const tick = () => {
        const l = live.current;
        if (!alive || !l) return;
        const now = performance.now();
        // screen tests and the review sheets freeze it at a moment: window.__goldStormT (s), window.__goldStormBrk (s)
        const pin = window as unknown as { __goldStormT?: number; __goldStormBrk?: number };
        if (typeof pin.__goldStormT === 'number') {
          painter.draw(pin.__goldStormT, pin.__goldStormBrk ?? Infinity);
          raf = requestAnimationFrame(tick);
          return;
        }
        const t = now / 1000 - l.start;
        if (t < plan.formed + 0.1) {
          frames++;
          if (now - last > 40) slow++;
        }
        last = now;
        const more = painter.draw(t, l.brk);
        if (!formedSent && t >= plan.formed) {
          formedSent = true;
          if (frames >= 6 && slow / frames > 0.3) budget = Math.max(0.35, budget * 0.6);
          cb.current.onFormed?.();
        }
        if (Number.isFinite(l.brk) && t > l.brk + 0.2 + BREAK_S + 0.05) {
          if (!goneSent) {
            goneSent = true;
            cb.current.onGone?.();
          }
          return;
        }
        // every stroke laid and kept, no break yet: the picture stands as it is (no frames until `out`)
        if (!more && !Number.isFinite(l.brk)) return;
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      kick.current = () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(tick);
      };
    })();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      live.current = null;
      kick.current = () => {};
      release();
    };
    // one plan per run (the focus is read when it starts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  useEffect(() => {
    const l = live.current;
    if (!out || !l || Number.isFinite(l.brk)) return;
    l.brk = performance.now() / 1000 - l.start;
    kick.current();
  }, [out]);

  return <div ref={host} aria-hidden className={className} data-testid={testId} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', ...style }} />;
}
