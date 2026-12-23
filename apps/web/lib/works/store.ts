import { coreActive } from '@/lib/core/flag';
import type { CoreWork, CoreWorksPage } from '@/lib/core/types';

/**
 * The member's own works (what they MAKE: art, songs). ONE interface for the in-memory MOCK and the CORE (lib/works/coreWorks.ts over POST /v1/works, GET /v1/me/works, DELETE /v1/works/:id).
 * The core one is chosen only when the core flag is on (?core=1) and is loaded lazily. The file itself (picture / song) is uploaded first (`uploadFile`); with no object store (no R2) the
 * upload step is the part that stays mock, the metadata and the saving are real. A made work shows in Bluena's 'made' row (lib/bluena) and, once posted, on the member's own planet.
 */
export type WorkFailCode = 'NETWORK' | 'UNAUTHENTICATED' | 'MANA_SHORT' | 'BAD_MEDIA_PRESET' | 'FILE_TOO_LARGE' | 'QUOTA_EXCEEDED' | 'IDEMPOTENCY_CONFLICT' | 'NOT_FOUND' | 'PLANET_NOT_OPEN' | 'BAD_REQUEST' | 'OTHER';
export type WorkFail = { code: WorkFailCode; status?: number };
export type WRes<T> = { ok: true; value: T } | { ok: false; error: WorkFail };
export type NewWork = { kind: 'art' | 'song'; title: string; mediaId: string; coverMediaId?: string; tags?: string[]; /** fly it to its planet in the same call */ post?: boolean };

export interface WorksStore {
  /** the member's own works, newest first (private ones and posted ones) */
  list(): Promise<WRes<CoreWorksPage>>;
  /** save a work; the same `key` on a retry returns the same work (`created: false`) */
  create(body: NewWork, key: string): Promise<WRes<{ work: CoreWork; created: boolean }>>;
  /** delete one of the member's own works (repeatable) */
  remove(id: string): Promise<WRes<void>>;
  /** put a picture / song file in the store and return its media id (the part that needs the object store) */
  uploadFile(file: { bytes: Uint8Array; mime: string; kind: 'image' | 'audio' }): Promise<WRes<{ mediaId: string }>>;
}

/** the mock: works live in memory for the page's life */
export function createMockWorksStore(): WorksStore {
  const items: CoreWork[] = [];
  const keys = new Map<string, CoreWork>();
  let n = 0;
  return {
    list: async () => ({ ok: true, value: { items: items.slice(), nextCursor: null } }),
    create: async (b, key) => {
      const dup = keys.get(key);
      if (dup) return { ok: true, value: { work: dup, created: false } };
      const id = `mock-work-${++n}`;
      const media = b.kind === 'art' ? { t: 'art' as const, src: '' } : { t: 'audio' as const, src: '', sec: 0, cover: '', hl: { start: 0, len: 12 } };
      const w: CoreWork = { id, kind: b.kind === 'art' ? 'art' : 'song', planet: b.post ? (b.kind === 'art' ? 'jupiter' : 'mercury') : null, authorId: 'me', authorName: '', title: b.title, cover: '', media, createdAt: Date.now(), publishedAt: b.post ? Date.now() : null, tags: b.tags ?? [], price: 0, pinned: false, flying: !!b.post, flyUntil: null };
      items.unshift(w); keys.set(key, w);
      return { ok: true, value: { work: w, created: true } };
    },
    remove: async (id) => { const i = items.findIndex((x) => x.id === id); if (i >= 0) items.splice(i, 1); return { ok: true, value: undefined }; },
    uploadFile: async () => ({ ok: true, value: { mediaId: `mock-media-${++n}` } }),
  };
}

let current: WorksStore | null = null;
let mock: WorksStore | null = null;
let coreOne: WorksStore | null = null;
export const worksStore = (): WorksStore => {
  if (current) return current;
  if (coreActive()) return (coreOne ??= lazyCore());
  return (mock ??= createMockWorksStore());
};
export const setWorksStore = (s: WorksStore | null) => { current = s; };
const lazyCore = (): WorksStore => {
  let a: Promise<WorksStore> | null = null;
  const load = () => (a ??= import('./coreWorks').then((m) => m.createCoreWorksStore()));
  return { list: async () => (await load()).list(), create: async (b, k) => (await load()).create(b, k), remove: async (id) => (await load()).remove(id), uploadFile: async (f) => (await load()).uploadFile(f) };
};
