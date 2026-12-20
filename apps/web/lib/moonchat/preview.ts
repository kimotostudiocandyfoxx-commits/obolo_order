/**
 * OWN-LINE PREVIEW (pure; no DOM, no timers of its own). After you send a line, the view briefly shows YOUR figure playing the sticker you chose,
 * with the line's text, as the friend sees it, then returns to the friend. idle -> previewing -> returning -> idle.
 * The clock is injected (`now()` in ms), so tests drive it by hand. The view reads `tick()` each animation frame and writes the numbers to CSS.
 *
 * Timings (total 1.0-1.8 s with a motion sticker):  wipe in 220 | hold = the sticker's length clamped to 560-1360 | wipe out 220.
 *   still / no motion sticker: a 0.5 s text echo.   sticker 'none' (plain mode) or setting off: no preview at all.
 *   reduced effects / reduced motion: a plain 0.8 s crossfade, no push-in, no wipe.
 * The wipe is a flat, opaque, jagged (dry-brush) edge sweeping across: `wipePolys`. The only camera feel is a 2D push-in 1.0 -> 1.06.
 * Replies of the friend queue behind a running preview (`whenIdle`), so the two never overlap.
 * STAGE 2 (history replay) is designed in design/spec/moon-core/MOON-UI.md, not built.
 */
export type PreviewPhase = 'idle' | 'previewing' | 'returning';
export type PreviewKind = 'brush' | 'echo' | 'fade';
export type PreviewPlan = { kind: PreviewKind; inMs: number; holdMs: number; outMs: number; totalMs: number; /** 2D push-in applies */ push: boolean; /** a motion sticker plays (else only the text echo) */ sticker: boolean };
export type PreviewFrame = { phase: PreviewPhase; /** how much of the stage is YOUR view: 0 = friend, 1 = you */ own: number; /** push-in progress 0..1 (scale = 1 + PUSH * push) */ push: number; elapsedMs: number };

export const PREVIEW = { wipeMs: 220, minHoldMs: 560, maxHoldMs: 1360, echoMs: 500, fadeMs: 800, skipMs: 160, push: 0.06 } as const;

export type PreviewInput = {
  /** the setting じぶんの見え方 */
  enabled: boolean;
  /** what the chosen sticker is: 'none' = plain mode (no sticker chosen) */
  sticker: 'none' | 'still' | 'motion';
  /** the motion sticker's own length (ms) */
  stickerMs?: number;
  /** how long the line takes to be spoken (ms) */
  speakMs?: number;
  /** reduced effects (local setting, OS reduced motion, light mode) */
  calm: boolean;
};

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** the plan for one sent line, or null = no preview */
export function planPreview(o: PreviewInput): PreviewPlan | null {
  if (!o.enabled || o.sticker === 'none') return null;
  if (o.calm) { const e = Math.round(PREVIEW.fadeMs * 0.3); return { kind: 'fade', inMs: e, holdMs: PREVIEW.fadeMs - 2 * e, outMs: e, totalMs: PREVIEW.fadeMs, push: false, sticker: false }; }
  if (o.sticker === 'still') { const e = 120; return { kind: 'echo', inMs: e, holdMs: PREVIEW.echoMs - 2 * e, outMs: e, totalMs: PREVIEW.echoMs, push: false, sticker: false }; }
  const len = Math.min(o.stickerMs && o.stickerMs > 0 ? o.stickerMs : PREVIEW.maxHoldMs, o.speakMs && o.speakMs > 0 ? Math.max(o.speakMs, PREVIEW.minHoldMs) : PREVIEW.maxHoldMs);
  const hold = Math.round(clamp(len, PREVIEW.minHoldMs, PREVIEW.maxHoldMs));
  return { kind: 'brush', inMs: PREVIEW.wipeMs, holdMs: hold, outMs: PREVIEW.wipeMs, totalMs: PREVIEW.wipeMs * 2 + hold, push: true, sticker: true };
}

const easeOut = (k: number) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const easeInOut = (k: number) => { const x = clamp(k, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

/** where the plan is `elapsedMs` after the start (pure) */
export function frameAt(plan: PreviewPlan, elapsedMs: number): PreviewFrame {
  const e = Math.max(0, elapsedMs);
  const { inMs, holdMs, outMs, totalMs } = plan;
  const pushK = plan.push ? clamp(e / (inMs + holdMs), 0, 1) : 0;
  if (e >= totalMs) return { phase: 'idle', own: 0, push: 0, elapsedMs: e };
  if (e < inMs) return { phase: 'previewing', own: easeOut(e / inMs), push: pushK, elapsedMs: e };
  if (e < inMs + holdMs) return { phase: 'previewing', own: 1, push: pushK, elapsedMs: e };
  return { phase: 'returning', own: 1 - easeInOut((e - inMs - holdMs) / outMs), push: pushK, elapsedMs: e };
}

/**
 * The jagged dry-brush edge as two CSS polygons in percent of the stage. `own` 0..1: the edge sweeps left -> right; YOUR view is left of it,
 * the friend's is right of it. The teeth are fixed (deterministic), so the two polygons always meet exactly.
 */
const TEETH = [0, 3.4, -2.2, 4.1, -3, 2.6, -1.4, 3.8, -3.6, 1.8, -2.6, 3.2, -0.8, 2.4, -3.2, 3.6, -1.8, 2.2, -2.8, 3];
export const BRUSH_N = TEETH.length - 1;
export function edgePoints(own: number): [number, number][] {
  const edge = -10 + clamp(own, 0, 1) * 120;
  return TEETH.map((t, i) => [edge + t, (i / BRUSH_N) * 100] as [number, number]);
}
export function wipePolys(own: number): { own: string; friend: string } {
  const pts = edgePoints(own);
  const f = (p: [number, number]) => `${p[0].toFixed(2)}% ${p[1].toFixed(2)}%`;
  const line = pts.map(f).join(',');
  const back = [...pts].reverse().map(f).join(',');
  return { own: `polygon(-1% 0%,${line},-1% 100%)`, friend: `polygon(101% 0%,${back},101% 100%)` };
}

/** the state machine: injectable clock, one preview at a time, replies queued behind it */
export class PreviewMachine {
  private plan: PreviewPlan | null = null;
  private t0 = 0;
  private skipped: { t: number; own: number } | null = null;
  private waiting: (() => void)[] = [];
  constructor(private now: () => number) {}

  get phase(): PreviewPhase { return this.plan ? this.read().phase : 'idle'; }
  get busy(): boolean { return this.plan !== null; }
  /** false = refused (one is already running) */
  start(plan: PreviewPlan): boolean {
    if (this.plan) return false;
    this.plan = plan;
    this.t0 = this.now();
    this.skipped = null;
    return true;
  }
  /** tap anywhere: return to the friend quickly from where the preview is now */
  skip(): void {
    if (!this.plan || this.skipped) return;
    const f = this.read();
    if (f.phase === 'returning') return;
    this.skipped = { t: this.now(), own: f.own };
  }
  private read(): PreviewFrame {
    const p = this.plan;
    if (!p) return { phase: 'idle', own: 0, push: 0, elapsedMs: 0 };
    if (this.skipped) {
      const k = (this.now() - this.skipped.t) / PREVIEW.skipMs;
      return k >= 1 ? { phase: 'idle', own: 0, push: 0, elapsedMs: 0 } : { phase: 'returning', own: this.skipped.own * (1 - easeInOut(k)), push: p.push ? 1 : 0, elapsedMs: this.now() - this.t0 };
    }
    return frameAt(p, this.now() - this.t0);
  }
  /** the current frame; when the preview has ended it goes idle and the queued callbacks run (once, in order) */
  tick(): PreviewFrame {
    const f = this.read();
    if (this.plan && f.phase === 'idle') {
      this.plan = null;
      this.skipped = null;
      const q = this.waiting.splice(0);
      for (const fn of q) fn();
    }
    return f;
  }
  /** run `fn` now if nothing is previewing, else right after it ends (a callback is queued once per identity) */
  whenIdle(fn: () => void): void {
    if (!this.plan) { fn(); return; }
    if (!this.waiting.includes(fn)) this.waiting.push(fn);
  }
  cancel(): void { this.plan = null; this.skipped = null; this.waiting = []; }
}
