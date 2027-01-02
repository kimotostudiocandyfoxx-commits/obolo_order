import { HOUR, movingIn, togglePin, canMove, moveWork, floorOfWork, type InteriorWork, type RoomState } from '@/lib/interior/model';
import { placeInRing, recallFromRing, renameRing, syncRings } from '@/lib/interior/rings';
import { stageOf } from '@/lib/meadow/treeGrowth';
import type { WorkReader } from './rules';
import { browserKv, readJson, type KV } from './kv';

/**
 * WHAT IS INSIDE a マイ〜 and what its owner may do there, on any planet. The rules are My Tree's (lib/interior/rings.ts + model.ts); only the drawing and the gesture are the planet's.
 * A GROUP is My Tree's ring: group 0 takes every work that passes 88 h by itself; the owner may make more, name them, order works, pin them (first in their group) and send a work back to the Moon (with one undo; nothing is deleted).
 * Only the owner's ARRANGEMENT is stored (per planet); the works always come from the planet's source. Give setWorks() the whole list, also works under 88 h: they wait outside and move in by themselves.
 */
export type PlaceGroup<W> = { id: string; name: string; works: W[] };
type Saved = { rings: { id: string; name: string; workIds: string[] }[]; pinned: string[]; /** sent back to the Moon here (until the server does it) */ moon: string[] };
const isSaved = (x: unknown): x is Saved => { const s = x as Saved; const strs = (a: unknown) => Array.isArray(a) && a.every((i) => typeof i === 'string'); return !!s && strs(s.pinned) && strs(s.moon) && Array.isArray(s.rings) && s.rings.every((r) => r && typeof r.id === 'string' && typeof r.name === 'string' && strs(r.workIds)); };
const EMPTY: Saved = { rings: [], pinned: [], moon: [] };
/** how long the undo icon stays (ms), as in My Tree */
export const UNDO_MS = 4000;

export type MyPlace<W> = {
  setWorks(works: readonly W[]): void;
  groups(): PlaceGroup<W>[];
  /** every work inside in display order (group after group), at most 88 */
  works(): W[];
  total(): number;
  /** growth stage 0..8 by the works inside */
  stage(): number;
  isPinned(id: string): boolean;
  /** works that passed 88 h since the last visit (first 3 to show, the others silently); marks this visit as seen */
  arrivals(): { show: W[]; silent: number };
  // ---- the owner only (a guest's place ignores them and returns false) ----
  /** put a work at `index` of a group; 'new' = a new group at the end (at most 8) */
  place(id: string, group: string | 'new', index?: number): boolean;
  /** one step toward the front (-1) or the back (1) of its group */
  step(id: string, dir: -1 | 1): boolean;
  togglePin(id: string): boolean;
  rename(group: string, name: string): boolean;
  /** 月へもどす */
  toMoon(id: string): boolean;
  /** take the last 月へもどす back */
  undo(): boolean;
  subscribe(f: () => void): () => void;
  /** changes with every change (for useSyncExternalStore) */
  version(): number;
};
export type MyPlaceOpts<W> = { planet: string; read: WorkReader<W>; /** false = a guest looks at someone's place: nothing can be changed, nothing is stored */ owner?: boolean; kv?: KV; now?: () => number; /** the server call for 月へもどす, later */ onMoon?: (id: string) => void; onUndo?: (id: string) => void };

export function createMyPlace<W>(o: MyPlaceOpts<W>): MyPlace<W> {
  const owner = o.owner !== false, kv = o.kv ?? browserKv, now = o.now ?? Date.now; const K = `obolo.plaza.place.v1.${o.planet}`, SEEN = `obolo.plaza.seen.v1.${o.planet}`;
  let saved: Saved = (owner && readJson(kv, K, isSaved)) || EMPTY; let src = new Map<string, W>(); let st: RoomState = { works: [], floors: [] }; let undone: { saved: Saved; id: string } | null = null; let v = 0; const subs = new Set<() => void>();
  const bump = () => { v++; subs.forEach((f) => f()); };
  const build = () => {
    const pins = new Set(saved.pinned), moon = new Set(saved.moon);
    const works: InteriorWork[] = [...src.values()].map((w) => { const p = o.read(w), away = moon.has(p.id); return { id: p.id, title: p.title, image: p.cover, createdAt: p.postedAt, planetId: away ? null : o.planet, publishedAt: away ? null : p.postedAt, pinned: pins.has(p.id), price: p.price ?? null }; });
    st = syncRings({ works, floors: saved.rings.map((r) => ({ ...r, workIds: r.workIds.slice() })) }, o.planet, now());
  };
  /** the arrangement after a change. What is stored about a work the source did not give this time (a page that failed to load) stays as it was */
  const keep = (next: RoomState) => {
    const s = syncRings(next, o.planet, now()), here = (id: string) => src.has(id);
    saved = {
      rings: s.floors.map((f) => ({ id: f.id, name: f.name, workIds: [...f.workIds, ...(saved.rings.find((r) => r.id === f.id)?.workIds.filter((id) => !here(id)) ?? [])] })),
      pinned: [...s.works.filter((w) => w.pinned).map((w) => w.id), ...saved.pinned.filter((id) => !here(id))], moon: [...s.works.filter((w) => w.planetId === null).map((w) => w.id), ...saved.moon.filter((id) => !here(id))],
    };
    kv.setItem(K, JSON.stringify(saved)); build(); bump();
  };
  const change = (next: RoomState | null) => { if (!owner || !next || next === st) return false; undone = null; keep(next); return true; };
  const groups = (): PlaceGroup<W>[] => st.floors.map((f) => ({ id: f.id, name: f.name, works: f.workIds.map((id) => src.get(id)!) }));
  const total = () => st.floors.reduce((n, f) => n + f.workIds.length, 0);
  return {
    setWorks(works) { src = new Map(works.map((w) => [o.read(w).id, w])); build(); bump(); },
    groups, total, works: () => groups().flatMap((g) => g.works), stage: () => stageOf(total(), o.planet),
    isPinned: (id) => !!st.works.find((w) => w.id === id)?.pinned,
    arrivals() {
      if (!owner) return { show: [], silent: 0 };
      const t = now(), seen = Number(kv.getItem(SEEN)), m = movingIn(st.works, o.planet, seen > 0 ? seen : t - 12 * HOUR, t); kv.setItem(SEEN, String(t));
      const inside = new Set(st.floors.flatMap((f) => f.workIds)); return { show: m.animated.filter((w) => inside.has(w.id)).map((w) => src.get(w.id)!), silent: m.silent.length };
    },
    place(id, group, index = 0) { const r = placeInRing(st, id, group === 'new' ? 'above' : group, index); return change(r.ok ? r.state : null); },
    step: (id, dir) => change(canMove(st, id, dir) ? moveWork(st, id, dir) : null),
    togglePin: (id) => change(togglePin(st, id)),
    rename: (group, name) => change(st.floors.some((f) => f.id === group) ? renameRing(st, group, name) : null),
    toMoon(id) { if (!owner || !floorOfWork(st, id)) return false; const before = saved; keep(recallFromRing(st, id)); undone = { saved: before, id }; o.onMoon?.(id); return true; },
    undo() { if (!undone) return false; const { id } = undone; saved = undone.saved; undone = null; kv.setItem(K, JSON.stringify(saved)); build(); bump(); o.onUndo?.(id); return true; },
    subscribe: (f) => { subs.add(f); return () => void subs.delete(f); }, version: () => v,
  };
}
