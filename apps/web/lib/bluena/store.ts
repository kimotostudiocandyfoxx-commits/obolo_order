import { deleteWorks, mockCollection, type CollectionSource } from '@/lib/moon3d/collectionModel';
import { coreActive } from '@/lib/core/flag';

/**
 * Where the member's Bluena lives. ONE interface for the localStorage-free MOCK (the lab's library, in memory) and the CORE (lib/bluena/coreStore.ts, over /v1/me/bluena and the
 * collect-folder routes). The core one is chosen only when the core flag is on (NEXT_PUBLIC_CORE_URL + ?core=1, like every other core adapter) and is loaded lazily.
 * Keeping is final: there is no "un-collect" call. `commit` is how the browser's pure folder ops reach the store: it gets what the library was and what it is now.
 */
export type BluenaFailCode = 'NETWORK' | 'STALE_VERSION' | 'BAG_FULL' | 'SAVED_LIMIT' | 'FOLDER_LIMIT' | 'FOLDER_FULL' | 'NOT_EMPTY' | 'NOT_FOUND' | 'FOR_SALE' | 'OWN_WORK' | 'UNAUTHENTICATED' | 'FEATURE_DISABLED' | 'OTHER';
export type BluenaFail = { code: BluenaFailCode; status?: number };
export type BRes<T> = { ok: true; value: T } | { ok: false; error: BluenaFail };
export type Kept = { state: 'saved' | 'already' };

export interface BluenaStore {
  /** the whole shelf: the 'made' and 'collected' rows and the member's folders */
  load(): Promise<BRes<CollectionSource>>;
  /** keep what a friend sent in a chat (a picture or a work card): a copy under 'collected'; idempotent; refused when the bag / the 8888 are full */
  collectMessage(messageId: string): Promise<BRes<Kept>>;
  /** keep a friend's public work from a planet */
  collectWork(workId: string): Promise<BRes<Kept>>;
  /** the browser changed its library (create / rename / delete / reorder folders, copy / remove entries): bring the store to `next`. Returns the library with the store's own ids. */
  commit(prev: CollectionSource, next: CollectionSource): Promise<BRes<CollectionSource>>;
  /** delete one of the member's own works everywhere */
  deleteWork(workId: string): Promise<BRes<void>>;
}

/** the mock: the lab's in-memory library behind the same calls */
export function createMockBluenaStore(initial?: CollectionSource): BluenaStore {
  let lib = initial ?? mockCollection(5);
  const kept = new Set<string>();
  const keep = (id: string): BRes<Kept> => { const had = kept.has(id); kept.add(id); return { ok: true, value: { state: had ? 'already' : 'saved' } }; };
  return {
    load: async () => ({ ok: true, value: lib }),
    collectMessage: async (id) => keep(`m:${id}`),
    collectWork: async (id) => keep(`w:${id}`),
    commit: async (_prev, next) => { lib = next; return { ok: true, value: lib }; },
    deleteWork: async (id) => { const r = deleteWorks(lib, [id]); lib = r.lib; return { ok: true, value: undefined }; },
  };
}

let current: BluenaStore | null = null;
let mock: BluenaStore | null = null;
let coreOne: BluenaStore | null = null;
/** the store the app uses: the mock by default; the core-backed one only when the core flag is on; `setBluenaStore` (tests, the lab) wins over both */
export const bluenaStore = (): BluenaStore => {
  if (current) return current;
  if (coreActive()) return (coreOne ??= lazyCore());
  return (mock ??= createMockBluenaStore());
};
export const bluenaIsCore = (): boolean => !current && coreActive();
export const setBluenaStore = (s: BluenaStore | null) => { current = s; };
const lazyCore = (): BluenaStore => {
  let a: Promise<BluenaStore> | null = null;
  const load = () => (a ??= import('./coreStore').then((m) => m.createCoreBluenaStore()));
  return {
    load: async () => (await load()).load(),
    collectMessage: async (id) => (await load()).collectMessage(id),
    collectWork: async (id) => (await load()).collectWork(id),
    commit: async (p, n) => (await load()).commit(p, n),
    deleteWork: async (id) => (await load()).deleteWork(id),
  };
};
