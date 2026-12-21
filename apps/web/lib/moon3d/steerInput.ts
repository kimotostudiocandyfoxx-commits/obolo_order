/**
 * STEERING INPUT, as a pure state machine (owner 12/21, production iPad: "the hero suddenly runs in a straight line and nothing I touch anywhere stops or steers it").
 *
 * THE CAUSES (found in moonWorld.ts's pointer handlers):
 *  1. `if (dn && dn.id !== e.pointerId) return;` in onDown: ONE finger steers, so while a stale press record `dn` existed, EVERY new touch was ignored for good: nothing could steer or stop.
 *  2. `dn` was only ever cleared by a pointerup / pointercancel that reached the canvas. On iPad Safari those are lost (system gestures, an overlay mounting under the finger, app switch, 3-finger
 *     gestures, a second finger, pointer capture dropped when an element is hidden): the record stayed, `inp.hold` stayed true with the last direction, and the hold timer / the frame kept
 *     the hero going the same way forever. The pad / seated-browse early returns in onUp skipped the clearing too.
 *  3. The keyboard path (`keys`) was never cleared on blur / visibility change: a lost keyup (iPad keyboard, app switch) latched a direction the same way.
 * Nothing re-synchronised the state with what the fingers really do.
 *
 * THE FIX (this machine): a press is only `active` while events keep proving it. Any new pointerdown replaces all state first (the newest finger steers); up / cancel / lost capture of THAT pointer, blur,
 * visibilitychange, pagehide, contextmenu, an overlay opening or a phase change release it; and a WATCHDOG releases a press that has gone quiet: after STALE_MS without an event the touch list
 * (touches = how many fingers the browser reports) or the mouse buttons must still confirm it, else it is released; after HARD_MS without any event it is released unless the touch list
 * still confirms a finger (a finger held still sends no pointermove, so a confirmed hold is allowed to go on). Everything is injected (time, touches, buttons): tests drive it by hand.
 */
export const STEER_WATCHDOG = { staleMs: 400, hardMs: 3000 } as const;
export type PtrType = 'touch' | 'mouse' | 'pen';
export type SteerState = {
  active: boolean;
  id: number | null;
  type: PtrType;
  /** where the press began / last was (client px) */
  x: number; y: number;
  /** time of the press and of the last event that proved it (ms) */
  t0: number; last: number;
  /** why it ended last (debug: ?steerdebug=1) */
  reason: string;
  /** how many times the watchdog / a system event had to release it */
  forced: number;
};
export type SteerEvent =
  | { t: 'down'; id: number; type: PtrType; x: number; y: number; now: number }
  | { t: 'move'; id: number; x: number; y: number; now: number }
  | { t: 'up'; id: number; now: number }
  | { t: 'cancel'; id?: number; now: number }
  /** blur / visibilitychange / pagehide / contextmenu / an overlay or phase change: release everything */
  | { t: 'reset'; reason: string; now: number }
  /** every frame (or timer): touches = fingers the browser reports (null = no touch events seen), buttons = the mouse buttons of the last event (null = unknown) */
  | { t: 'tick'; now: number; touches: number | null; buttons: number | null };

export const initialSteer = (): SteerState => ({ active: false, id: null, type: 'touch', x: 0, y: 0, t0: 0, last: 0, reason: 'idle', forced: 0 });
const release = (s: SteerState, reason: string, forced = false): SteerState => ({ ...s, active: false, id: null, reason, forced: s.forced + (forced ? 1 : 0) });

export function stepSteer(s: SteerState, e: SteerEvent): SteerState {
  switch (e.t) {
    case 'down':
      // any NEW press resets everything first: a stale press can never block the next one
      return { active: true, id: e.id, type: e.type, x: e.x, y: e.y, t0: e.now, last: e.now, reason: s.active && s.id !== e.id ? 'replaced' : 'down', forced: s.forced };
    case 'move':
      return s.active && s.id === e.id ? { ...s, x: e.x, y: e.y, last: e.now } : s;
    case 'up':
      return s.active && s.id === e.id ? release(s, 'up') : s;
    case 'cancel':
      return s.active && (e.id == null || s.id === e.id) ? release(s, 'cancel', true) : s;
    case 'reset':
      return s.active ? release(s, e.reason, true) : { ...s, reason: e.reason };
    case 'tick': {
      if (!s.active) return s;
      const quiet = e.now - s.last;
      if (quiet < STEER_WATCHDOG.staleMs) return s;
      if (s.type === 'touch') {
        if (e.touches === 0) return release(s, 'watchdog: no touches', true);
        if (quiet >= STEER_WATCHDOG.hardMs && !(e.touches != null && e.touches > 0)) return release(s, 'watchdog: timeout', true);
      } else {
        if (e.buttons === 0) return release(s, 'watchdog: no buttons', true);
        if (quiet >= STEER_WATCHDOG.hardMs && e.buttons == null) return release(s, 'watchdog: timeout', true);
      }
      return s;
    }
  }
}
export const steerText = (s: SteerState, now: number) => `${s.active ? 'DOWN' : 'idle'} id=${s.id ?? '-'} ${s.type} age=${s.active ? Math.round(now - s.t0) : 0}ms quiet=${s.active ? Math.round(now - s.last) : 0}ms last=${s.reason} forced=${s.forced}`;
