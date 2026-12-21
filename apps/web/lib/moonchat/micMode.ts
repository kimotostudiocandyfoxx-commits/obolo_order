/**
 * The mic button's gesture as a PURE machine with an injectable clock (the view feeds it pointer events; tests drive a fake clock).
 * Two input styles, both on one button (setting 'マイク': hold / tap / both, default both):
 *   HOLD  press and keep down (>= tapMs) -> listening starts, release sends, slide UP into the cancel zone and release = discard.
 *   TAP   a short press (< tapMs, moved < slop) -> LATCHED: listening stays on (live words); pressing the mic again stops + sends.
 *         A separate とりけし button (or tapping the cancel cloud) discards. Long silence (silenceMs) stops + sends; maxMs caps the take.
 * Disambiguation ('both'): press < tapMs and moved < slop = tap (the take starts on release); otherwise hold (starts at tapMs).
 *   'hold' only: a short press is only a hint. 'tap' only: any press that does not move starts / stops (no hold behaviour).
 * Sticker arc rule: sliding sideways ON THE MIC steps the sticker only in hold mode (the finger is busy there). In latched mode the mic
 *   ignores sideways slides (neutral) and the finger is free, so the arc itself stays swipeable and a swipe during the take is a mark.
 * Safety: pointercancel while holding = discard; app backgrounding = discard in any listening state; permission denied / recogniser
 *   ended by itself -> view calls ended() and the machine goes idle. A second tap within doubleMs of latching is ignored (an accidental
 *   double tap does not start-and-send an empty take; listening simply stays on).
 */
export type MicStyle = 'hold' | 'tap' | 'both';
export const MIC_STYLE_JA: Record<MicStyle, string> = { hold: 'おしてはなす', tap: 'タップ', both: 'りょうほう' };
export const MIC_STYLES: MicStyle[] = ['hold', 'tap', 'both'];
export const parseMicStyle = (v: string | null | undefined): MicStyle => (v === 'hold' || v === 'tap' || v === 'both' ? v : 'both');

export const MIC: MicCfg = { tapMs: 220, slop: 8, cancelDy: -110, stepPx: 64, silenceMs: 6000, maxMs: 60_000, doubleMs: 400 };
export type MicCfg = { tapMs: number; slop: number; cancelDy: number; stepPx: number; silenceMs: number; maxMs: number; doubleMs: number };
export type StopReason = 'release' | 'tap' | 'silence' | 'max' | 'cancel' | 'slide' | 'pointercancel' | 'background' | 'ended';
export type MicEvent =
  | { type: 'start'; style: 'hold' | 'tap' }
  | { type: 'step'; delta: number }
  | { type: 'zone'; cancel: boolean }
  | { type: 'stop'; send: boolean; reason: StopReason }
  | { type: 'hint' };
export type MicPhase = 'idle' | 'down' | 'holding' | 'latched' | 'latchedDown' | 'swiping';

export function createMicMode(style: MicStyle = 'both', now: () => number = () => Date.now(), cfg: MicCfg = MIC) {
  let st = style;
  let phase: MicPhase = 'idle';
  let x0 = 0, y0 = 0, t0 = 0, steps = 0, cancel = false;
  let startedAt = 0, lastHeard = 0, latchedAt = 0;
  const stop = (send: boolean, reason: StopReason): MicEvent[] => { phase = 'idle'; cancel = false; return [{ type: 'stop', send, reason }]; };
  const latch = (): MicEvent[] => { phase = 'latched'; startedAt = lastHeard = latchedAt = now(); return [{ type: 'start', style: 'tap' }]; };
  const beginHold = (): MicEvent[] => { phase = 'holding'; startedAt = lastHeard = now(); steps = 0; cancel = false; return [{ type: 'start', style: 'hold' }]; };
  return {
    get phase() { return phase; },
    get style() { return st; },
    set style(s: MicStyle) { st = s; },
    get listening() { return phase === 'holding' || phase === 'latched' || phase === 'latchedDown'; },
    get latched() { return phase === 'latched' || phase === 'latchedDown'; },
    get cancelling() { return cancel; },
    down(x: number, y: number): MicEvent[] {
      if (phase === 'latched') { phase = 'latchedDown'; x0 = x; y0 = y; t0 = now(); return []; }
      if (phase !== 'idle') return [];
      phase = 'down'; x0 = x; y0 = y; t0 = now(); steps = 0; cancel = false;
      return [];
    },
    /** the clock: starts a hold when the press has lasted tapMs, stops a take by silence or length */
    tick(): MicEvent[] {
      const t = now();
      if (phase === 'down' && st !== 'tap' && t - t0 >= cfg.tapMs) return beginHold();
      if (phase === 'holding' || phase === 'latched' || phase === 'latchedDown') {
        if (t - startedAt >= cfg.maxMs) return stop(true, 'max');
        if (phase !== 'holding' && t - lastHeard >= cfg.silenceMs) return stop(true, 'silence');
      }
      return [];
    },
    /** the view saw words / sound: the silence timer starts over */
    heard() { lastHeard = now(); },
    move(x: number, y: number): MicEvent[] {
      const dx = x - x0, dy = y - y0;
      const far = Math.hypot(dx, dy) > cfg.slop;
      if (phase === 'down') {
        if (st !== 'tap' && now() - t0 >= cfg.tapMs && !far) return beginHold();
        if (far) { phase = 'swiping'; return []; } // a swipe past the mic never records
        return [];
      }
      if (phase === 'latchedDown') { if (far) phase = 'latched'; return []; } // a drag off the mic is not a stop
      if (phase !== 'holding') return [];
      const out: MicEvent[] = [];
      const s = Math.trunc(dx / cfg.stepPx);
      if (s !== steps) { out.push({ type: 'step', delta: s - steps }); steps = s; }
      const c = dy < cfg.cancelDy;
      if (c !== cancel) { cancel = c; out.push({ type: 'zone', cancel: c }); }
      return out;
    },
    up(): MicEvent[] {
      const was = phase;
      const t = now();
      if (was === 'holding') return stop(!cancel, cancel ? 'slide' : 'release');
      if (was === 'latchedDown') {
        if (t - latchedAt < cfg.doubleMs) { phase = 'latched'; return []; }
        return stop(true, 'tap');
      }
      if (was === 'down') {
        phase = 'idle';
        if (st === 'hold') return t - t0 >= cfg.tapMs ? [...beginHold(), ...stop(true, 'release')] : [{ type: 'hint' }];
        if (st === 'both' && t - t0 >= cfg.tapMs) return [...beginHold(), ...stop(true, 'release')];
        return latch(); // tap (or tap-only: any still press)
      }
      if (was === 'swiping') phase = 'idle';
      return [];
    },
    /** pointercancel: a hold is discarded; a latched take stays (only its press is forgotten) */
    pointerCancel(): MicEvent[] {
      if (phase === 'holding') return stop(false, 'pointercancel');
      if (phase === 'latchedDown') { phase = 'latched'; return []; }
      if (phase === 'down' || phase === 'swiping') phase = 'idle';
      return [];
    },
    /** the とりけし button / the cancel cloud */
    cancelTake(): MicEvent[] { return this.listening ? stop(false, 'cancel') : []; },
    /** the app went to the background / the page was hidden: stop and DISCARD */
    background(): MicEvent[] { return this.listening ? stop(false, 'background') : (phase = 'idle', []); },
    /** the take ended by itself (permission denied, recogniser failed, capped): back to idle, nothing more to say */
    ended() { phase = 'idle'; cancel = false; },
  };
}
