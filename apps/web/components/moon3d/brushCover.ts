import { COVER_S, DEFAULT_PALETTE, coverProgress, dabsDrawn, dabsErased, underCover, underReveal } from '@/lib/moon3d/brushCover';
import { dab, erase, makeStrokes, type Stroke } from '@/components/transition/SceneWipe';

/**
 * The BRUSH COVER (the planet-jump transition, owner 12/22): the project's existing Van Gogh scene wipe (SceneWipe: makeStrokes / dab / erase, its swirl flow field, bristle dabs and underpaint) in the destination planet's
 * own wipe colours, but driven by a progress `k` instead of its fixed 0.5 s timer, so the cover can take about 3 s and be fed from the launch. It lives in a full-screen layer OVER the page, outside React, on `globalThis.__moonBrush`,
 * so it survives a client-side navigation: the plaza drives it by `set(k)` each frame, the arrival page takes it over and uncovers it. Going up paints dabs (the first k), going down peels them (destination-out) exactly as SceneWipe's reveal.
 */
export type BrushCover = {
  canvas: HTMLCanvasElement;
  /** 0 = clear, 1 = completely painted */
  set: (k: number) => void; get: () => number;
  setPalette: (p: readonly string[]) => void;
  /** animate the progress from `from` to `to` over `ms` (eased like coverProgress); resolves when done */
  animate: (from: number, to: number, ms: number) => Promise<void>;
  /** the fraction of the screen painted (combined opacity > 0.9), read from the canvas (tests / debug) */
  coverage: () => number;
  /** make the dabs for the current size and palette ahead of time (cheap) */
  warm: () => void;
  /** remove the layer (after an uncover) */
  release: () => void;
};
type G = typeof globalThis & { __moonBrush?: BrushCover };
export function getBrushCover(o: { reduced?: boolean } = {}): BrushCover | null {
  if (typeof document === 'undefined') return null;
  const g0 = globalThis as G;
  if (g0.__moonBrush) return g0.__moonBrush;
  const root = document.createElement('div'), under = document.createElement('div'), canvas = document.createElement('canvas');
  root.setAttribute('aria-hidden', 'true'); canvas.setAttribute('aria-hidden', 'true');
  Object.assign(root.style, { position: 'fixed', inset: '0', width: '100vw', height: '100dvh', zIndex: '2147483000', pointerEvents: 'none', display: 'none', overflow: 'hidden' });
  Object.assign(under.style, { position: 'absolute', inset: '0', opacity: '0' });
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
  root.append(under, canvas);
  const g = canvas.getContext('2d');
  if (!g) return null;
  const reduced = !!o.reduced;
  let k = 0, last = 0, pal: string[] = [...DEFAULT_PALETTE], strokes: Stroke[] = [], order: Stroke[] = [], outOrder: Stroke[] = [], drawn = 0, erased = 0, mode: 'cover' | 'reveal' = 'cover', kStart = 1, built = false, seed = 1, timer = 0, underAtStart = 1;
  const build = () => {
    const W = window.innerWidth, H = window.innerHeight, dpr = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(1.4e6 / (W * H)));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.scale(dpr, dpr); g.clearRect(0, 0, W, H);
    under.style.background = pal[0];
    strokes = reduced ? [] : makeStrokes(W, H, pal, seed++);
    order = [...strokes].sort((a, b) => a.t - b.t); outOrder = [...strokes].sort((a, b) => a.out - b.out);
    drawn = erased = 0; mode = 'cover'; built = true;
  };
  const clear = () => { built = false; strokes = order = outOrder = []; drawn = erased = 0; mode = 'cover'; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, canvas.width, canvas.height); under.style.opacity = '0'; };
  const api: BrushCover = {
    canvas,
    set: (v) => {
      k = Math.min(1, Math.max(0, v));
      if (k <= 0.001) { last = 0; root.style.display = 'none'; root.style.pointerEvents = 'none'; clear(); return; }
      if (!root.isConnected) document.body.appendChild(root);
      root.style.display = 'block'; root.style.pointerEvents = k > 0.5 ? 'auto' : 'none';
      if (!built) build();
      if (reduced) { under.style.opacity = String(k); last = k; return; }
      if (k < last - 1e-6 && mode === 'cover') { // going down: the strokes peel off, SceneWipe's reveal
        mode = 'reveal'; kStart = last; erased = 0; underAtStart = Math.max(0.0001, underCover(last)); g.globalCompositeOperation = 'destination-out'; g.strokeStyle = '#000';
      } else if (k > last + 1e-6 && mode === 'reveal') { // painted over again (a rare restart): redo the cover up to k
        build(); mode = 'cover';
      }
      if (mode === 'cover') {
        under.style.opacity = String(underCover(k));
        const want = dabsDrawn(k, order.length);
        for (; drawn < want; drawn++) dab(g, order[drawn]);
      } else {
        const r = (kStart - k) / Math.max(1e-6, kStart);
        under.style.opacity = String(underReveal(r, Math.min(1, underAtStart)));
        const want = dabsErased(r, outOrder.length);
        for (; erased < want; erased++) erase(g, outOrder[erased]);
      }
      last = k;
    },
    get: () => k,
    warm: () => { if (k <= 0.001) build(); },
    setPalette: (p) => { if (p.length >= 5 && p.join() !== pal.join()) { pal = [...p]; if (drawn === 0 && k <= 0.001) built = false; } },
    animate: (from, to, ms) => new Promise<void>((res) => {
      cancelAnimationFrame(timer); const t0 = performance.now(), up = to > from, span = Math.max(1, ms);
      const step = (now: number) => { const u = Math.min(1, (now - t0) / span), e = coverProgress(u * COVER_S, COVER_S); api.set(up ? from + (to - from) * e : to + (from - to) * (1 - e)); if (u < 1) timer = requestAnimationFrame(step); else { api.set(to); res(); } };
      timer = requestAnimationFrame(step);
    }),
    coverage: () => {
      const w = 48, h = Math.max(8, Math.round((48 * window.innerHeight) / window.innerWidth)), c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(canvas, 0, 0, w, h);
      const px = x.getImageData(0, 0, w, h).data, u = Number(under.style.opacity) || 0; let n = 0;
      for (let i = 3; i < px.length; i += 4) if (1 - (1 - px[i] / 255) * (1 - u) > 0.9) n++;
      return n / (w * h);
    },
    release: () => { cancelAnimationFrame(timer); k = last = 0; root.style.display = 'none'; clear(); root.remove(); },
  };
  g0.__moonBrush = api;
  return api;
}
export const releaseBrushCover = () => { const g = globalThis as G; g.__moonBrush?.release(); };
