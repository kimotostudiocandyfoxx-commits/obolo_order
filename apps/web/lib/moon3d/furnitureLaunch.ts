import { canFly, furnitureById, statesOf, type FlyItem, type FurnitureState, type FurnErr } from './furniture';

/**
 * The launch sequence of "とばす" on the Moon, as a pure state machine (design/spec/moon-core/FURNITURE-LAUNCH.md section 5):
 *   idle -> walking (the hero auto-walks to the planet's piece) -> posting (the core call; the item hovers over the piece) -> flying (the fly-away) -> done (a minimal line) -> idle
 *   anything can end in `error` (shown as a minimal line, then dismissed) and a walk can be cancelled by the member (a steering press) before it arrives.
 * One launch at a time. The world plays the effects and feeds the events back: `arrived` (the walk ended), `post` (the core's answer), `flown` (the animation ended).
 * The core call is made only AFTER the hero is at the piece, and the animation plays only when the core said yes, so a failed post never shows a launch that did not happen.
 */
export type LaunchPhase = 'idle' | 'walking' | 'posting' | 'flying' | 'done' | 'error';
export type LaunchState = { phase: LaunchPhase; furniture: string | null; item: { id: string; kind: string } | null; err: FurnErr | null };
export type LaunchEvent =
  | { t: 'start'; furniture: string; item: FlyItem; /** navigator.onLine */ online?: boolean; states?: Record<string, FurnitureState> }
  | { t: 'arrived' }
  | { t: 'cancel' }
  | { t: 'post'; ok: true }
  | { t: 'post'; ok: false; code: string }
  | { t: 'flown' }
  | { t: 'dismiss' };
export type LaunchEffect = { type: 'none' } | { type: 'walk'; furniture: string } | { type: 'post'; id: string } | { type: 'fly'; furniture: string; item: { id: string; kind: string } } | { type: 'stop' };
export const launchIdle: LaunchState = { phase: 'idle', furniture: null, item: null, err: null };
const none: LaunchEffect = { type: 'none' };
const fail = (s: LaunchState, err: FurnErr): { state: LaunchState; effect: LaunchEffect } => ({ state: { ...s, phase: 'error', err }, effect: none });
const KNOWN: FurnErr[] = ['NETWORK', 'ALREADY_POSTED', 'PLAZA_FULL', 'PLANET_NOT_OPEN', 'NOT_FOUND', 'UNAUTHENTICATED'];
export const asErr = (code: string): FurnErr => ((KNOWN as string[]).includes(code) ? (code as FurnErr) : 'OTHER');

export function launch(s: LaunchState, e: LaunchEvent): { state: LaunchState; effect: LaunchEffect } {
  switch (e.t) {
    case 'start': {
      if (s.phase === 'walking' || s.phase === 'posting' || s.phase === 'flying') return { state: s, effect: none }; // one at a time
      const base: LaunchState = { phase: 'idle', furniture: e.furniture, item: { id: e.item.id, kind: e.item.kind }, err: null };
      const f = furnitureById(e.furniture);
      if (!f) return fail(base, 'NOT_FOUND');
      const states = e.states ?? statesOf();
      if (states[f.id] !== 'active') return fail(base, 'PLANET_NOT_OPEN');
      // the piece must be the item's own planet's piece (the picker only offers matching items; a stale call is refused here too)
      const c = canFly(e.item, states);
      if (!c.ok) return fail(base, c.reason === 'already-posted' ? 'ALREADY_POSTED' : c.reason === 'sleeping' ? 'PLANET_NOT_OPEN' : 'NOT_FOUND');
      if (c.furniture.id !== f.id) return fail(base, 'NOT_FOUND');
      if (e.online === false) return fail(base, 'NETWORK');
      return { state: { ...base, phase: 'walking' }, effect: { type: 'walk', furniture: f.id } };
    }
    case 'arrived':
      return s.phase === 'walking' && s.item ? { state: { ...s, phase: 'posting' }, effect: { type: 'post', id: s.item.id } } : { state: s, effect: none };
    case 'cancel':
      // only a walk can be cancelled; once the post is on its way it is finished
      return s.phase === 'walking' ? { state: launchIdle, effect: { type: 'stop' } } : { state: s, effect: none };
    case 'post':
      if (s.phase !== 'posting' || !s.item || !s.furniture) return { state: s, effect: none };
      return e.ok ? { state: { ...s, phase: 'flying' }, effect: { type: 'fly', furniture: s.furniture, item: s.item } } : fail(s, asErr(e.code));
    case 'flown':
      return s.phase === 'flying' ? { state: { ...s, phase: 'done' }, effect: none } : { state: s, effect: none };
    case 'dismiss':
      return s.phase === 'done' || s.phase === 'error' ? { state: launchIdle, effect: none } : { state: s, effect: none };
  }
}
/** the controls are the member's again: nothing is walking, posting or flying */
export const launchBusy = (s: LaunchState) => s.phase === 'walking' || s.phase === 'posting' || s.phase === 'flying';
