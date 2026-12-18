/**
 * The sky exploration's scene flow (phase 1): home garden -> lift-off -> sky -> descent -> island -> (lift-off) -> sky ... -> home.
 * A pure reducer (flow.test.ts). Only one 3D scene lives at a time: home (the meadow), sky, or one island.
 */
import { ISLAND_BY_ID } from './islands';
import { identityOf } from './field';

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
      if (e.t === 'land' && (e.to === 'home' || identityOf(e.to))) return { mode: 'descend', to: e.to };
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

/** where the player was (saved every second while away from home, per browser tab), to come back to after a reload */
export type Place = { mode: 'sky' | 'island'; at: string; x: number; z: number; savedAt: number };
export const PLACE_TTL_MS = 30 * 60 * 1000;
/** a saved place, checked: unknown islands, broken numbers, places past the sky's edge or too old -> null (start at home) */
export function validPlace(p: unknown, now = Date.now()): Place | null {
  const q = p as Partial<Place> | null;
  if (!q || typeof q !== 'object' || (q.mode !== 'sky' && q.mode !== 'island')) return null;
  if (typeof q.at !== 'string' || !(q.at === 'home' || identityOf(q.at)) || (q.mode === 'island' && q.at === 'home')) return null;
  if (!Number.isFinite(q.x) || !Number.isFinite(q.z) || !Number.isFinite(q.savedAt) || now - q.savedAt! > PLACE_TTL_MS || q.savedAt! > now + 60000) return null;
  // the field is endless; only absurd numbers (past ~1e7, float trouble) are refused
  if (q.mode === 'sky' && Math.hypot(q.x!, q.z!) > 1e7) return null;
  if (q.mode === 'island' && Math.hypot(q.x!, q.z!) > 60) return null;
  return q as Place;
}

/** lab: ?start=sky | ?start=<island id> (ramen, kpop, game, cat); else a valid saved place (after a reload); else home */
export function startFlow(search: string, saved: unknown = null, now = Date.now()): Flow {
  const s = new URLSearchParams(search).get('start');
  if (s === 'sky') return { mode: 'sky', at: 'home' };
  if (s && ISLAND_BY_ID.has(s)) return { mode: 'island', id: s };
  const p = s === 'home' ? null : validPlace(saved, now);
  if (p) return p.mode === 'sky' ? { mode: 'sky', at: p.at } : { mode: 'island', id: p.at };
  return { mode: 'home' };
}

/** the sky feature is on unless ?sky=off */
export const skyEnabled = (search: string) => new URLSearchParams(search).get('sky') !== 'off';
