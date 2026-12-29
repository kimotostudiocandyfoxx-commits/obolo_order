/**
 * The collection model behind the seated browser (re-exported from domeBrowse.ts). Pure, immutable operations (each returns a new library), tested.
 *
 * Rules (owner 2026-12-20): the system never restricts what goes into which folder. The user creates, names and orders folders and puts ANY content
 * (art, songs, own works, from any planet) into ANY of them; an item may live in several folders (a folder entry is only a REFERENCE: removing it from a
 * folder never deletes the work or un-collects it). Several contents can be bundled into ONE round item (a bundle, max 24).
 * The two fixed rows (つくった もの, あつめた もの) are the automatic defaults: derived from the collected list by a rule, newest collected first,
 * cannot be deleted, renamed or edited, but their items can be copied into user folders. User folders keep the user's order (new entries go to the front).
 * The data here is the lab mock; the core tables for M3 are sketched in design/spec/moon-core/COLLECT-FOLDERS.md. Nothing calls the core.
 */
export type BrowseKind = 'art' | 'song';
/** a work as the browser draws it; `bundle` is a view-only kind (a round item made of members) */
export type BrowseItem = {
  id: string; title: string; kind: BrowseKind | 'bundle';
  /** the picture (art) or the cover (song) */
  imageUrl?: string; audioUrl?: string; author: string;
  /** where it was collected ('own' = the user's own work); smart folders match on this */
  planet?: string;
  /** made by the user (shows a tiny mark); undefined = collected from someone else */
  mine?: boolean;
  /** own works from the core: never flown / flown / taken back (lib/bluena/api.ts canFly) */
  fly?: 'ready' | 'posted' | 'back';
  /** the maker (the core's user id) */
  authorId?: string;
  /** bundle view only: the members (the cover is a collage of the first 4) */
  members?: BrowseItem[];
  /** the cache key of the drawn cover (a bundle's changes with its members) */
  ver?: string;
  /** storage this work uses (bytes); a bundle's is the sum of its members */
  bytes?: number;
  /** a work made in a Bati creation chat: the thread it came from and its version number (V1, V2...) */
  threadId?: string; version?: number;
  /** bundle view only: 'versions' = the auto bundle of one creation thread (members newest first); the id of the cover member; the latest version number (the 'V3' mark) */
  bundleKind?: BundleKind; coverId?: string;
  /** shown as a small 'V2' mark: a version bundle (its latest number) or a member of an opened version bundle */
  vmark?: number;
};
/** 'plain' = the user's own bundle (max 24); 'versions' = the automatic bundle of one creation thread (VERSION-BUNDLES.md): no cap, newest first, cannot be nested or reordered */
export type BundleKind = 'plain' | 'versions';
export type ItemRef = { t: 'item'; workId: string; addedAt: number };
export type BundleRef = { t: 'bundle'; id: string; title?: string; items: ItemRef[]; addedAt: number; kind?: BundleKind };
/** the id prefix of a versions bundle (derived from a creation thread) */
export const VB = 'vb-';
export type Entry = ItemRef | BundleRef;
/** the automatic rows are chosen by ORIGIN: 'made' = everything the user MADE (all of it is made through Bati; creation threads group into version bundles), 'collected' = works of OTHER people collected from the planets. `icon` = the label's kind icon. */
export type SmartRule = { kind?: BrowseKind; planet?: string; origin?: 'made' | 'collected'; icon?: string };
/** the two fixed rows (owner 2026-12-21): they sit at the BOTTOM (the list grows upward), cannot be renamed, deleted or reordered; everything else is user rows */
export const MADE_ROW = 'made', COLLECTED_ROW = 'collected';
export const MADE_ROW_TITLE = 'つくった もの', COLLECTED_ROW_TITLE = 'あつめた もの';
/** the rows are stored bottom first (index 0 = the bottom-most row); both presentations start at the bottom and list upward. The dome lays them out top-down, so it takes them reversed. */
export const bottomUp = <T,>(a: readonly T[]): T[] => a.slice().reverse();
export type LibFolder = { id: string; title: string; kind: 'smart' | 'user'; rule?: SmartRule; /** smart folders ignore this (derived) */ items: Entry[] };
/** the whole library: the works (by id), the collected list (what the user keeps), the folders in order, and a counter for new ids */
export interface CollectionSource { works: BrowseItem[]; collected: ItemRef[]; folders: LibFolder[]; seq: number; /** creation threads (title, pinned cover); a thread with 2+ works is shown as one versions bundle `vb-<thread>` in the smart folders */ threads?: Record<string, { title: string; cover?: string }> }
/** what the renderer draws: a folder with its entries as items */
export type BrowseFolder = { id: string; kind: 'smart' | 'user'; title: string; /** the label's planet icon ('folder' for a user folder) */ planet: string; items: BrowseItem[]; /** shown dimmed: an empty folder in a planet view's edit mode */ dim?: boolean };

export const MAX_BUNDLE = 24;
/** Bluena limits (owner 2026-12-20): up to 888 user folders per user, up to 8888 saved (collected) works per user in total, up to 8888 entries per folder.
 *  They are generous on purpose: the makers pay the storage. EXHIBITION is a different thing (88 per planet, not handled here). */
export const FOLDER_MAX = 888;
export const SAVED_MAX = 8888;
export const FOLDER_ITEMS_MAX = 8888;
/** can one more work be saved (collected)? The collect itself is the core's; the lab asks this before offering it. */
export const canSave = (l: CollectionSource) => l.collected.length < SAVED_MAX;
export const UNDO_MS = 5000;
export const entryKey = (e: Entry) => (e.t === 'item' ? e.workId : e.id);
const clone = (l: CollectionSource): CollectionSource => ({ ...l, threads: l.threads ? Object.fromEntries(Object.entries(l.threads).map(([k, v]) => [k, { ...v }])) : undefined, collected: l.collected.slice(), folders: l.folders.map((f) => ({ ...f, items: f.items.map((e) => (e.t === 'bundle' ? { ...e, items: e.items.slice() } : e)) })) });
export type Res = { lib: CollectionSource; ok: boolean; reason?: string };
const no = (lib: CollectionSource, reason: string): Res => ({ lib, ok: false, reason });
const find = (l: CollectionSource, id: string) => l.folders.find((f) => f.id === id);

// ---- views ----
const workMap = (l: CollectionSource) => new Map(l.works.map((w) => [w.id, w]));
/** the entries of a folder: smart = derived from the collected list (newest first), user = its own order */
export function entriesOf(l: CollectionSource, f: LibFolder): Entry[] {
  if (f.kind === 'user') return f.items;
  const wm = workMap(l), r = f.rule ?? {};
  const hit = l.collected.filter((c) => { const w = wm.get(c.workId); return !!w && (!r.kind || w.kind === r.kind) && (!r.planet || w.planet === r.planet) && (!r.origin || (r.origin === 'made') === !!w.mine); });
  // the works of one creation thread (2 or more) are ONE versions bundle at the place of their newest, members newest version first
  const by = new Map<string, ItemRef[]>();
  for (const c of hit) { const t = wm.get(c.workId)!.threadId; if (t) by.set(t, [...(by.get(t) ?? []), c]); }
  const out: Entry[] = [];
  for (const c of hit.slice().sort((a, b) => b.addedAt - a.addedAt)) {
    const t = wm.get(c.workId)!.threadId, grp = t ? by.get(t)! : null;
    if (!t || !grp || grp.length < 2) { out.push(c); continue; }
    if (out.some((e) => e.t === 'bundle' && e.id === `${VB}${t}`)) continue;
    const items = grp.slice().sort((a, b) => (wm.get(b.workId)!.version ?? 0) - (wm.get(a.workId)!.version ?? 0));
    out.push({ t: 'bundle', id: `${VB}${t}`, title: l.threads?.[t]?.title, kind: 'versions', items, addedAt: Math.max(...grp.map((g) => g.addedAt)) });
  }
  return out;
}
/** the browser's rows. A work that no longer exists (a deleted seller's work) simply disappears from every folder. `open` shows one bundle's members instead of its folder. */
export function viewOf(l: CollectionSource, open: { folder: string; bundle: string } | null = null): BrowseFolder[] {
  const wm = workMap(l);
  const item = (r: ItemRef) => wm.get(r.workId) ?? null;
  return l.folders.map((f) => {
    let es = entriesOf(l, f);
    let openV = false;
    if (open && open.folder === f.id) {
      const b = es.find((e): e is BundleRef => e.t === 'bundle' && e.id === open.bundle);
      if (b) { es = b.items; openV = b.kind === 'versions'; }
    }
    const items: BrowseItem[] = [];
    for (const e of es) {
      if (e.t === 'item') { const w = item(e); if (w) items.push(openV ? { ...w, vmark: w.version } : w); }
      else {
        const members = e.items.map(item).filter((w): w is BrowseItem => !!w);
        if (!members.length) continue;
        const versions = e.kind === 'versions', t = versions ? e.id.slice(VB.length) : '';
        const cover = versions ? (members.find((m) => m.id === l.threads?.[t]?.cover) ?? members[0]).id : undefined;
        const latest = versions ? Math.max(...members.map((m) => m.version ?? 0)) : undefined;
        items.push({
          id: e.id, title: e.title ?? 'まとめ', kind: 'bundle', author: '', members, bytes: members.reduce((a, m) => a + (m.bytes ?? 0), 0),
          ...(versions ? { bundleKind: 'versions' as const, coverId: cover, vmark: latest, threadId: t } : {}),
          ver: versions ? `${e.id}|v|${cover}|${members.length}|${latest}` : `${e.id}|${members.slice(0, 4).map((m) => m.id).join(',')}|${members.length}`,
        });
      }
    }
    return { id: f.id, kind: f.kind, title: f.title, planet: f.kind === 'user' ? 'folder' : f.rule?.icon ?? f.rule?.planet ?? 'folder', items };
  });
}
/** the bundle collage: which images to draw (the first four members that have one) */
export const collageOf = (b: BrowseItem): BrowseItem[] => {
  // a versions bundle shows ONE picture: its cover (the pinned version, else the latest)
  if (b.bundleKind === 'versions') { const c = (b.members ?? []).find((m) => m.id === b.coverId) ?? (b.members ?? [])[0]; return c?.imageUrl ? [c] : []; }
  return (b.members ?? []).filter((m) => !!m.imageUrl).slice(0, 4);
};

// ---- folder ops ----
export function createFolder(l: CollectionSource, title: string): Res & { id: string } {
  if (l.folders.filter((f) => f.kind === 'user').length >= FOLDER_MAX) return { ...no(l, 'folderLimit'), id: '' };
  const t = title.trim().slice(0, 12) || 'あたらしいフォルダ';
  const id = `u${l.seq + 1}`;
  const n = clone(l); n.seq++;
  const at = n.folders.findIndex((f) => f.kind === 'user');
  n.folders.splice(at < 0 ? n.folders.length : at, 0, { id, title: t, kind: 'user', items: [] }); // right above the fixed rows (the bottom side)
  return { lib: n, ok: true, id };
}
export function renameFolder(l: CollectionSource, id: string, title: string): Res {
  const f = find(l, id); const t = title.trim().slice(0, 12);
  if (!f) return no(l, 'missing'); if (f.kind !== 'user') return no(l, 'smart'); if (!t) return no(l, 'empty');
  const n = clone(l); find(n, id)!.title = t; return { lib: n, ok: true };
}
/** only an EMPTY user folder can be deleted (its works stay collected) */
export function deleteFolder(l: CollectionSource, id: string): Res {
  const f = find(l, id);
  if (!f) return no(l, 'missing'); if (f.kind !== 'user') return no(l, 'smart'); if (f.items.length) return no(l, 'notEmpty');
  const n = clone(l); n.folders = n.folders.filter((x) => x.id !== id); return { lib: n, ok: true };
}
export function moveFolder(l: CollectionSource, id: string, toIndex: number): Res {
  const i = l.folders.findIndex((f) => f.id === id);
  if (i < 0) return no(l, 'missing');
  const n = clone(l); const [f] = n.folders.splice(i, 1);
  n.folders.splice(Math.max(0, Math.min(n.folders.length, toIndex)), 0, f);
  return { lib: n, ok: true };
}

// ---- entry ops (user folders only; a smart folder can only be a SOURCE) ----
const idx = (f: LibFolder, key: string) => f.items.findIndex((e) => entryKey(e) === key);
/** put a work into a folder (a reference; at the front by default). Duplicates at the top level of one folder are refused. */
export function addToFolder(l: CollectionSource, folderId: string, workId: string, now: number, at = 0): Res {
  const f = find(l, folderId);
  if (!f) return no(l, 'missing'); if (f.kind !== 'user') return no(l, 'smart');
  if (!l.works.some((w) => w.id === workId)) return no(l, 'noWork');
  if (idx(f, workId) >= 0) return no(l, 'dup');
  if (f.items.length >= FOLDER_ITEMS_MAX) return no(l, 'folderFull');
  const n = clone(l); find(n, folderId)!.items.splice(Math.max(0, Math.min(f.items.length, at)), 0, { t: 'item', workId, addedAt: now });
  return { lib: n, ok: true };
}
/** take an entry out of a user folder; the work stays collected and in its other folders */
export function removeFromFolder(l: CollectionSource, folderId: string, key: string): Res {
  const f = find(l, folderId);
  if (!f) return no(l, 'missing'); if (f.kind !== 'user') return no(l, 'smart');
  const i = idx(f, key); if (i < 0) return no(l, 'missing');
  const n = clone(l); find(n, folderId)!.items.splice(i, 1); return { lib: n, ok: true };
}
export function reorderEntry(l: CollectionSource, folderId: string, key: string, toIndex: number): Res {
  const f = find(l, folderId);
  if (!f) return no(l, 'missing'); if (f.kind !== 'user') return no(l, 'smart');
  const i = idx(f, key); if (i < 0) return no(l, 'missing');
  const n = clone(l); const g = find(n, folderId)!; const [e] = g.items.splice(i, 1); g.items.splice(Math.max(0, Math.min(g.items.length, toIndex)), 0, e);
  return { lib: n, ok: true };
}
/** drag an item to another folder: 'copy' (default; the item lives in both) or 'move' (leaves a user source folder; a smart source can only be copied from).
 *  A bundle copies as a new bundle with the same members. `fromBundle` = the item is dragged out of that bundle of the source folder. */
export function placeEntry(l: CollectionSource, o: { from: string; key: string; to: string; mode: 'copy' | 'move'; now: number; fromBundle?: string }): Res {
  const src = find(l, o.from), dst = find(l, o.to);
  if (!src || !dst) return no(l, 'missing'); if (dst.kind !== 'user') return no(l, 'smart');
  const entries = entriesOf(l, src);
  const bundle = o.fromBundle ? entries.find((e): e is BundleRef => e.t === 'bundle' && e.id === o.fromBundle) : undefined;
  const e = bundle ? bundle.items.find((x) => x.workId === o.key) : entries.find((x) => entryKey(x) === o.key);
  if (!e) return no(l, 'missing');
  if (dst.items.length >= FOLDER_ITEMS_MAX && o.from !== o.to) return no(l, 'folderFull');
  let n = clone(l);
  if (e.t === 'item') {
    if (idx(find(n, o.to)!, e.workId) >= 0) { if (o.from === o.to) return no(l, 'same'); return no(l, 'dup'); }
    find(n, o.to)!.items.unshift({ t: 'item', workId: e.workId, addedAt: o.now });
  } else {
    const nid = `b${n.seq + 1}`; n.seq++;
    find(n, o.to)!.items.unshift({ t: 'bundle', id: nid, title: e.title, items: e.items.map((x) => ({ ...x })), addedAt: o.now });
  }
  const leaves = o.mode === 'move' && src.kind === 'user' && o.from !== o.to;
  if (bundle && (leaves || o.from === o.to)) n = unbundleRaw(n, o.from, bundle.id, o.key, false);
  else if (leaves) n = removeRaw(n, o.from, o.key);
  return { lib: n, ok: true };
}
function removeRaw(l: CollectionSource, folderId: string, key: string): CollectionSource {
  const f = find(l, folderId)!; const i = idx(f, key); if (i >= 0) f.items.splice(i, 1); return l;
}
/** the members of a bundle may drop to 1 or 0: the bundle dissolves into its remaining item */
function settleBundle(f: LibFolder, bi: number) {
  const b = f.items[bi] as BundleRef;
  if (b.items.length === 0) f.items.splice(bi, 1);
  else if (b.items.length === 1) f.items.splice(bi, 1, b.items[0]);
}
function unbundleRaw(l: CollectionSource, folderId: string, bundleId: string, workId: string, place: boolean): CollectionSource {
  const f = find(l, folderId)!; const bi = f.items.findIndex((e) => e.t === 'bundle' && e.id === bundleId);
  if (bi < 0) return l;
  const b = f.items[bi] as BundleRef; const k = b.items.findIndex((x) => x.workId === workId);
  if (k < 0) return l;
  const [it] = b.items.splice(k, 1);
  if (place && idx(f, it.workId) < 0) f.items.splice(bi + 1, 0, it);
  settleBundle(f, bi);
  return l;
}
/** drag an item out of a bundle: it becomes a plain item right after the bundle */
export function unbundle(l: CollectionSource, folderId: string, bundleId: string, workId: string): Res {
  const f = find(l, folderId);
  if (!f) return no(l, 'missing'); if (f.kind !== 'user') return no(l, 'smart');
  const b = f.items.find((e): e is BundleRef => e.t === 'bundle' && e.id === bundleId);
  if (!b || !b.items.some((x) => x.workId === workId)) return no(l, 'missing');
  return { lib: unbundleRaw(clone(l), folderId, bundleId, workId, true), ok: true };
}
/** dissolve a whole bundle back into its items */
export function dissolveBundle(l: CollectionSource, folderId: string, bundleId: string): Res {
  const f = find(l, folderId);
  if (!f) return no(l, 'missing'); if (f.kind !== 'user') return no(l, 'smart');
  const n = clone(l); const g = find(n, folderId)!; const bi = g.items.findIndex((e) => e.t === 'bundle' && e.id === bundleId);
  if (bi < 0) return no(l, 'missing');
  const b = g.items[bi] as BundleRef;
  g.items.splice(bi, 1, ...b.items.filter((x) => idx(g, x.workId) < 0));
  return { lib: n, ok: true };
}
/** drop item `a` ON `b` (both in one user folder): a bundle forms at b's place with [b, a]; dropping on a bundle adds to it; a bundle dropped on an item takes the item in */
export function makeBundle(l: CollectionSource, folderId: string, aKey: string, bKey: string, now: number): Res {
  const f = find(l, folderId);
  if (!f) return no(l, 'missing'); if (f.kind !== 'user') return no(l, 'smart');
  const ai = idx(f, aKey), bi = idx(f, bKey);
  if (ai < 0 || bi < 0 || ai === bi) return no(l, 'missing');
  const a = f.items[ai], b = f.items[bi];
  const n = clone(l); const g = find(n, folderId)!;
  const A = g.items[ai], B = g.items[bi];
  if (B.t === 'bundle' && A.t === 'item') {
    if (B.items.length >= MAX_BUNDLE) return no(l, 'full');
    B.items.push(A); g.items.splice(ai, 1);
  } else if (A.t === 'bundle' && B.t === 'item') {
    if (A.items.length >= MAX_BUNDLE) return no(l, 'full');
    A.items.push(B); g.items.splice(bi, 1);
  } else if (A.t === 'item' && B.t === 'item') {
    const id = `b${n.seq + 1}`; n.seq++;
    g.items.splice(bi, 1, { t: 'bundle', id, items: [B, A], addedAt: now });
    g.items.splice(g.items.findIndex((e) => entryKey(e) === aKey), 1);
  } else return no(l, 'bundleOnBundle');
  void a; void b;
  return { lib: n, ok: true };
}
/** drop an item from ANOTHER folder (or a smart one) onto a bundle / item of a user folder: it joins the bundle without leaving its source */
export function addToBundle(l: CollectionSource, folderId: string, bundleId: string, workId: string): Res {
  const f = find(l, folderId);
  if (!f) return no(l, 'missing'); if (f.kind !== 'user') return no(l, 'smart');
  const b = f.items.find((e): e is BundleRef => e.t === 'bundle' && e.id === bundleId);
  if (!b) return no(l, 'missing'); if (b.items.length >= MAX_BUNDLE) return no(l, 'full');
  if (b.items.some((x) => x.workId === workId)) return no(l, 'dup');
  if (!l.works.some((w) => w.id === workId)) return no(l, 'noWork');
  const n = clone(l); (find(n, folderId)!.items.find((e) => e.t === 'bundle' && e.id === bundleId) as BundleRef).items.push({ t: 'item', workId, addedAt: 0 });
  return { lib: n, ok: true };
}

// ---- version bundles and storage (VERSION-BUNDLES.md): the works of one creation thread, deletes that really free storage ----
const settle = (f: LibFolder) => {
  for (let i = f.items.length - 1; i >= 0; i--) { const e = f.items[i]; if (e.t === 'bundle') settleBundle(f, i); }
};
/** remove works for good (the creator deletes them): out of the works, the collected list, every folder and bundle; a bundle left with 1 / 0 dissolves; a pinned cover that is gone is forgotten */
export function deleteWorks(l: CollectionSource, ids: readonly string[]): Res {
  const gone = new Set(ids);
  if (!ids.length || !l.works.some((w) => gone.has(w.id))) return no(l, 'missing');
  const n = clone(l);
  n.works = n.works.filter((w) => !gone.has(w.id));
  n.collected = n.collected.filter((c) => !gone.has(c.workId));
  for (const f of n.folders) {
    f.items = f.items.filter((e) => e.t === 'bundle' || !gone.has(e.workId));
    for (const e of f.items) if (e.t === 'bundle') e.items = e.items.filter((x) => !gone.has(x.workId));
    settle(f);
  }
  if (n.threads) for (const [t, v] of Object.entries(n.threads)) { if (v.cover && gone.has(v.cover)) delete v.cover; if (!n.works.some((w) => w.threadId === t)) delete n.threads[t]; }
  return { lib: n, ok: true };
}
const threadOf = (bundleId: string) => (bundleId.startsWith(VB) ? bundleId.slice(VB.length) : '');
/** the versions of a thread (a `vb-` bundle id), newest first */
export const versionsOf = (l: CollectionSource, bundleId: string): BrowseItem[] => { const t = threadOf(bundleId); return l.works.filter((w) => w.threadId === t).sort((a, b) => (b.version ?? 0) - (a.version ?? 0)); };
/** the cover work of a versions bundle: the pinned one, else the latest */
export const coverOf = (l: CollectionSource, bundleId: string): string | undefined => { const t = threadOf(bundleId), v = versionsOf(l, bundleId); return (l.threads?.[t]?.cover && v.some((w) => w.id === l.threads![t].cover) ? l.threads![t].cover : v[0]?.id); };
export function pinCover(l: CollectionSource, bundleId: string, workId: string): Res {
  const t = threadOf(bundleId); if (!t || !versionsOf(l, bundleId).some((w) => w.id === workId)) return no(l, 'missing');
  const n = clone(l); n.threads = { ...(n.threads ?? {}), [t]: { title: n.threads?.[t]?.title ?? '', ...(n.threads?.[t] ?? {}), cover: workId } }; return { lib: n, ok: true };
}
/** what a delete would free: how many works and how many bytes (shown in the confirm sheet) */
export type Plan = { ids: string[]; count: number; bytes: number };
const planOf = (l: CollectionSource, ids: string[]): Plan => { const wm = workMap(l); return { ids, count: ids.length, bytes: ids.reduce((a, id) => a + (wm.get(id)?.bytes ?? 0), 0) }; };
export const planDeleteVersion = (l: CollectionSource, workId: string): Plan => planOf(l, l.works.some((w) => w.id === workId) ? [workId] : []);
export const planKeepOnly = (l: CollectionSource, bundleId: string, workId: string): Plan => planOf(l, versionsOf(l, bundleId).filter((w) => w.id !== workId).map((w) => w.id));
export const planDeleteBundle = (l: CollectionSource, bundleId: string): Plan => planOf(l, versionsOf(l, bundleId).map((w) => w.id));
/** keep ONE favourite version and delete the rest (the rejects) in one go; the bundle dissolves into the single work */
export function keepOnly(l: CollectionSource, bundleId: string, workId: string): Res {
  if (!versionsOf(l, bundleId).some((w) => w.id === workId)) return no(l, 'missing');
  return deleteWorks(l, planKeepOnly(l, bundleId, workId).ids);
}
export const deleteVersion = (l: CollectionSource, workId: string): Res => deleteWorks(l, [workId]);
/** delete a whole versions bundle (every version) */
export const deleteVersionBundle = (l: CollectionSource, bundleId: string): Res => deleteWorks(l, planDeleteBundle(l, bundleId).ids);
/** storage: what an item or a bundle uses (bytes) */
export const sizeOf = (l: CollectionSource, key: string): number => {
  const wm = workMap(l); const w = wm.get(key); if (w) return w.bytes ?? 0;
  if (key.startsWith(VB)) return versionsOf(l, key).reduce((a, m) => a + (m.bytes ?? 0), 0);
  for (const f of l.folders) for (const e of f.items) if (e.t === 'bundle' && e.id === key) return e.items.reduce((a, x) => a + (wm.get(x.workId)?.bytes ?? 0), 0);
  return 0;
};
/** the user's own storage: works they made (`mine`); what they collected from others is the makers' */
export const usedBytes = (l: CollectionSource): number => l.works.reduce((a, w) => a + (w.mine ? (w.bytes ?? 0) : 0), 0);
export type Usage = { usedBytes: number; paidBytes: number; ratio: number; over: boolean; overBytes: number };
export const usageOf = (l: CollectionSource, paidBytes: number): Usage => { const used = usedBytes(l); return { usedBytes: used, paidBytes, ratio: paidBytes > 0 ? used / paidBytes : 1, over: used > paidBytes, overBytes: Math.max(0, used - paidBytes) }; };
/** 1 GB = 1,000,000,000 bytes (M2-NOTES.md); a calm short text: '830 MB', '2.3 GB' */
export const GB = 1_000_000_000, MB = 1_000_000;
export const fmtBytes = (b: number): string => (b >= GB ? `${(b / GB).toFixed(b >= 10 * GB ? 0 : 1)} GB` : b >= MB ? `${Math.round(b / MB)} MB` : b > 0 ? `${Math.max(1, Math.round(b / 1000))} KB` : '0');
/** 'used / paid' for the meter: '2.3 / 5 GB' */
export const meterText = (u: Usage): string => `${(u.usedBytes / GB).toFixed(1)} / ${+(u.paidBytes / GB).toFixed(1)} GB`;

// ---- undo (one step, for 5 s) ----
export type Undo = { lib: CollectionSource; at: number } | null;
export const pushUndo = (prev: CollectionSource, now: number): Undo => ({ lib: prev, at: now });
export const undoLeft = (u: Undo, now: number) => (u ? Math.max(0, UNDO_MS - (now - u.at)) : 0);
export const canUndo = (u: Undo, now: number) => undoLeft(u, now) > 0;

// ---- adapter point for the future core data (M3: collect_folders / collect_folder_items / bundles; see COLLECT-FOLDERS.md). Nothing calls the core yet. ----
export type CoreWork = { id: string; title: string; cover?: string; audio?: string; authorName?: string; kind?: string; planet?: string; collectedAt?: number };
export type CoreFolderLike = {
  id: string; name: string; kind?: 'smart' | 'user' | string; rule?: SmartRule;
  /** in folder order: a work, or a bundle of works */
  entries?: ({ work: CoreWork; addedAt?: number } | { bundle: { id: string; title?: string; works: CoreWork[] }; addedAt?: number })[];
  /** legacy shape: just the works */
  works?: CoreWork[];
};
export function fromCoreFolders(rows: CoreFolderLike[]): CollectionSource {
  const works = new Map<string, BrowseItem>();
  const collected = new Map<string, ItemRef>();
  const add = (w: CoreWork) => {
    if (!works.has(w.id)) works.set(w.id, { id: w.id, title: w.title, kind: w.kind === 'song' || w.audio ? 'song' : 'art', imageUrl: w.cover, audioUrl: w.audio, author: w.authorName ?? '', planet: w.planet });
    if (!collected.has(w.id)) collected.set(w.id, { t: 'item', workId: w.id, addedAt: w.collectedAt ?? 0 });
  };
  const folders: LibFolder[] = rows.map((r) => {
    const kind = r.kind === 'smart' ? 'smart' : 'user';
    const entries: Entry[] = [];
    for (const e of r.entries ?? (r.works ?? []).map((work): { work: CoreWork; addedAt?: number } => ({ work }))) {
      if ('work' in e) { add(e.work); entries.push({ t: 'item', workId: e.work.id, addedAt: e.addedAt ?? e.work.collectedAt ?? 0 }); }
      else { e.bundle.works.forEach(add); entries.push({ t: 'bundle', id: e.bundle.id, title: e.bundle.title, items: e.bundle.works.map((w) => ({ t: 'item', workId: w.id, addedAt: 0 })), addedAt: e.addedAt ?? 0 }); }
    }
    return { id: r.id, title: r.name, kind, rule: r.rule, items: kind === 'smart' ? [] : entries };
  });
  return { works: [...works.values()], collected: [...collected.values()], folders, seq: 1000 };
}

// ---- mock library (lab): the two fixed rows (made by you: 3 version bundles + your 12 own works; collected from others: Jupiter art 40, Mercury songs 25, Mars 16) + user folders with mixed content and two bundles ----
const ART_PICS = ['cover-moon', 'cover-sakura', 'cover-ocean', 'cover-forest', 'cover-candy', 'cover-dawn', 'cover-space', 'cover-city', 'cover-fire', 'cover-rain'].map((n) => `/art/${n}.jpg`)
  .concat(['/art/mercury-island.jpg', '/art/mars-sky-canyon.jpg', '/art/mars-sky-city.jpg', '/art/mars-studio.jpg', '/art/mercury-sea.jpg', '/art/saturn-island.webp']);
const CAST = ['bossg', 'brother', 'croco', 'ebi', 'freezy', 'gari', 'hatg', 'hipokin', 'ika', 'kaiser', 'kani', 'kimorin', 'longg', 'mikie', 'monban', 'onimonk', 'sapon', 'shari', 'sister', 'uni'];
const WHO = ['ミオ', 'ソラ', 'ハル', 'ナギ', 'リン', 'カイ', 'ユズ', 'レン', 'アオイ', 'モモ', 'シオン', 'ツムギ'];
const ART_T = ['あさやけ', 'ねむる森', 'ゆめの海', 'さくら道', 'ほしのまち', 'あめあがり', 'ひなた', 'つきのうえ', 'かくれんぼ', 'あまいくも'];
const SONG_T = ['ひかりのうた', 'ミルクの夜', 'ぽんぽん', 'ゆらゆら', 'とおい星', 'おひさま', 'ことり', 'さんぽ道', 'あおいろ', 'ねがいごと'];
const HOUR = 3_600_000;
const shelfByteHash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
/** `nFolders` = how many folders in all (3 smart first, then user folders; 1..8; 8 adds a 200-item user folder) */
export function mockCollection(nFolders = 5, now = 1_766_000_000_000, withVersions = true, manyVersions = false): CollectionSource {
  const art = (pre: string, n: number, off: number, planet: string, who?: string): BrowseItem[] => Array.from({ length: n }, (_, i) => ({ id: `${pre}${i}`, title: `${ART_T[(i + off) % ART_T.length]}${i >= ART_T.length ? ` ${Math.floor(i / ART_T.length) + 1}` : ''}`, kind: 'art' as const, imageUrl: ART_PICS[(i + off) % ART_PICS.length], author: who ?? WHO[(i * 5 + off) % WHO.length], planet }));
  const songs: BrowseItem[] = Array.from({ length: 25 }, (_, i) => {
    const key = CAST[i % CAST.length], n = i >= CAST.length ? 3 : 2; // every cast member has jacket-2 / song-2 and jacket-3 / song-3
    return { id: `s${i}`, title: `${SONG_T[i % SONG_T.length]}${i >= SONG_T.length ? ` ${Math.floor(i / SONG_T.length) + 1}` : ''}`, kind: 'song' as const, imageUrl: `/planets/cast/${key}/jacket-${n}.webp`, audioUrl: `/planets/cast/${key}/song-${n}.mp3`, author: WHO[(i * 7) % WHO.length], planet: 'mercury' };
  });
  const big = nFolders >= 8 ? art('g', 200, 2, 'jupiter') : [];
  const works = [...art('a', 40, 0, 'jupiter'), ...songs, ...art('o', 12, 3, 'own', 'あなた'), ...art('m', 16, 11, 'mars'), ...big];
  const OWN_PLANETS = ['jupiter', 'mercury', 'moon'];
  works.filter((w) => w.id.startsWith('o')).forEach((w, i) => { w.planet = OWN_PLANETS[i % 3]; w.mine = true; }); // your own works were made on a planet
  // each work belongs to a planet for the per-planet views: pictures -> Jupiter, songs -> Mercury, the Moon's own (mars-style art in the mock) -> the Moon
  for (const w of works) if (w.id.startsWith('a') || w.id.startsWith('g')) w.planet = 'jupiter'; else if (w.id.startsWith('s')) w.planet = 'mercury'; else if (w.id.startsWith('m')) w.planet = 'moon';
  for (const w of works) w.bytes = (w.kind === 'song' ? 6_000_000 : 3_000_000) + (shelfByteHash(w.id) % 4_000_000);
  const threads: Record<string, { title: string; cover?: string }> = {};
  if (withVersions) {
    // 3 creation threads made with Bati: V1..V4 each (sizes in MB), the newest version collected last = first in the folder
    const mk = (t: string, title: string, kind: 'art' | 'song', mbs: number[], pics: string[], audio?: string[]) => {
      threads[t] = { title };
      mbs.forEach((mb, i) => works.push({ id: `${t}-${i + 1}`, title: `${title} V${i + 1}`, kind, imageUrl: pics[i % pics.length], audioUrl: audio?.[i % audio.length], author: 'あなた', mine: true, threadId: t, planet: t === 't-cat' ? 'moon' : t === 't-song' ? 'mercury' : 'jupiter', version: i + 1, bytes: mb * MB }));
    };
    mk('t-cat', 'つきよのねこ', 'art', [220, 260, 310, 280], ['/art/cover-moon.jpg', '/art/cover-dawn.jpg', '/art/cover-forest.jpg', '/art/cover-candy.jpg']);
    mk('t-song', 'ねむるうた', 'song', [90, 96, 110, 104], ['/planets/cast/ebi/jacket-2.webp', '/planets/cast/kani/jacket-2.webp', '/planets/cast/ika/jacket-3.webp', '/planets/cast/uni/jacket-2.webp'], ['/planets/cast/ebi/song-2.mp3']);
    mk('t-sea', 'ゆめのうみ', 'art', [180, 200, 240, 210], ['/art/cover-ocean.jpg', '/art/mercury-sea.jpg', '/art/cover-rain.jpg', '/art/cover-space.jpg']);
    if (manyVersions) mk('t-many', 'たくさん つくった', 'art', Array.from({ length: 12 }, (_, i) => 90 + i * 7), ['/art/cover-moon.jpg', '/art/cover-sakura.jpg', '/art/cover-ocean.jpg', '/art/cover-forest.jpg', '/art/cover-candy.jpg', '/art/cover-dawn.jpg']);
    for (const w of works) if (w.mine && !w.threadId) w.bytes = 4 * MB;
  }
  const collected: ItemRef[] = works.map((w, i) => ({ t: 'item', workId: w.id, addedAt: w.threadId ? now + (w.version ?? 0) * HOUR : now - i * HOUR }));
  const ref = (id: string, i = 0): ItemRef => ({ t: 'item', workId: id, addedAt: now - i * HOUR });
  const mix = ['a3', 's2', 'm1', 'o0', 'a11', 's9', 'm5', 'a20', 's14', 'o4'];
  const user: LibFolder[] = ([
    { id: 'u-fav', title: 'おきにいり', kind: 'user', items: [
      { t: 'bundle', id: 'b-sea', title: 'うみいろ', addedAt: now, items: ['a2', 'm4', 'a14', 'a22', 'm9'].map((id, i) => ref(id, i)) },
      ref('s0'), ref('a5'), ref('m0'), ...mix.slice(0, 5).map((id, i) => ref(id, i)),
      { t: 'bundle', id: 'b-night', title: 'よるのきょく', addedAt: now, items: ['s3', 's4', 's5'].map((id, i) => ref(id, i)) },
      ...mix.slice(5).map((id, i) => ref(id, i)),
    ] },
    { id: 'u-sleep', title: 'ねるまえ', kind: 'user', items: ['s7', 'a8', 's12', 'm2', 'o2', 'a30'].map((id, i) => ref(id, i)) },
    { id: 'u-3', title: 'つくるとき', kind: 'user', items: ['o1', 'o5', 'a17', 's18'].map((id, i) => ref(id, i)) },
    { id: 'u-4', title: 'あたらしいの', kind: 'user', items: ['a39', 's24', 'm15'].map((id, i) => ref(id, i)) },
    { id: 'u-5', title: 'ぜんぶ', kind: 'user', items: big.map((w, i) => ref(w.id, i)) },
  ] as LibFolder[]).filter((f) => f.id !== 'u-5' || big.length);
  const smart: LibFolder[] = [
    { id: MADE_ROW, title: MADE_ROW_TITLE, kind: 'smart', rule: { origin: 'made', icon: 'bati' }, items: [] },
    { id: COLLECTED_ROW, title: COLLECTED_ROW_TITLE, kind: 'smart', rule: { origin: 'collected', icon: 'planets' }, items: [] },
  ];
  const n = Math.max(1, Math.min(8, Math.round(nFolders) || 5));
  return { works, collected, folders: [...smart, ...user].slice(0, n), seq: 100, ...(withVersions ? { threads } : {}) };
}
