// The Saturn explore flow (SATURN-EXPLORE-DESIGN 1.1): a pure reducer in the shape of lib/sky/flow.ts, with the take-off / descend names.
//   HOME -(leaveHome)-> TAKEOFF -(takeoffDone)-> SKY -(descend{to})-> DESCEND -(descendDone)-> COURSE -(leaveCourse)-> SKY
//   SKY / COURSE -(home)-> LAND_HOME -(landDone)-> HOME;  `back` from SKY or COURSE goes straight home; a friend visit = HOME -(visit)-> TAKEOFF -> COURSE (no sky stop).
// Unknown events are ignored. Only ONE 3D scene lives at a time (the previous canvas is disposed before the next mounts: the iOS WebGL context limit): `sceneOf` says which.
export type ExploreMode = 'HOME' | 'TAKEOFF' | 'SKY' | 'DESCEND' | 'COURSE' | 'LAND_HOME';
export type CourseRef = { /** the hall's growth stage 0..8 when known */ stage?: number; /** a public genre course (genre id + variant 0..2) or a friend's (host user id) */ kind: 'genre' | 'host'; genre?: string; variant?: number; host?: string; /** the instance id (seeds the voice shuffle only) */ id: string };
export type ExploreState = { mode: ExploreMode; /** the course being entered / raced */ course: CourseRef | null; /** a friend visit: after the take-off go straight to this course */ visit: CourseRef | null; /** the place in the sky (set when leaving a course so the sky opens there) */ skyAt: string | null };
export type ExploreEvent =
  | { t: 'leaveHome' } | { t: 'takeoffDone' } | { t: 'descend'; course: CourseRef } | { t: 'descendDone' } | { t: 'leaveCourse' }
  | { t: 'home' } | { t: 'landDone' } | { t: 'back' } | { t: 'visit'; course: CourseRef };
export const initialExplore = (): ExploreState => ({ mode: 'HOME', course: null, visit: null, skyAt: null });
export function reduceExplore(s: ExploreState, e: ExploreEvent): ExploreState {
  switch (e.t) {
    case 'leaveHome': return s.mode === 'HOME' ? { ...s, mode: 'TAKEOFF', visit: null } : s;
    case 'visit': return s.mode === 'HOME' ? { ...s, mode: 'TAKEOFF', visit: e.course } : s;
    case 'takeoffDone': return s.mode !== 'TAKEOFF' ? s : s.visit ? { ...s, mode: 'COURSE', course: s.visit, visit: null } : { ...s, mode: 'SKY' };
    case 'descend': return s.mode === 'SKY' ? { ...s, mode: 'DESCEND', course: e.course } : s;
    case 'descendDone': return s.mode === 'DESCEND' && s.course ? { ...s, mode: 'COURSE' } : s;
    case 'leaveCourse': return s.mode === 'COURSE' ? { ...s, mode: 'SKY', skyAt: s.course?.id ?? null } : s;
    case 'home': return s.mode === 'SKY' || s.mode === 'COURSE' ? { ...s, mode: 'LAND_HOME' } : s;
    case 'landDone': return s.mode === 'LAND_HOME' ? { ...initialExplore() } : s;
    case 'back': return s.mode === 'SKY' || s.mode === 'COURSE' || s.mode === 'DESCEND' ? { ...s, mode: 'LAND_HOME' } : s;
    default: return s;
  }
}
/** which 3D scene is mounted for a mode: the home, the sky, or the course (the cutscenes run in the scene they start in) */
export const sceneOf = (m: ExploreMode): 'home' | 'sky' | 'course' => (m === 'HOME' || m === 'TAKEOFF' || m === 'LAND_HOME' ? 'home' : m === 'SKY' || m === 'DESCEND' ? 'sky' : 'course');
/** the saved place (30 min TTL, validated): a reload returns to the sky / a course or home */
export type Place = { mode: 'sky' | 'course'; at: string | null; x: number; z: number; savedAt: number };
export const PLACE_TTL_MS = 30 * 60 * 1000;
export function placeOf(raw: unknown, now: number): Place | null {
  if (!raw || typeof raw !== 'object') return null; const p = raw as Record<string, unknown>;
  if ((p.mode !== 'sky' && p.mode !== 'course') || typeof p.savedAt !== 'number' || !Number.isFinite(p.savedAt) || now - p.savedAt > PLACE_TTL_MS || p.savedAt > now + 60000) return null;
  const x = typeof p.x === 'number' && Number.isFinite(p.x) ? p.x : 0, z = typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0; const at = typeof p.at === 'string' && p.at.length <= 80 ? p.at : null;
  return { mode: p.mode, at, x: Math.max(-1e6, Math.min(1e6, x)), z: Math.max(-1e6, Math.min(1e6, z)), savedAt: p.savedAt };
}
