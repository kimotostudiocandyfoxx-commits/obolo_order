/**
 * The mic's gesture, as a pure machine (the view feeds it pointer events and a clock; tested without a DOM):
 *  - press and hold (>= holdMs, hardly moving) -> 'hold' (the take starts). Moving more than `slop` BEFORE that is a swipe, not a press:
 *    nothing starts (so scrolling past the mic never records by accident).
 *  - while holding: sliding sideways steps the sticker ('step', +1 / -1 every `stepPx`), sliding UP past `cancelDy` arms the cancel zone
 *    ('zone' cancel on/off, back down = off); releasing there cancels.
 *  - release -> 'release' {cancelled}. A quick press with no movement is a 'tap' (the view shows the hint: hold to talk).
 * Zones are unambiguous: the mic's own press area, the arc's swipe area (the view), and the cancel zone ABOVE the press point.
 */
export const HOLD = { holdMs: 250, slop: 10, cancelDy: -110, stepPx: 64 } as const;
export type HoldCfg = { holdMs: number; slop: number; cancelDy: number; stepPx: number };
export type HoldEvent =
  | { type: 'hold' }
  | { type: 'step'; delta: number }
  | { type: 'zone'; cancel: boolean }
  | { type: 'release'; cancelled: boolean }
  | { type: 'tap' }
  | { type: 'swipe' };
type Phase = 'idle' | 'down' | 'holding' | 'swiping';

export function createHold(cfg: HoldCfg = HOLD) {
  let phase: Phase = 'idle';
  let x0 = 0;
  let y0 = 0;
  let t0 = 0;
  let steps = 0;
  let cancel = false;
  return {
    get phase() { return phase; },
    get cancelling() { return cancel; },
    down(x: number, y: number, t: number): HoldEvent[] {
      phase = 'down'; x0 = x; y0 = y; t0 = t; steps = 0; cancel = false;
      return [];
    },
    /** the clock: after holdMs of staying put the take starts */
    tick(t: number): HoldEvent[] {
      if (phase === 'down' && t - t0 >= cfg.holdMs) { phase = 'holding'; return [{ type: 'hold' }]; }
      return [];
    },
    move(x: number, y: number, t: number): HoldEvent[] {
      const out: HoldEvent[] = [];
      const dx = x - x0;
      const dy = y - y0;
      if (phase === 'down') {
        if (t - t0 >= cfg.holdMs && Math.hypot(dx, dy) <= cfg.slop) { phase = 'holding'; out.push({ type: 'hold' }); }
        else if (Math.hypot(dx, dy) > cfg.slop) { phase = 'swiping'; return [{ type: 'swipe' }]; }
        else return out;
      }
      if (phase !== 'holding') return out;
      const s = Math.trunc(dx / cfg.stepPx);
      if (s !== steps) { out.push({ type: 'step', delta: s - steps }); steps = s; }
      const c = dy < cfg.cancelDy;
      if (c !== cancel) { cancel = c; out.push({ type: 'zone', cancel: c }); }
      return out;
    },
    up(t: number): HoldEvent[] {
      const was = phase;
      const c = cancel;
      phase = 'idle'; cancel = false;
      if (was === 'holding') return [{ type: 'release', cancelled: c }];
      if (was === 'down') return t - t0 >= cfg.holdMs ? [{ type: 'hold' }, { type: 'release', cancelled: false }] : [{ type: 'tap' }];
      return [];
    },
    /** the pointer was taken away (a call, a scroll): treated as a cancel of any take */
    abort(): HoldEvent[] {
      const was = phase;
      phase = 'idle'; cancel = false;
      return was === 'holding' ? [{ type: 'release', cancelled: true }] : [];
    },
  };
}
