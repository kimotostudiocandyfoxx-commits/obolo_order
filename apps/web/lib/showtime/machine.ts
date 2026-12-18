/**
 * The Showtime state machine (pure; machine.test.ts).
 *   idle -> entering (sit down: the camera dips into the seat) -> playing <-> paused, playing/paused <-> card (the big round card)
 *   any -> exiting (stand up) -> idle
 * `hold` records WHY it is paused (the viewer, the tab being hidden, the break reminder): it plays again only when every reason is gone,
 * so a hidden tab coming back does not resume a show the viewer had paused.
 */
export type ShowPhase = 'idle' | 'entering' | 'playing' | 'paused' | 'card' | 'exiting';
export type HoldReason = 'user' | 'hidden' | 'break';
export type ShowState = { phase: ShowPhase; hold: HoldReason[]; /** the phase to go back to when the card closes */ back: 'playing' | 'paused' };
export type ShowEvent =
  | { type: 'START' }
  | { type: 'ENTERED' }
  | { type: 'PAUSE'; reason?: HoldReason }
  | { type: 'RESUME'; reason?: HoldReason }
  | { type: 'TOGGLE' }
  | { type: 'OPEN_CARD' }
  | { type: 'CLOSE_CARD' }
  | { type: 'EXIT' }
  | { type: 'EXITED' };

export const INITIAL: ShowState = { phase: 'idle', hold: [], back: 'playing' };

const without = (h: HoldReason[], r: HoldReason) => h.filter((x) => x !== r);
const withR = (h: HoldReason[], r: HoldReason) => (h.includes(r) ? h : [...h, r]);
const settle = (s: ShowState, hold: HoldReason[]): ShowState => {
  if (s.phase === 'card') return { ...s, hold, back: hold.length ? 'paused' : s.back };
  if (s.phase === 'playing' || s.phase === 'paused') return { ...s, hold, phase: hold.length ? 'paused' : 'playing' };
  return { ...s, hold };
};

export function showStep(s: ShowState, e: ShowEvent): ShowState {
  switch (e.type) {
    case 'START':
      return s.phase === 'idle' ? { phase: 'entering', hold: s.hold.filter((r) => r === 'hidden'), back: 'playing' } : s;
    case 'ENTERED':
      return s.phase === 'entering' ? { ...s, phase: s.hold.length ? 'paused' : 'playing' } : s;
    case 'PAUSE':
      return s.phase === 'idle' || s.phase === 'exiting' ? s : settle(s, withR(s.hold, e.reason ?? 'user'));
    case 'RESUME':
      return s.phase === 'idle' || s.phase === 'exiting' ? s : settle(s, without(s.hold, e.reason ?? 'user'));
    case 'TOGGLE':
      return showStep(s, { type: s.hold.includes('user') ? 'RESUME' : 'PAUSE', reason: 'user' });
    case 'OPEN_CARD':
      return s.phase === 'playing' || s.phase === 'paused' ? { ...s, phase: 'card', back: s.phase } : s;
    case 'CLOSE_CARD':
      return s.phase === 'card' ? { ...s, phase: s.hold.length ? 'paused' : 'playing' } : s;
    case 'EXIT':
      return s.phase === 'idle' || s.phase === 'exiting' ? s : { ...s, phase: 'exiting' };
    case 'EXITED':
      return s.phase === 'exiting' ? { ...INITIAL } : s;
  }
}

/** does the clock run (the current post counts down to the next)? */
export const ticking = (s: ShowState) => s.phase === 'playing';
