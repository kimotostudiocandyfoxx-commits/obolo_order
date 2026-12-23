import type { CollectionSource } from '@/lib/moon3d/collectionModel';
import { coreRequest, type CoreFail } from '@/lib/core/request';
import type { CoreBluena, CoreCollectResult, CoreFolderAdd, CoreFolderCreate } from './coreTypes';
import { diffShelf, fromShelf, isServerId, remapFolderIds } from './shelfSync';
import type { BRes, BluenaFail, BluenaFailCode, BluenaStore, Kept } from './store';

/**
 * The Bluena store over the core's HTTP API (design: COLLECT-FOLDERS.md §5; routes in apps/core/src/bluena). The member's bearer token comes from lib/core/session.ts.
 * It remembers the versions the core last told it and sends them as If-Match, so an edit made on another device answers 409 STALE_VERSION (the screen then reloads and says
 * 「さいしんにしてね」). Idempotency-Key per keep: a retry never keeps twice.
 */
type Fetcher = { fetchImpl?: typeof fetch; baseUrl?: string; token?: () => string | null; devUser?: () => string | null };

const KNOWN: BluenaFailCode[] = ['STALE_VERSION', 'BAG_FULL', 'SAVED_LIMIT', 'FOLDER_LIMIT', 'FOLDER_FULL', 'NOT_EMPTY', 'NOT_FOUND', 'FOR_SALE', 'OWN_WORK', 'UNAUTHENTICATED', 'FEATURE_DISABLED'];
/** the core's error -> the screen's error (no connection = NETWORK; an unknown code = OTHER) */
export function mapFail(e: CoreFail): BluenaFail {
  if (e.status === 0 || e.code === 'UPSTREAM_UNAVAILABLE') return { code: 'NETWORK', status: 0 };
  return { code: (KNOWN as string[]).includes(e.code) ? (e.code as BluenaFailCode) : e.status === 401 ? 'UNAUTHENTICATED' : 'OTHER', status: e.status };
}
const newKey = () => `kp-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`}`;

export function createCoreBluenaStore(o: Fetcher = {}): BluenaStore {
  const ver = { list: 1, folders: new Map<string, number>() };
  const call = async <T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, headers?: Record<string, string>): Promise<BRes<T>> => {
    const r = await coreRequest<T>(method, path, body, { ...o, headers });
    return r.ok ? { ok: true, value: r.value } : { ok: false, error: mapFail(r.error) };
  };
  const take = (d: CoreBluena) => { ver.list = d.listVersion; ver.folders = new Map(d.folders.map((f) => [f.id, f.version])); };

  const load = async (): Promise<BRes<CollectionSource>> => {
    const r = await call<CoreBluena>('GET', '/v1/me/bluena');
    if (!r.ok) return r;
    take(r.value);
    return { ok: true, value: fromShelf(r.value) };
  };
  const keep = async (body: { messageId?: string; workId?: string }): Promise<BRes<Kept>> => {
    const r = await call<CoreCollectResult>('POST', '/v1/me/collects', body, { 'idempotency-key': newKey() });
    return r.ok ? { ok: true, value: { state: r.value.already ? 'already' : 'saved' } } : r;
  };
  const ifm = (folder: string) => (ver.folders.has(folder) ? { 'if-match': String(ver.folders.get(folder)) } : undefined);

  const commit = async (prev: CollectionSource, next: CollectionSource): Promise<BRes<CollectionSource>> => {
    const ids = new Map<string, string>(); // a local folder id -> the core's id
    const real = (id: string) => ids.get(id) ?? id;
    for (const op of diffShelf(prev, next)) {
      let r: BRes<unknown>;
      switch (op.op) {
        case 'create': {
          r = await call<CoreFolderCreate>('POST', '/v1/me/collect-folders', { title: op.title }, { 'idempotency-key': newKey(), 'if-match': String(ver.list) });
          if (r.ok) { const v = r.value as CoreFolderCreate; ids.set(op.localId, v.folder.id); ver.list = v.listVersion; ver.folders.set(v.folder.id, v.folder.version); }
          break;
        }
        case 'rename': {
          r = await call<{ version: number }>('PATCH', `/v1/me/collect-folders/${real(op.id)}`, { title: op.title }, ifm(real(op.id)));
          if (r.ok) ver.folders.set(real(op.id), (r.value as { version: number }).version);
          break;
        }
        case 'delete': {
          r = await call<void>('DELETE', `/v1/me/collect-folders/${op.id}`, undefined, { 'if-match': String(ver.folders.get(op.id) ?? 0) });
          if (r.ok) { ver.folders.delete(op.id); ver.list += 1; }
          break;
        }
        case 'order': {
          r = await call<{ listVersion: number }>('PUT', '/v1/me/collect-folders/order', { ids: op.ids.map(real) }, { 'if-match': String(ver.list) });
          if (r.ok) ver.list = (r.value as { listVersion: number }).listVersion;
          break;
        }
        case 'add': {
          r = await call<CoreFolderAdd>('POST', `/v1/me/collect-folders/${real(op.folder)}/items`, { itemId: op.itemId, at: op.at }, ifm(real(op.folder)));
          if (r.ok) ver.folders.set(real(op.folder), (r.value as CoreFolderAdd).folder.version);
          break;
        }
        case 'remove': {
          r = await call<{ version: number }>('DELETE', `/v1/me/collect-folders/${real(op.folder)}/items/${op.itemId}`, undefined, ifm(real(op.folder)));
          if (r.ok) ver.folders.set(real(op.folder), (r.value as { version: number }).version);
          break;
        }
        case 'itemOrder': {
          r = await call<{ version: number }>('PUT', `/v1/me/collect-folders/${real(op.folder)}/items/order`, { ids: op.ids }, ifm(real(op.folder)));
          if (r.ok) ver.folders.set(real(op.folder), (r.value as { version: number }).version);
          break;
        }
      }
      if (!r.ok) return r;
    }
    return { ok: true, value: remapFolderIds(next, ids) };
  };

  return {
    load,
    collectMessage: (messageId) => keep({ messageId }),
    collectWork: (workId) => keep({ workId }),
    commit,
    deleteWork: async (workId) => {
      if (!isServerId(workId)) return { ok: true, value: undefined };
      return call<void>('DELETE', `/v1/works/${workId}`);
    },
  };
}
