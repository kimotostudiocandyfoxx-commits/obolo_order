import { emptyDoc, parseDoc, placeItem, removeItem, serialize, type Catalog, type Check, type PlacedItem, type PlacementDoc } from './itemPlacement';

/**
 * Where placed items live. ONE interface, shaped like the future REST API, so the real server replaces the mock without touching the plaza:
 *   list(owner)                      GET    /v1/moon/placements/{owner}            -> the owner's doc
 *   place(owner, spot, item, rot)    PUT    /v1/moon/placements/{owner}/{spot}     -> the stored doc (the server validates again: limits, quota, budget)
 *   remove(owner, spot)              DELETE /v1/moon/placements/{owner}/{spot}
 *   others(viewer)                   GET    /v1/moon/plaza/{viewer}/others         -> friends' items the viewer may see (already filtered by the server: blocked / hidden / reported items are never sent)
 * Now: createLocalStore (localStorage, own items only) and createMockServerStore (a fake server in localStorage, with latency and optional demo friends' items).
 */
export type PlacementStore = {
  list(owner: string): Promise<PlacementDoc>;
  place(owner: string, spot: string, item: string, rot: number): Promise<{ doc: PlacementDoc; check: Check }>;
  remove(owner: string, spot: string): Promise<PlacementDoc>;
  others(viewer: string): Promise<PlacedItem[]>;
};
/** the part of Storage we use (a throwing / missing storage is survivable: private windows, blocked site data) */
export type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const safeGet = (kv: KV | null, k: string) => { try { return kv?.getItem(k) ?? null; } catch { return null; } };
const safeSet = (kv: KV | null, k: string, v: string) => { try { kv?.setItem(k, v); } catch { /* quota / blocked: the plaza keeps working, the items are just not remembered */ } };
export const browserKV = (): KV | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export const LOCAL_KEY = 'moon3d.place.v1';
export const SERVER_KEY = 'moon3d.place.srv.v1';

export function createLocalStore(kv: KV | null, cat: Catalog): PlacementStore {
  const key = (o: string) => `${LOCAL_KEY}.${o}`;
  let mem: Record<string, PlacementDoc> = {}; // when storage is unavailable the session still works
  const read = (o: string) => (safeGet(kv, key(o)) != null ? parseDoc(safeGet(kv, key(o)), o, cat) : mem[o] ?? emptyDoc(o));
  const write = (d: PlacementDoc) => { mem[d.owner] = d; safeSet(kv, key(d.owner), serialize(d)); };
  return {
    list: async (o) => read(o),
    place: async (o, spot, item, rot) => { const r = placeItem(read(o), spot, item, cat, rot); if (r.check.ok) write(r.doc); return r; },
    remove: async (o, spot) => { const d = removeItem(read(o), spot); write(d); return d; },
    others: async () => [],
  };
}

/** friends who "placed" things in the mock server when ?placedemo=1: ids match lib/moon3d/demoFriends.ts */
export const DEMO_OTHERS: PlacedItem[] = [
  { spot: 's2', item: 'plush-star', owner: 'demo-friend-1', rot: 0, at: 3 },
  { spot: 's4', item: 'moon-flowers', owner: 'demo-friend-2', rot: 2, at: 2 },
  { spot: 's6', item: 'stitch-pouf', owner: 'demo-friend-3', rot: 0, at: 1 },
  { spot: 's7', item: 'moon-lantern', owner: 'demo-friend-1', rot: 0, at: 4 },
];
/** a fake server: its own storage key (separate from the local store's), a tiny latency, the same validation a real server repeats; `others` returns DEMO_OTHERS when demo is on */
export function createMockServerStore(kv: KV | null, cat: Catalog, opt: { latencyMs?: number; demo?: boolean; fail?: () => boolean } = {}): PlacementStore {
  const wait = () => new Promise<void>((r) => setTimeout(r, opt.latencyMs ?? 0));
  let mem: Record<string, string> = {};
  const all = (): Record<string, string> => { try { const j = JSON.parse(safeGet(kv, SERVER_KEY) ?? 'null'); return j && typeof j === 'object' ? j : mem; } catch { return mem; } };
  const put = (o: string, d: PlacementDoc) => { const a = { ...all(), [o]: serialize(d) }; mem = a; safeSet(kv, SERVER_KEY, JSON.stringify(a)); };
  const get = (o: string) => parseDoc(all()[o], o, cat);
  const gate = async () => { await wait(); if (opt.fail?.()) throw new Error('network'); };
  return {
    list: async (o) => { await gate(); return get(o); },
    place: async (o, spot, item, rot) => { await gate(); const r = placeItem(get(o), spot, item, cat, rot); if (r.check.ok) put(o, r.doc); return r; },
    remove: async (o, spot) => { await gate(); const d = removeItem(get(o), spot); put(o, d); return d; },
    others: async (viewer) => { await gate(); return opt.demo ? DEMO_OTHERS.filter((p) => p.owner !== viewer && cat.some((c) => c.id === p.item)) : []; },
  };
}
