/**
 * OWN-LINE PREVIEW (pure; no DOM, no timers of its own). After you send a line, a tall speech-bubble panel slides in from the RIGHT edge of the screen: YOUR figure plays the sticker you
 * chose inside it, with your line's text under it, as the friend sees it. The friend stays where it is (owner 12/21: swapping into the centre where the chat partner stands overlapped and was
 * confusing); then the bubble slides away. idle -> previewing -> returning -> idle.
 * The clock is injected (`now()` in ms), so tests drive it by hand. The view reads `tick()` each animation frame and writes the numbers to CSS.
 *
 * Timings (total 1.0-1.8 s with a motion sticker):  slide in 240 | hold = the sticker's length clamped to 600-1300 | slide out 200  (1.04 .. 1.74 s).
 *   still / no motion sticker: a 0.5 s echo (fast slide, text only).   sticker 'none' (plain mode) or setting off: no preview at all.
 *   reduced effects / reduced motion: the bubble is simply faded in and out in place (0.8 s), no slide.
 * Width: about 36 % of the viewport on a wide screen (never under 220 px), about 62 % on a phone (`bubbleGeom`); the panel is a flat hand-painted shape with a small tail pointing toward the
 * friend / the middle of the screen and a dry-brush edge (`bubblePath`): opaque, no glow, no translucent haze.
 * Replies of the friend queue behind a running preview (`whenIdle`), so the two never overlap. Tap anywhere skips (the bubble goes at once).
 * STAGE 2 (history replay in this bubble) is designed in design/spec/moon-core/MOON-UI.md, NOT built.
 */
export type PreviewPhase = 'idle' | 'previewing' | 'returning';
export type PreviewKind = 'bubble' | 'echo' | 'fade';
export type PreviewPlan = { kind: PreviewKind; inMs: number; holdMs: number; outMs: number; totalMs: number; /** the bubble slides in from the right (false = it only fades in place) */ slide: boolean; /** a motion sticker plays (else a still figure and the text) */ sticker: boolean };
export type PreviewFrame = { phase: PreviewPhase; /** how far the bubble is in: 0 = off the right edge (or invisible), 1 = in place */ own: number; elapsedMs: number };

export const PREVIEW = { slideInMs: 240, slideOutMs: 200, minHoldMs: 600, maxHoldMs: 1300, echoMs: 500, fadeMs: 800, skipMs: 160 } as const;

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
  if (o.calm) { const e = Math.round(PREVIEW.fadeMs * 0.3); return { kind: 'fade', inMs: e, holdMs: PREVIEW.fadeMs - 2 * e, outMs: e, totalMs: PREVIEW.fadeMs, slide: false, sticker: false }; }
  if (o.sticker === 'still') { const i = 140, t = 140; return { kind: 'echo', inMs: i, holdMs: PREVIEW.echoMs - i - t, outMs: t, totalMs: PREVIEW.echoMs, slide: true, sticker: false }; }
  const len = Math.min(o.stickerMs && o.stickerMs > 0 ? o.stickerMs : PREVIEW.maxHoldMs, o.speakMs && o.speakMs > 0 ? Math.max(o.speakMs, PREVIEW.minHoldMs) : PREVIEW.maxHoldMs);
  const hold = Math.round(clamp(len, PREVIEW.minHoldMs, PREVIEW.maxHoldMs));
  return { kind: 'bubble', inMs: PREVIEW.slideInMs, holdMs: hold, outMs: PREVIEW.slideOutMs, totalMs: PREVIEW.slideInMs + hold + PREVIEW.slideOutMs, slide: true, sticker: true };
}

const easeOut = (k: number) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const easeInOut = (k: number) => { const x = clamp(k, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

/** where the plan is `elapsedMs` after the start (pure) */
export function frameAt(plan: PreviewPlan, elapsedMs: number): PreviewFrame {
  const e = Math.max(0, elapsedMs);
  const { inMs, holdMs, outMs, totalMs } = plan;
  if (e >= totalMs) return { phase: 'idle', own: 0, elapsedMs: e };
  if (e < inMs) return { phase: 'previewing', own: easeOut(e / inMs), elapsedMs: e };
  if (e < inMs + holdMs) return { phase: 'previewing', own: 1, elapsedMs: e };
  return { phase: 'returning', own: 1 - easeInOut((e - inMs - holdMs) / outMs), elapsedMs: e };
}

/**
 * THE BUBBLE'S PLACE (px, in the chat view of w x h; bottomUi = the composer's height from the bottom; floorY = the friend's floor line). Width: 36 % of the view on a wide screen (min 220 px),
 * 62 % on a phone; tall (portrait): up to 1.6 x its width, never taller than the free band between the top margin and the composer. It hugs the RIGHT edge (12 px margin); `hiddenX` is how far
 * it sits to the right of its place while off screen (the slide is a translateX from hiddenX to 0). The TEXT is on top, the figure stands low (feet footPad above the bottom edge); the tail's tip is on the
 * RIGHT edge at tailY from the top.
 */
export type BubbleGeo = { left: number; top: number; width: number; height: number; hiddenX: number; fig: { left: number; top: number; width: number; height: number }; text: { left: number; top: number; width: number; height: number }; tailY: number; tailLen: number; compact: boolean };
/** margin: the gap to the right edge of the view (wide enough for the tail, which points to the right); textFrac: the text's share of the bubble's height (ABOVE the figure); footPad: the gap under the figure's feet */
export const BUBBLE = { wide: 0.36, phone: 0.62, minWide: 220, minPhone: 200, margin: 32, aspect: 1.6, tail: 22, textFrac: 0.3, footPad: 8 } as const;
export function bubbleGeom(o: { w: number; h: number; bottomUi: number }): BubbleGeo {
  const { w, h } = o;
  const compact = w < 760;
  const width = Math.round(Math.min(w - 2 * BUBBLE.margin, compact ? Math.max(BUBBLE.minPhone, BUBBLE.phone * w) : Math.max(BUBBLE.minWide, BUBBLE.wide * w)));
  const topMargin = Math.max(12, Math.round(0.06 * h)), bottomMargin = 10;
  const free = Math.max(160, h - o.bottomUi - bottomMargin - topMargin);
  const height = Math.round(Math.min(width * BUBBLE.aspect, free));
  const left = w - BUBBLE.margin - width;
  const top = Math.round(topMargin + (free - height) / 2);
  const pad = Math.round(width * 0.06);
  // the TEXT is on top (owner 12/21), the figure stands low: its feet are footPad above the bubble's bottom edge
  const textH = Math.round(height * BUBBLE.textFrac);
  const text = { left: pad, top: pad, width: width - 2 * pad, height: textH };
  const figTop = pad + textH + 2;
  const fig = { left: pad, top: figTop, width: width - 2 * pad, height: Math.max(60, height - figTop - BUBBLE.footPad) };
  return { left, top, width, height, hiddenX: width + BUBBLE.margin + BUBBLE.tail + 8, fig, text, tailY: Math.round(height * 0.62), tailLen: BUBBLE.tail, compact };
}

/**
 * The panel's outline as one SVG path in px (0,0 = the bubble's top-left): a rounded rectangle whose edge wobbles a little (a fixed, deterministic hand-painted wobble, no randomness at draw time)
 * with a small tail on the RIGHT edge (owner 12/21: your own line, said from your side), tip at (w + tailLen, tailY + 3). Closed. The view strokes it with a dark line and a cream dry-brush line on top; nothing is translucent.
 */
export function bubblePath(w: number, h: number, tailY: number, tailLen: number, r = 22): string {
  const wob = (i: number) => Math.sin(i * 12.9898 + 4.1) * 1.6 + Math.sin(i * 7.7 + 1.3) * 1.1;
  const pts: string[] = [];
  const n = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  let i = 0;
  // top edge, left -> right
  pts.push(`M ${n(r, wob(i++))}`);
  const seg = (x0: number, y0: number, x1: number, y1: number, along: 'x' | 'y') => {
    const len = Math.abs(along === 'x' ? x1 - x0 : y1 - y0), m = Math.max(2, Math.round(len / 46));
    for (let k = 1; k <= m; k++) { const t = k / m, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, o = k === m ? 0 : wob(i++); pts.push(`L ${along === 'x' ? n(x, y + o) : n(x + o, y)}`); }
  };
  seg(r, 0, w - r, 0, 'x');
  pts.push(`Q ${n(w, 0)} ${n(w, r)}`);
  // right edge, top -> bottom, with the tail
  const t0 = Math.max(r + 4, tailY - 16), t1 = Math.min(h - r - 4, tailY + 16);
  seg(w, r, w, t0, 'y');
  pts.push(`L ${n(w, t0)} L ${n(w + tailLen, tailY + 3)} L ${n(w, t1)}`);
  seg(w, t1, w, h - r, 'y');
  pts.push(`Q ${n(w, h)} ${n(w - r, h)}`);
  seg(w - r, h, r, h, 'x');
  pts.push(`Q ${n(0, h)} ${n(0, h - r)}`);
  seg(0, h - r, 0, r, 'y');
  pts.push(`Q ${n(0, 0)} ${n(r, 0)} Z`);
  return pts.join(' ');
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
    if (!p) return { phase: 'idle', own: 0, elapsedMs: 0 };
    if (this.skipped) {
      const k = (this.now() - this.skipped.t) / PREVIEW.skipMs;
      return k >= 1 ? { phase: 'idle', own: 0, elapsedMs: 0 } : { phase: 'returning', own: this.skipped.own * (1 - easeInOut(k)), elapsedMs: this.now() - this.t0 };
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
