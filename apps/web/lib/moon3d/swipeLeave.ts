/**
 * "SWIPE VERTICALLY BEYOND THE EDGE TO GO BACK TO THE PLAZA" (owner 12/21), one pure state machine for every place that has it:
 *   the seated dome (only on the last / first row, dragging on past it), the summon picker (a vertical swipe anywhere), the friend chat and the Bati chat (a vertical drag anywhere EXCEPT the
 *   conversation history, which scrolls).
 * Safeguards against leaving by accident: the pull must be >= PULL_PX (96 px on a phone, 120 on an iPad), MOSTLY VERTICAL (|dy| >= 2 x |dx|), and in the direction that is allowed here (the dome: only
 * past an edge); it fires on release (or at once on a flick: faster than 0.6 px/ms once the distance is reached); a finger that comes back below the distance cancels; nothing starts while the gesture
 * is disabled (a mic take, a sheet / keyboard / preview, a camera transition, a focused input). While pulling the scene gets a soft rubber-band offset (at most 40 px) and a hint (`rubberOf`, `progress`).
 * Time, positions and the enabled flags are injected: tests drive it by hand (swipeLeave.test.ts).
 */
export const SWIPE = { phonePx: 96, padPx: 120, ratio: 2, flickPxMs: 0.6, rubberMax: 40, slopPx: 10, hintRatio: 1.2 } as const;
/** the pull distance that is enough: a phone-sized screen (width < 760) or an iPad */
export const pullPx = (viewW: number) => (viewW < 760 ? SWIPE.phonePx : SWIPE.padPx);
export type SwipeDir = 'up' | 'down'; // the way the FINGER moves
export type SwipePhase = 'idle' | 'tracking' | 'pulling' | 'rejected';
export type SwipeState = { phase: SwipePhase; id: number | null; x0: number; y0: number; t0: number; dx: number; dy: number; lx: number; ly: number; lt: number; v: number; dir: SwipeDir | null; allowUp: boolean; allowDown: boolean; min: number; fired: boolean };
export type SwipeEvent =
  | { t: 'down'; id: number; x: number; y: number; now: number; enabled: boolean; allowUp: boolean; allowDown: boolean; viewW: number }
  | { t: 'move'; id: number; x: number; y: number; now: number; enabled: boolean }
  | { t: 'up'; id: number; now: number }
  | { t: 'cancel'; id?: number };
export const initialSwipe = (): SwipeState => ({ phase: 'idle', id: null, x0: 0, y0: 0, t0: 0, dx: 0, dy: 0, lx: 0, ly: 0, lt: 0, v: 0, dir: null, allowUp: false, allowDown: false, min: SWIPE.phonePx, fired: false });
/** the result of a step: the new state and whether to LEAVE now */
export type SwipeStep = { s: SwipeState; leave: boolean };

const mostlyVertical = (dx: number, dy: number) => Math.abs(dy) >= SWIPE.ratio * Math.abs(dx);

export function stepSwipe(s: SwipeState, e: SwipeEvent): SwipeStep {
  switch (e.t) {
    case 'down':
      // a new press always starts fresh; a disabled gesture or one with no allowed direction is 'rejected' (it still tracks the id so its move / up are ignored)
      return { s: { ...initialSwipe(), phase: e.enabled && (e.allowUp || e.allowDown) ? 'tracking' : 'rejected', id: e.id, x0: e.x, y0: e.y, t0: e.now, lx: e.x, ly: e.y, lt: e.now, allowUp: e.allowUp, allowDown: e.allowDown, min: pullPx(e.viewW) }, leave: false };
    case 'move': {
      if (s.id !== e.id || s.phase === 'idle' || s.phase === 'rejected') return { s, leave: false };
      if (!e.enabled) return { s: { ...initialSwipe() }, leave: false }; // switched off mid-gesture (a mic take began, a sheet opened ...)
      const dx = e.x - s.x0, dy = e.y - s.y0, dt = Math.max(1, e.now - s.lt);
      const v = s.v * 0.5 + 0.5 * ((e.y - s.ly) / dt);
      const base = { ...s, dx, dy, lx: e.x, ly: e.y, lt: e.now, v };
      if (s.phase === 'tracking') {
        if (Math.hypot(dx, dy) < SWIPE.slopPx) return { s: base, leave: false };
        const dir: SwipeDir = dy < 0 ? 'up' : 'down';
        // decided once: vertical enough, and in an allowed direction; otherwise this press is not ours (a horizontal swipe, a scroll the other way)
        if (Math.abs(dy) < SWIPE.hintRatio * Math.abs(dx) || (dir === 'up' ? !s.allowUp : !s.allowDown)) return { s: { ...base, phase: 'rejected' }, leave: false };
        return { s: { ...base, phase: 'pulling', dir }, leave: false };
      }
      // pulling: the way must stay the same (a finger that turns back below the start cancels the pull)
      if ((s.dir === 'up' && dy > 0) || (s.dir === 'down' && dy < 0)) return { s: { ...base, dy: 0 }, leave: false };
      const flick = Math.abs(dy) >= s.min && mostlyVertical(dx, dy) && Math.abs(v) > SWIPE.flickPxMs && (s.dir === 'up' ? v < 0 : v > 0);
      if (flick && !s.fired) return { s: { ...base, fired: true }, leave: true };
      return { s: base, leave: false };
    }
    case 'up': {
      if (s.id !== e.id) return { s, leave: false };
      const leave = s.phase === 'pulling' && !s.fired && Math.abs(s.dy) >= s.min && mostlyVertical(s.dx, s.dy);
      return { s: initialSwipe(), leave };
    }
    case 'cancel':
      return e.id == null || s.id === e.id ? { s: initialSwipe(), leave: false } : { s, leave: false };
  }
}
/** the soft rubber-band offset in px (signed like dy): 0 .. rubberMax, never more */
export const rubberOf = (s: SwipeState): number => (s.phase === 'pulling' ? Math.sign(s.dy) * SWIPE.rubberMax * Math.tanh(Math.abs(s.dy) / (s.min * 1.2)) : 0);
/** 0..1: how close to leaving (1 = enough: the hint says "release") */
export const progress = (s: SwipeState): number => (s.phase === 'pulling' && mostlyVertical(s.dx, s.dy) ? Math.min(1, Math.abs(s.dy) / s.min) : 0);

/** a finished press (dx, dy in px, dt in ms) that counts as a vertical leave swipe: for surfaces where any vertical swipe leaves (the summon picker); same distance / ratio / flick rules */
export function isLeaveSwipe(dx: number, dy: number, dtMs: number, viewW = typeof window !== 'undefined' ? window.innerWidth : 390): boolean {
  const d = Math.abs(dy);
  return d >= pullPx(viewW) && mostlyVertical(dx, dy) && (dtMs > 0 || d > 0);
}
