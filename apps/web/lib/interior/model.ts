/**
 * My Tree interior (the owner's exhibition room): the pure data model. No DOM, no three.js; tested in model.test.ts.
 * Spec: design/spec/mytree-interior.md (sections 3 and "as built").
 *
 * WORKS (one list per member, no copies):
 *   planetId === null      -> private, on the Moon (every new work starts here)
 *   planetId === 'jupiter' -> published (sent, 飛ばす) to that planet. At most 88 published per planet (MAX_SHOWN).
 * A published work flies OUTSIDE in the meadow as a winged mini for its first 88 hours (counted from publishedAt), then it lives INSIDE.
 *
 * FLOORS (client decision 2026-12-18: each floor is a user-made FOLDER):
 *   floors[] in visiting order: floor #1 is the entry floor (what visitors should see first), swipe up for #2, #3 ...
 *   each floor = { id, name (<= 8 chars), workIds[] in display order }. Any number of works per floor (1..88); at most 8 floors;
 *   the only hard rule is TOTAL displayed <= 88. Empty floors are removed automatically (a floor is created by moving a work to a new one).
 *   Inside a floor: pinned works first (in pin order), then the owner's order.
 *   ARRIVALS: a work that turns 88 h old lands on the auto floor 'ついたばかり' at the END (newest first, after its pins), created when
 *   needed; with 8 floors already, it lands on the last floor. The owner sorts them into folders later.
 */
import { GROWTH_THRESHOLDS, growthStage } from '@/lib/planet/planets';

export const MAX_FLOORS = 8;
/** the planet's display cap (published works, inside and outside together) */
export const MAX_SHOWN = 88;
export const INSIDE_AFTER_H = 88;
export const HOUR = 3600_000;
export const MAX_MOVE_IN_ANIM = 3;
export const NAME_MAX = 8;
export const ARRIVALS_ID = 'arrivals';
export const ARRIVALS_NAME = 'ついたばかり';
export const FLOOR_PRESETS = ['お気に入り', 'さいしん', 'らくがき', 'キャラ', 'ふうけい', 'たからもの', 'れんしゅう', 'きせつ'] as const;
/** growth thresholds (owner 2026-12-19, lib/planet/planets.ts GROWTH_THRESHOLDS): displayed count -> stage 1..8 (0 = nothing yet); the
 *  room's decoration and the tree outside (components/meadow/myTreeGrowth.ts) follow it */
export const STAGE_AT = GROWTH_THRESHOLDS;

export type InteriorWork = {
  id: string;
  title: string;
  image: string;
  createdAt: number;
  planetId: string | null;
  publishedAt: number | null;
  pinned: boolean;
  /** FOR SALE: 8 (flat 8 yen per work, lib/work/sale.ts); null / undefined = a normal work */
  price?: number | null;
};
export type RoomFloor = { id: string; name: string; workIds: string[] };
export type RoomState = { works: InteriorWork[]; floors: RoomFloor[] };
export type FloorView = { id: string; name: string; works: InteriorWork[] };

export const isPublished = (w: InteriorWork, planet: string) => w.planetId === planet && w.publishedAt != null;
export const isInside = (w: InteriorWork, planet: string, now: number) => isPublished(w, planet) && now - (w.publishedAt as number) >= INSIDE_AFTER_H * HOUR;
export const isOutside = (w: InteriorWork, planet: string, now: number) => isPublished(w, planet) && !isInside(w, planet, now);
export const movesInAt = (w: InteriorWork) => (w.publishedAt == null ? Infinity : w.publishedAt + INSIDE_AFTER_H * HOUR);
export const publishedOf = (works: readonly InteriorWork[], planet: string) => works.filter((w) => isPublished(w, planet));
export const outsideWorks = (works: readonly InteriorWork[], planet: string, now: number) => works.filter((w) => isOutside(w, planet, now)).sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
export const stageFor = (n: number) => growthStage('jupiter', n);
export const cleanName = (s: string) => [...s.replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('');

const byId = (works: readonly InteriorWork[]) => new Map(works.map((w) => [w.id, w] as const));
/** pins first (stable), the rest keep their order */
function pinsFirst(ids: string[], m: Map<string, InteriorWork>) {
  return [...ids.filter((id) => m.get(id)?.pinned), ...ids.filter((id) => !m.get(id)?.pinned)];
}
let seq = 0;
const newFloorId = () => `f${Date.now().toString(36)}${(seq++).toString(36)}`;

/**
 * The single normaliser (run after every change and on load): drops works that are no longer inside (recalled, too young, other
 * planet) and duplicates, places new arrivals on the arrivals floor (created at the end) or the last floor, keeps pins first, removes
 * empty floors, caps the total at 88 and the floors at 8.
 */
export function syncRoom(state: RoomState, planet: string, now: number): RoomState {
  const m = byId(state.works);
  const inside = new Set(state.works.filter((w) => isInside(w, planet, now)).map((w) => w.id));
  const seen = new Set<string>();
  let floors = state.floors.map((f) => ({ ...f, workIds: f.workIds.filter((id) => inside.has(id) && !seen.has(id) && (seen.add(id), true)) }));
  const arrivals = [...inside].filter((id) => !seen.has(id)).sort((a, b) => movesInAt(m.get(b)!) - movesInAt(m.get(a)!));
  if (arrivals.length) {
    floors = floors.filter((f) => f.workIds.length || f.id === ARRIVALS_ID);
    let target = floors.find((f) => f.id === ARRIVALS_ID);
    if (!target) {
      if (floors.length < MAX_FLOORS) floors.push((target = { id: ARRIVALS_ID, name: ARRIVALS_NAME, workIds: [] }));
      else target = floors[floors.length - 1];
    }
    const t = target;
    const pins = t.workIds.filter((id) => m.get(id)?.pinned);
    t.workIds = [...pins, ...arrivals, ...t.workIds.filter((id) => !m.get(id)?.pinned)];
  }
  floors = floors.filter((f) => f.workIds.length).slice(0, MAX_FLOORS).map((f) => ({ ...f, workIds: pinsFirst(f.workIds, m) }));
  // the hard cap (legacy data only: publishing already stops at 88)
  let left = MAX_SHOWN;
  floors = floors.map((f) => {
    const ids = f.workIds.slice(0, Math.max(0, left));
    left -= ids.length;
    return { ...f, workIds: ids };
  }).filter((f) => f.workIds.length);
  return { works: state.works, floors };
}

/** what the room shows (owner and visitor alike: there is no hide state) */
export function roomView(state: RoomState, planet: string, now: number): { floors: FloorView[]; total: number } {
  const s = syncRoom(state, planet, now);
  const m = byId(s.works);
  const floors = s.floors.map((f) => ({ id: f.id, name: f.name, works: f.workIds.map((id) => m.get(id)!) }));
  return { floors, total: floors.reduce((n, f) => n + f.works.length, 0) };
}
export const visitorView = roomView;

export function floorOfWork(state: RoomState, id: string) {
  const i = state.floors.findIndex((f) => f.workIds.includes(id));
  return i < 0 ? null : { floor: i, index: state.floors[i].workIds.indexOf(id) };
}

// ---- floors (folders) ---------------------------------------------------------------------------------------------------------
export function renameFloor(state: RoomState, id: string, name: string): RoomState {
  const n = cleanName(name);
  if (!n) return state;
  return { ...state, floors: state.floors.map((f) => (f.id === id ? { ...f, name: n } : f)) };
}
/** move a floor up (+1 = later in the visiting order) or down (-1 = toward floor #1) */
export function moveFloor(state: RoomState, id: string, dir: -1 | 1): RoomState {
  const i = state.floors.findIndex((f) => f.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= state.floors.length) return state;
  const floors = state.floors.slice();
  [floors[i], floors[j]] = [floors[j], floors[i]];
  return { ...state, floors };
}
/** delete a floor: its works join the floor before it (or the next one for floor #1), at the end; the last floor cannot be deleted */
export function deleteFloor(state: RoomState, id: string): RoomState {
  const i = state.floors.findIndex((f) => f.id === id);
  if (i < 0 || state.floors.length <= 1) return state;
  const j = i > 0 ? i - 1 : 1;
  const floors = state.floors.map((f, k) => (k === j ? { ...f, workIds: [...f.workIds, ...state.floors[i].workIds.map((x) => x)] } : f));
  const ids = new Set(state.floors[i].workIds);
  return { works: state.works.map((w) => (ids.has(w.id) && w.pinned ? { ...w, pinned: false } : w)), floors: floors.filter((_, k) => k !== i) };
}
export const canAddFloor = (state: RoomState) => state.floors.length < MAX_FLOORS;

export type MoveResult = { ok: true; state: RoomState; floorId: string } | { ok: false; reason: 'not-found' | 'max-floors' | 'same'; state: RoomState };
/** move a work to another floor ('new' = a new floor at the end, named `name`): it goes to the end, unpinned */
export function moveToFloor(state: RoomState, workId: string, target: string | 'new', name = 'あたらしい階'): MoveResult {
  const at = floorOfWork(state, workId);
  if (!at) return { ok: false, reason: 'not-found', state };
  if (target !== 'new' && state.floors[at.floor].id === target) return { ok: false, reason: 'same', state };
  if (target !== 'new' && !state.floors.some((f) => f.id === target)) return { ok: false, reason: 'not-found', state };
  // a new floor needs room, unless the work leaves an otherwise empty floor behind (that one disappears)
  const freed = state.floors[at.floor].workIds.length === 1 ? 1 : 0;
  if (target === 'new' && state.floors.length - freed >= MAX_FLOORS) return { ok: false, reason: 'max-floors', state };
  let floors = state.floors.map((f) => ({ ...f, workIds: f.workIds.filter((x) => x !== workId) }));
  let floorId = target;
  if (target === 'new') floors.push({ id: (floorId = newFloorId()), name: cleanName(name) || 'あたらしい階', workIds: [workId] });
  else floors = floors.map((f) => (f.id === target ? { ...f, workIds: [...f.workIds, workId] } : f));
  floors = floors.filter((f) => f.workIds.length);
  return { ok: true, floorId, state: { works: state.works.map((w) => (w.id === workId ? { ...w, pinned: false } : w)), floors } };
}

/** the name a new floor gets (the first preset not in use); the owner renames it by long-pressing its plate */
export function nextFloorName(state: RoomState): string {
  const used = new Set(state.floors.map((f) => f.name));
  return FLOOR_PRESETS.find((p) => !used.has(p)) ?? 'あたらしい階';
}

/**
 * the drag-and-drop move (owner edit mode): put a work at `index` on floor `target` ('new' = a new floor at the top of the building).
 * The index is clamped to the work's group on that floor (pins stay before the rest). A work keeps its pin only while it stays on its
 * floor. The floor it leaves disappears if it is now empty.
 */
export function placeWork(state: RoomState, workId: string, target: string | 'new', index: number, name?: string): MoveResult {
  const at = floorOfWork(state, workId);
  if (!at) return { ok: false, reason: 'not-found', state };
  const from = state.floors[at.floor];
  if (target !== 'new' && !state.floors.some((f) => f.id === target)) return { ok: false, reason: 'not-found', state };
  if (target === 'new' && state.floors.length - (from.workIds.length === 1 ? 1 : 0) >= MAX_FLOORS) return { ok: false, reason: 'max-floors', state };
  const same = target === from.id;
  const works = same ? state.works : state.works.map((w) => (w.id === workId ? { ...w, pinned: false } : w));
  const m = byId(works);
  const pinned = !!m.get(workId)?.pinned;
  let floorId = target;
  let floors = state.floors.map((f) => ({ ...f, workIds: f.workIds.filter((x) => x !== workId) }));
  if (target === 'new') floors.push({ id: (floorId = newFloorId()), name: cleanName(name ?? '') || nextFloorName(state), workIds: [workId] });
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
  floors = floors.filter((f) => f.workIds.length);
  return { ok: true, floorId, state: { works, floors } };
}

// ---- works on a floor ---------------------------------------------------------------------------------------------------------
export function canMove(state: RoomState, id: string, dir: -1 | 1): boolean {
  const at = floorOfWork(state, id);
  if (!at) return false;
  const ids = state.floors[at.floor].workIds, j = at.index + dir;
  const m = byId(state.works);
  return j >= 0 && j < ids.length && !!m.get(ids[j])?.pinned === !!m.get(id)?.pinned;
}
/** one place toward the front (-1) or the back (+1) of its floor, within its group (pins stay with pins) */
export function moveWork(state: RoomState, id: string, dir: -1 | 1): RoomState {
  if (!canMove(state, id, dir)) return state;
  const at = floorOfWork(state, id)!;
  const floors = state.floors.map((f, k) => {
    if (k !== at.floor) return f;
    const ids = f.workIds.slice();
    [ids[at.index], ids[at.index + dir]] = [ids[at.index + dir], ids[at.index]];
    return { ...f, workIds: ids };
  });
  return { ...state, floors };
}
/** pin (goes to the end of the floor's pins) / unpin (goes to the first place after them) */
export function togglePin(state: RoomState, id: string): RoomState {
  const at = floorOfWork(state, id);
  const w = state.works.find((x) => x.id === id);
  if (!at || !w) return state;
  const works = state.works.map((x) => (x.id === id ? { ...x, pinned: !x.pinned } : x));
  const m = byId(works);
  const floors = state.floors.map((f, k) => {
    if (k !== at.floor) return f;
    const rest = f.workIds.filter((x) => x !== id);
    const pins = rest.filter((x) => m.get(x)?.pinned), others = rest.filter((x) => !m.get(x)?.pinned);
    return { ...f, workIds: [...pins, id, ...others] };
  });
  return { works, floors };
}

// ---- send / recall (the Moon <-> the planet) ----------------------------------------------------------------------------------
export type SendResult =
  | { ok: true; works: InteriorWork[]; bumped: string | null }
  | { ok: false; reason: 'not-found' | 'already' | 'all-pinned'; works: InteriorWork[] };
export const NOTICE = {
  allPinned: 'ピンの作品でいっぱいだよ。ピンをはずすか、1つ月へもどしてね',
  bumped: (title: string) => `「${title}」は月にもどったよ`,
  recalled: '月へもどしたよ',
  empty: '88時間たった作品がここに飾られるよ',
  maxFloors: '階は8つまでだよ',
} as const;

/** send (飛ばす): at 88 published, the oldest unpinned one goes back to the Moon (undo = the previous array); all pinned = blocked */
export function sendWork(works: readonly InteriorWork[], id: string, planet: string, now: number): SendResult {
  const w = works.find((x) => x.id === id);
  if (!w) return { ok: false, reason: 'not-found', works: works.slice() };
  if (w.planetId === planet) return { ok: false, reason: 'already', works: works.slice() };
  const pub = publishedOf(works, planet);
  let bumped: string | null = null;
  if (pub.length >= MAX_SHOWN) {
    const free = pub.filter((x) => !x.pinned).sort((a, b) => (a.publishedAt as number) - (b.publishedAt as number) || (a.id < b.id ? -1 : 1));
    if (!free.length) return { ok: false, reason: 'all-pinned', works: works.slice() };
    bumped = free[0].id;
  }
  const out = works.map((x) => {
    if (x.id === id) return { ...x, planetId: planet, publishedAt: now, pinned: false };
    if (x.id === bumped) return { ...x, planetId: null, publishedAt: null, pinned: false };
    return x;
  });
  return { ok: true, works: out, bumped };
}
/** 月へもどす: private again, off its floor (an emptied floor disappears); nothing is deleted. Undo = keep the previous state. */
export function recallWork(state: RoomState, id: string): RoomState {
  return {
    works: state.works.map((x) => (x.id === id ? { ...x, planetId: null, publishedAt: null, pinned: false } : x)),
    floors: state.floors.map((f) => ({ ...f, workIds: f.workIds.filter((x) => x !== id) })).filter((f) => f.workIds.length),
  };
}

/** moving in: crossed 88 h since the last visit, the earliest first; the first 3 fly in, the rest arrive silently */
export function movingIn(works: readonly InteriorWork[], planet: string, lastSeen: number, now: number) {
  const list = works.filter((w) => isInside(w, planet, now) && movesInAt(w) > lastSeen).sort((a, b) => movesInAt(a) - movesInAt(b));
  return { animated: list.slice(0, MAX_MOVE_IN_ANIM), silent: list.slice(MAX_MOVE_IN_ANIM) };
}
