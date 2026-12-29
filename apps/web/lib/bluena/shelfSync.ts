import { COLLECTED_ROW, COLLECTED_ROW_TITLE, MADE_ROW, MADE_ROW_TITLE, type BrowseItem, type CollectionSource, type Entry, type LibFolder } from '@/lib/moon3d/collectionModel';
import type { CoreBluena, CoreBluenaItem } from './coreTypes';

/**
 * Pure glue between the core's shelf (GET /v1/me/bluena) and the dome browser's CollectionSource (lib/moon3d/collectionModel.ts), and the diff that turns what the browser
 * changed (its pure folder ops) into core calls. Tested. What the core does NOT hold yet (bundles, Bati version bundles) stays local to the browser session.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isServerId = (id: string): boolean => UUID.test(id);

const browseItem = (i: CoreBluenaItem): BrowseItem => ({
  id: i.id, title: i.title, kind: i.kind, imageUrl: i.imageUrl, audioUrl: i.audioUrl, author: i.author, planet: i.planet, mine: i.source === 'made', bytes: i.bytes, ...(i.fly ? { fly: i.fly } : {}), ...(i.authorId ? { authorId: i.authorId } : {}),
});

/** the core's shelf -> the browser's library: the two fixed rows first (bottom first), then the member's folders in the core's order */
export function fromShelf(d: CoreBluena): CollectionSource {
  const all = [...d.made, ...d.collected];
  const works = all.map(browseItem);
  const collected = all.map((i) => ({ t: 'item' as const, workId: i.id, addedAt: i.at }));
  const user: LibFolder[] = d.folders.map((f) => ({ id: f.id, title: f.title, kind: 'user', items: f.items.map((id): Entry => ({ t: 'item', workId: id, addedAt: 0 })) }));
  const smart: LibFolder[] = [
    { id: MADE_ROW, title: MADE_ROW_TITLE, kind: 'smart', rule: { origin: 'made', icon: 'bati' }, items: [] },
    { id: COLLECTED_ROW, title: COLLECTED_ROW_TITLE, kind: 'smart', rule: { origin: 'collected', icon: 'planets' }, items: [] },
  ];
  return { works, collected, folders: [...smart, ...user], seq: 1000 };
}

export type SyncOp =
  | { op: 'create'; localId: string; title: string }
  | { op: 'rename'; id: string; title: string }
  | { op: 'delete'; id: string }
  | { op: 'order'; ids: string[] }
  | { op: 'add'; folder: string; itemId: string; at: number }
  | { op: 'remove'; folder: string; itemId: string }
  | { op: 'itemOrder'; folder: string; ids: string[] };

const userFolders = (l: CollectionSource) => l.folders.filter((f) => f.kind === 'user');
/** the plain work entries of a folder that the core can hold (bundles stay local; ids that are not the core's, e.g. the chat mock's `recv-…`, are skipped) */
const plain = (f: LibFolder): string[] => f.items.filter((e): e is Extract<Entry, { t: 'item' }> => e.t === 'item' && isServerId(e.workId)).map((e) => e.workId);

/**
 * What to tell the core so that its folders become `next`, given what it holds now (`prev`). Order of the calls matters and is returned in the order to run:
 * create (new folders), then per folder rename, remove, add (at the place they hold in `next`), reorder, then delete (empty ones), then the folder order.
 * Local ids of new folders are replaced by the real ones by the caller as each `create` answers.
 */
export function diffShelf(prev: CollectionSource, next: CollectionSource): SyncOp[] {
  const ops: SyncOp[] = [];
  const before = new Map(userFolders(prev).map((f) => [f.id, f]));
  const after = userFolders(next);
  for (const f of after) if (!before.has(f.id)) ops.push({ op: 'create', localId: f.id, title: f.title });
  for (const f of after) {
    const old = before.get(f.id);
    const key = f.id; // a new folder keeps its local id in the ops until its create answers
    if (old && old.title !== f.title) ops.push({ op: 'rename', id: key, title: f.title });
    const was = old ? plain(old) : [];
    const now = plain(f);
    for (const id of was) if (!now.includes(id)) ops.push({ op: 'remove', folder: key, itemId: id });
    // new entries are added from the BACK to the front so the final order equals `now` (a new entry goes to the front of the server's folder)
    const kept = was.filter((id) => now.includes(id));
    const fresh = now.filter((id) => !was.includes(id));
    for (const id of [...fresh].reverse()) ops.push({ op: 'add', folder: key, itemId: id, at: 0 });
    const wantOrder = now;
    const haveOrder = [...fresh, ...kept];
    if (wantOrder.length > 1 && wantOrder.some((id, i) => id !== haveOrder[i])) ops.push({ op: 'itemOrder', folder: key, ids: wantOrder });
  }
  for (const f of before.values()) if (!after.some((a) => a.id === f.id)) ops.push({ op: 'delete', id: f.id });
  const keptIds = after.map((f) => f.id);
  const oldOrder = userFolders(prev).map((f) => f.id).filter((id) => keptIds.includes(id));
  const newCreated = keptIds.filter((id) => !before.has(id));
  const wantFolders = keptIds;
  const haveFolders = [...newCreated, ...oldOrder]; // a created folder lands first (right above the fixed rows)
  if (wantFolders.length > 1 && wantFolders.some((id, i) => id !== haveFolders[i])) ops.push({ op: 'order', ids: wantFolders });
  return ops;
}

/** every id of `lib`'s user folders replaced through `map` (a local folder id -> the core's id) */
export function remapFolderIds(lib: CollectionSource, map: ReadonlyMap<string, string>): CollectionSource {
  if (!map.size) return lib;
  return { ...lib, folders: lib.folders.map((f) => (map.has(f.id) ? { ...f, id: map.get(f.id) as string } : f)) };
}
