/**
 * My Tree inside: user-customisable RINGS (owner 2026-12-19; design/spec/mytree-interior.md §12). Pure, no DOM; tested in rings.test.ts.
 * The room's floors are called rings here; the data shape is the same RoomState (floors in order bottom -> top), so the scene and the
 * card are unchanged. What differs from the folder floors (model.ts syncRoom):
 *   - the AUTO-FILL ring is the first (bottom) ring, id AUTO_RING. It always exists (even empty). Every work whose 88 h ended and that
 *     the owner has not placed lands there (newest first, after its pins) and keeps accumulating there. Works moved by hand stay put.
 *   - nameplates are BLANK by default (RINGS_CONFIG.defaultPlateText); the owner names a ring by tapping its plate (empty allowed).
 *   - dragging a work above the top ring makes a NEW ring there (blank plate). At most 8 rings; the room shows at most 88 works in all
 *     (RULEBOOK R-DATA-06), so a ring never holds more than 88.
 *   - an empty ring is removed only when the owner emptied it AND its plate is blank (never the auto-fill ring); a named ring stays.
 * Server-ready shape (toStored / fromStored): { rings: [{ id, name, order, workIds }] }.
 */
import { MAX_FLOORS, MAX_SHOWN, cleanName, isInside, movesInAt, type FloorView, type InteriorWork, type RoomFloor, type RoomState } from './model';

/** one-line switch (owner's tentative answer: blank; 'NEW' is the alternative) */
export const RINGS_CONFIG = { defaultPlateText: '' };
export const AUTO_RING = 'auto';
export const MAX_RINGS = MAX_FLOORS;

const byId = (works: readonly InteriorWork[]) => new Map(works.map((w) => [w.id, w] as const));
const pinsFirst = (ids: string[], m: Map<string, InteriorWork>) => [...ids.filter((id) => m.get(id)?.pinned), ...ids.filter((id) => !m.get(id)?.pinned)];
let seq = 0;
const newRingId = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;
const blank = (f: RoomFloor) => !f.name.trim();

/** the normaliser of the rings mode (run after every change and on load) */
export function syncRings(state: RoomState, planet: string, now: number): RoomState {
  const m = byId(state.works);
  const inside = new Set(state.works.filter((w) => isInside(w, planet, now)).map((w) => w.id));
  const seen = new Set<string>();
  let rings = state.floors.map((f) => ({ ...f, workIds: f.workIds.filter((id) => inside.has(id) && !seen.has(id) && (seen.add(id), true)) }));
  // the auto-fill ring: always the first (bottom) ring
  let auto = rings.find((f) => f.id === AUTO_RING);
  if (!auto) auto = { id: AUTO_RING, name: RINGS_CONFIG.defaultPlateText, workIds: [] };
  rings = [auto, ...rings.filter((f) => f.id !== AUTO_RING)].slice(0, MAX_RINGS);
  const arrivals = [...inside].filter((id) => !seen.has(id)).sort((a, b) => movesInAt(m.get(b)!) - movesInAt(m.get(a)!));
  if (arrivals.length) {
    const a = rings[0];
    const pins = a.workIds.filter((id) => m.get(id)?.pinned);
    a.workIds = [...pins, ...arrivals, ...a.workIds.filter((id) => !m.get(id)?.pinned)];
  }
  rings = rings.map((f) => ({ ...f, workIds: pinsFirst(f.workIds, m) }));
  // the room's cap: 88 in all (legacy data only; publishing already stops at 88)
  let left = MAX_SHOWN;
  rings = rings.map((f) => {
    const ids = f.workIds.slice(0, Math.max(0, left));
    left -= ids.length;
    return { ...f, workIds: ids };
  });
  return { works: state.works, floors: rings };
}

export function ringsView(state: RoomState, planet: string, now: number): { floors: FloorView[]; total: number } {
  const s = syncRings(state, planet, now);
  const m = byId(s.works);
  const floors = s.floors.map((f) => ({ id: f.id, name: f.name, works: f.workIds.map((id) => m.get(id)!) }));
  return { floors, total: floors.reduce((n, f) => n + f.works.length, 0) };
}

/** rename by tapping the plate: any text up to 8 characters, single line; empty = blank plate */
export function renameRing(state: RoomState, id: string, name: string): RoomState {
  const n = cleanName(name);
  return { ...state, floors: state.floors.map((f) => (f.id === id ? { ...f, name: n } : f)) };
}

/** the rings a user emptied: removed when the plate is blank (never the auto-fill ring) */
const prune = (floors: RoomFloor[], touched: string) => floors.filter((f) => f.workIds.length || f.id === AUTO_RING || f.id !== touched || !blank(f));

export type RingMove = { ok: true; state: RoomState; ringId: string } | { ok: false; reason: 'not-found' | 'max-rings'; state: RoomState };
/**
 * drag-and-drop: put a work at `index` on ring `target`, or 'above' = a NEW ring above the top one (blank plate). The index is clamped to
 * the work's group (pins first). A work keeps its pin only on its own ring.
 */
export function placeInRing(state: RoomState, workId: string, target: string | 'above', index = 0): RingMove {
  const fromI = state.floors.findIndex((f) => f.workIds.includes(workId));
  if (fromI < 0) return { ok: false, reason: 'not-found', state };
  const from = state.floors[fromI];
  if (target !== 'above' && !state.floors.some((f) => f.id === target)) return { ok: false, reason: 'not-found', state };
  // a new ring needs room (the ring it leaves only disappears when it is blank and not the auto-fill ring)
  const leaves = from.workIds.length === 1 && from.id !== AUTO_RING && blank(from) ? 1 : 0;
  if (target === 'above' && state.floors.length - leaves >= MAX_RINGS) return { ok: false, reason: 'max-rings', state };
  const same = target === from.id;
  const works = same ? state.works : state.works.map((w) => (w.id === workId ? { ...w, pinned: false } : w));
  const m = byId(works);
  const pinned = !!m.get(workId)?.pinned;
  let ringId = target;
  let floors = state.floors.map((f) => ({ ...f, workIds: f.workIds.filter((x) => x !== workId) }));
  if (target === 'above') floors.push({ id: (ringId = newRingId()), name: RINGS_CONFIG.defaultPlateText, workIds: [workId] });
  else
    floors = floors.map((f) => {
      if (f.id !== target) return f;
      const pins = f.workIds.filter((x) => m.get(x)?.pinned).length;
      const lo = pinned ? 0 : pins, hi = pinned ? pins : f.workIds.length;
      const i = Math.max(lo, Math.min(hi, Math.round(index)));
      const ids = f.workIds.slice();
      ids.splice(i, 0, workId);
      return { ...f, workIds: ids };
    });
  floors = prune(floors, from.id);
  return { ok: true, ringId, state: { works, floors } };
}

/** 月へもどす in the rings mode: off its ring; an emptied blank ring (not the auto-fill one) disappears */
export function recallFromRing(state: RoomState, id: string): RoomState {
  const from = state.floors.find((f) => f.workIds.includes(id));
  const floors = state.floors.map((f) => ({ ...f, workIds: f.workIds.filter((x) => x !== id) }));
  return { works: state.works.map((x) => (x.id === id ? { ...x, planetId: null, publishedAt: null, pinned: false } : x)), floors: from ? prune(floors, from.id) : floors };
}

/** the stored shape (server-ready): rings in order, each { id, name, order, workIds } */
export type StoredRings = { works: InteriorWork[]; rings: { id: string; name: string; order: number; workIds: string[] }[] };
export const toStored = (s: RoomState): StoredRings => ({ works: s.works, rings: s.floors.map((f, i) => ({ id: f.id, name: f.name, order: i, workIds: f.workIds.slice() })) });
export function fromStored(x: unknown): RoomState | null {
  const v = x as StoredRings;
  if (!v || !Array.isArray(v.works) || !Array.isArray(v.rings)) return null;
  if (!v.works.every((w) => w && typeof w.id === 'string' && typeof w.image === 'string')) return null;
  if (!v.rings.every((r) => r && typeof r.id === 'string' && typeof r.name === 'string' && Array.isArray(r.workIds))) return null;
  return { works: v.works, floors: v.rings.slice().sort((a, b) => a.order - b.order).map((r) => ({ id: r.id, name: r.name, workIds: r.workIds.slice() })) };
}
/** a new user's room in the rings mode: every inside work on the one auto-fill ring (from a folder-mode mock or save) */
export const oneRing = (s: RoomState): RoomState => ({ works: s.works, floors: [] });
