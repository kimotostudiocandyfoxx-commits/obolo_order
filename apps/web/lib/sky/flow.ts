/**
 * The sky exploration's scene flow (phase 1): home garden -> lift-off -> sky -> descent -> island -> (lift-off) -> sky ... -> home.
 * A pure reducer (flow.test.ts). Only one 3D scene lives at a time: home (the meadow), sky, or one island.
 */
import { ISLAND_BY_ID } from './islands';

export type Flow =
  | { mode: 'home' }
  /** the ~2 s cloud cutscene going up; `from` = where we rose from, `to` = where it ends (the sky above `from`, or home directly) */
  | { mode: 'lift'; from: string; to: 'sky' | 'home' }
  | { mode: 'sky'; /** where the player appears (above this island / home) */ at: string }
  /** the autopilot descent onto an island (or home), then a wipe */
  | { mode: 'descend'; to: string }
  | { mode: 'island'; id: string };

export type FlowEvent =
  /** home: the gate / the rim */
  | { t: 'leaveHome' }
  /** the lift cutscene ended (or was skipped) */
  | { t: 'liftDone' }
  /** sky: 降りる over an island or home */
  | { t: 'land'; to: string }
  | { t: 'descendDone' }
  /** island: the gate / off the edge */
  | { t: 'leaveIsland' }
  /** the home token */
  | { t: 'home' }
  /** the browser's back button (sky or island: straight home) */
  | { t: 'back' };

export function flowNext(f: Flow, e: FlowEvent): Flow {
  switch (f.mode) {
    case 'home':
      return e.t === 'leaveHome' ? { mode: 'lift', from: 'home', to: 'sky' } : f;
    case 'lift':
      if (e.t !== 'liftDone') return f;
      return f.to === 'home' ? { mode: 'home' } : { mode: 'sky', at: f.from };
    case 'sky':
      if (e.t === 'land' && (e.to === 'home' || ISLAND_BY_ID.has(e.to))) return { mode: 'descend', to: e.to };
      // the home token in the sky flies there by autopilot (the sky stays; the canvas lands at the end); the browser's back button
      // ('back') lifts straight home
      if (e.t === 'back') return { mode: 'lift', from: f.at, to: 'home' };
      return f;
    case 'descend':
      if (e.t !== 'descendDone') return f;
      return f.to === 'home' ? { mode: 'home' } : { mode: 'island', id: f.to };
    case 'island':
      if (e.t === 'leaveIsland') return { mode: 'lift', from: f.id, to: 'sky' };
      if (e.t === 'home' || e.t === 'back') return { mode: 'lift', from: f.id, to: 'home' };
      return f;
  }
}

/** lab: ?start=sky | ?start=<island id> (ramen, kpop, game, cat) | default home */
export function startFlow(search: string): Flow {
  const s = new URLSearchParams(search).get('start');
  if (s === 'sky') return { mode: 'sky', at: 'home' };
  if (s && ISLAND_BY_ID.has(s)) return { mode: 'island', id: s };
  return { mode: 'home' };
}

/** the sky feature is on unless ?sky=off */
export const skyEnabled = (search: string) => new URLSearchParams(search).get('sky') !== 'off';
