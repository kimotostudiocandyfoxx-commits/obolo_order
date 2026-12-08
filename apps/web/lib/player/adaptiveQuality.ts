/**
 * Shared adaptive quality for the canvas rides and shows.
 *
 * Every ride and heavy show draws one canvas from one rAF loop. On a phone most of a frame goes to rasterising that
 * canvas, so its pixel count decides the frame rate. This helper watches frame time over ~1 s windows and steps a
 * quality tier up or down with hysteresis:
 * - tier 0 is the full picture (device pixel ratio up to 2, inside the show's pixel budget);
 * - each tier lowers the canvas resolution, and from tier 3 the `fx` factor tells the show to thin its particles.
 * A fast device stays on tier 0 and looks exactly as before; a slow one settles on the highest tier that holds
 * ~50 fps. The settled tier is remembered per mode for this page visit, so the next open starts there.
 *
 * Usage inside a show:
 *   const q = adaptiveQuality('mars-ufo', { maxPx: 2.0e6 });
 *   fit():  const dpr = q.dpr(W, H);  cv.width = W * dpr; ...
 *   loop:   if (q.tick(nowMs)) fit();   // also call q.fx when choosing particle counts
 *   unmount: q.dispose();
 */

/** canvas resolution multipliers per tier, applied to the full dpr */
export const TIERS = [1, 0.84, 0.7, 0.58, 0.48, 0.4] as const;
/** the lowest absolute dpr a tier may reach: a little under the css size, upscaled by the browser */
export const MIN_DPR = 0.62;
/** step down when a window runs below this */
export const DOWN_FPS = 50;
/** step down two tiers at once below this */
export const PANIC_FPS = 32;
/** step up only after windows at or above this */
export const UP_FPS = 57;
/** windows needed before stepping up */
export const UP_WINDOWS = 3;
const WINDOW_MS = 1000;
const SETTLE_MS = 600;
const MAX_GAP_MS = 250;

export type QualityOptions = {
  /** the most canvas pixels this show wants at tier 0 (device pixels) */
  maxPx?: number;
  /** highest dpr at tier 0 (default 2) */
  maxDpr?: number;
  /** start tier override (tests) */
  startTier?: number;
};

export type Quality = {
  readonly key: string;
  readonly tier: number;
  /** 1 at the top tiers, lower when the show should thin its effects */
  readonly fx: number;
  /** last measured frames per second (0 until the first window) */
  readonly fps: number;
  /** the canvas dpr for a css size W×H */
  dpr(W: number, H: number): number;
  /** count a frame; true when the tier changed and the canvas should be refitted */
  tick(nowMs: number): boolean;
  /** force a tier (debug) */
  setTier(t: number): void;
  dispose(): void;
};

const remembered = new Map<string, number>();
const active = new Set<Quality>();
if (typeof window !== 'undefined') {
  // read by the ?fps=1 meter and by the measuring harness
  (window as unknown as { __oboloQ?: () => unknown }).__oboloQ = () => [...active].map((q) => ({ key: q.key, tier: q.tier, fps: Math.round(q.fps) }));
}

/** the qualities alive right now (for the ?fps=1 meter) */
export function activeQualities(): Quality[] {
  return [...active];
}

function deviceStartTier(): number {
  if (typeof navigator === 'undefined') return 0;
  const cores = navigator.hardwareConcurrency || 8;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8;
  return cores <= 4 || mem <= 3 ? 1 : 0;
}

export function fxForTier(tier: number): number {
  return tier <= 2 ? 1 : tier === 3 ? 0.75 : tier === 4 ? 0.55 : 0.4;
}

/** the pure state machine: given a window's fps and the history, the next tier (exported for tests) */
export function nextTier(s: { tier: number; easy: number; ceiling: number }, fps: number): { tier: number; easy: number; ceiling: number } {
  const last = TIERS.length - 1;
  if (fps < PANIC_FPS && s.tier < last) return { tier: Math.min(last, s.tier + 2), easy: 0, ceiling: s.ceiling };
  if (fps < DOWN_FPS && s.tier < last) {
    // dropping right after a step up: that tier is too much, keep below it for a while
    const ceiling = s.easy < 0 ? s.tier + 1 : s.ceiling;
    return { tier: s.tier + 1, easy: 0, ceiling };
  }
  if (fps >= UP_FPS && s.tier > s.ceiling) {
    const easy = Math.max(0, s.easy) + 1;
    if (easy >= UP_WINDOWS) return { tier: s.tier - 1, easy: -1, ceiling: s.ceiling };
    return { tier: s.tier, easy, ceiling: s.ceiling };
  }
  return { tier: s.tier, easy: s.easy < 0 ? 0 : s.easy, ceiling: s.ceiling };
}

export function adaptiveQuality(key: string, opts: QualityOptions = {}): Quality {
  const maxPx = opts.maxPx ?? 2.0e6;
  const maxDpr = opts.maxDpr ?? 2;
  // ?q=N pins tier N (for comparing looks); absent → adaptive
  const qParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('q') : null;
  const forced = qParam != null && qParam !== '' ? Number(qParam) : NaN;
  let st = {
    tier: Math.max(0, Math.min(TIERS.length - 1, Number.isFinite(forced) && forced >= 0 && forced < TIERS.length ? forced : opts.startTier ?? remembered.get(key) ?? deviceStartTier())),
    easy: 0,
    ceiling: 0,
  };
  const locked = Number.isFinite(forced) && forced >= 0;
  let frames = 0;
  let winStart = 0;
  let last = 0;
  let settleUntil = 0;
  let fps = 0;
  const q: Quality = {
    key,
    get tier() {
      return st.tier;
    },
    get fx() {
      return fxForTier(st.tier);
    },
    get fps() {
      return fps;
    },
    dpr(W: number, H: number) {
      const dev = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
      const full = Math.min(dev, maxDpr, Math.sqrt(maxPx / Math.max(1, W * H)));
      return Math.max(Math.min(MIN_DPR, full), full * TIERS[st.tier]);
    },
    tick(nowMs: number) {
      if (!winStart || nowMs - last > MAX_GAP_MS) {
        // first frame, or back from a hidden tab / long hitch: start a fresh window
        winStart = nowMs;
        last = nowMs;
        frames = 0;
        return false;
      }
      last = nowMs;
      if (nowMs < settleUntil) {
        winStart = nowMs;
        frames = 0;
        return false;
      }
      frames++;
      const span = nowMs - winStart;
      if (span < WINDOW_MS) return false;
      fps = (frames * 1000) / span;
      winStart = nowMs;
      frames = 0;
      if (locked) return false;
      const was = st.tier;
      st = nextTier(st, fps);
      if (st.tier !== was) {
        remembered.set(key, st.tier);
        settleUntil = nowMs + SETTLE_MS;
        return true;
      }
      return false;
    },
    setTier(t: number) {
      st = { ...st, tier: Math.max(0, Math.min(TIERS.length - 1, t)) };
    },
    dispose() {
      active.delete(q);
    },
  };
  if (typeof window !== 'undefined') active.add(q);
  return q;
}
