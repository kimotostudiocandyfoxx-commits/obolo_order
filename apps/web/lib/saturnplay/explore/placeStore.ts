// Place saving for the explore flow (SATURN-EXPLORE-DESIGN 1.1): a reload returns to the sky or to the course you were on (30 min TTL, validated), else to My Saturn. Pure helpers over a Storage-like object; the host decides when to save.
import { initialExplore, placeOf, type CourseRef, type ExploreState, type Place } from './flow';
export const PLACE_KEY = 'obolo.saturn.place';
type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem?(k: string): void } | null | undefined;
/** the place to remember for a state (null = nothing to remember: at home, in a cutscene) */
export function placeFromState(s: ExploreState, now: number): Place | null {
  if (s.mode === 'COURSE' && s.course) return { mode: 'course', at: s.course.id, x: 0, z: 0, savedAt: now };
  if (s.mode === 'SKY') return { mode: 'sky', at: s.skyAt, x: 0, z: 0, savedAt: now };
  return null;
}
export function savePlace(store: Store, place: Place | null) { try { if (place) store?.setItem(PLACE_KEY, JSON.stringify(place)); else store?.removeItem?.(PLACE_KEY); } catch { /* private mode */ } }
export function loadPlace(store: Store, now: number): Place | null { try { const raw = store?.getItem(PLACE_KEY); return raw ? placeOf(JSON.parse(raw), now) : null; } catch { return null; } }
/** a course id (`genre:variant@cx,cz` or `host:<userId>`) back into a reference */
export function courseRefOf(id: string | null): CourseRef | null {
  if (!id) return null; if (id.startsWith('host:') && id.length > 5 && id.length <= 80) return { kind: 'host', host: id.slice(5), id };
  const m = /^([a-z]+):([0-2])@(-?\d+),(-?\d+)$/.exec(id); return m && m[1] !== 'vent' ? { kind: 'genre', genre: m[1], variant: +m[2], id } : null;
}
/** the state to open with: the saved place, or null (= My Saturn) */
export function restoreState(p: Place | null): ExploreState | null {
  if (!p) return null; if (p.mode === 'sky') return { ...initialExplore(), mode: 'SKY', skyAt: p.at }; const c = courseRefOf(p.at); return c ? { ...initialExplore(), mode: 'COURSE', course: c } : null;
}
