/**
 * The collection model behind the seated browser (re-exported from domeBrowse.ts). Pure, immutable operations (each returns a new library), tested.
 *
 * Rules (owner 2026-12-20): the system never restricts what goes into which folder. The user creates, names and orders folders and puts ANY content
 * (art, songs, own works, from any planet) into ANY of them; an item may live in several folders (a folder entry is only a REFERENCE: removing it from a
 * folder never deletes the work or un-collects it). Several contents can be bundled into ONE round item (a bundle, max 24).
 * Smart folders (Jupiter art, Mercury songs, じぶんの作品) are the automatic defaults: derived from the collected list by a rule, newest collected first,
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
  /** bundle view only: the members (the cover is a collage of the first 4) */
  members?: BrowseItem[];
  /** the cache key of the drawn cover (a bundle's changes with its members) */
  ver?: string;
};
export type ItemRef = { t: 'item'; workId: string; addedAt: number };
export type BundleRef = { t: 'bundle'; id: string; title?: string; items: ItemRef[]; addedAt: number };
export type Entry = ItemRef | BundleRef;
export type SmartRule = { kind?: BrowseKind; planet?: string };
export type LibFolder = { id: string; title: string; kind: 'smart' | 'user'; rule?: SmartRule; /** smart folders ignore this (derived) */ items: Entry[] };
/** the whole library: the works (by id), the collected list (what the user keeps), the folders in order, and a counter for new ids */
export interface CollectionSource { works: BrowseItem[]; collected: ItemRef[]; folders: LibFolder[]; seq: number }
/** what the renderer draws: a folder with its entries as items */
export type BrowseFolder = { id: string; kind: 'smart' | 'user'; title: string; /** the label's planet icon ('folder' for a user folder) */ planet: string; items: BrowseItem[] };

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
const clone = (l: CollectionSource): CollectionSource => ({ ...l, collected: l.collected.slice(), folders: l.folders.map((f) => ({ ...f, items: f.items.map((e) => (e.t === 'bundle' ? { ...e, items: e.items.slice() } : e)) })) });
export type Res = { lib: CollectionSource; ok: boolean; reason?: string };
const no = (lib: CollectionSource, reason: string): Res => ({ lib, ok: false, reason });
const find = (l: CollectionSource, id: string) => l.folders.find((f) => f.id === id);

// ---- views ----
const workMap = (l: CollectionSource) => new Map(l.works.map((w) => [w.id, w]));
/** the entries of a folder: smart = derived from the collected list (newest first), user = its own order */
export function entriesOf(l: CollectionSource, f: LibFolder): Entry[] {
  if (f.kind === 'user') return f.items;
  const wm = workMap(l), r = f.rule ?? {};
  return l.collected.filter((c) => { const w = wm.get(c.workId); return !!w && (!r.kind || w.kind === r.kind) && (!r.planet || w.planet === r.planet); }).sort((a, b) => b.addedAt - a.addedAt);
}
/** the browser's rows. A work that no longer exists (a deleted seller's work) simply disappears from every folder. `open` shows one bundle's members instead of its folder. */
export function viewOf(l: CollectionSource, open: { folder: string; bundle: string } | null = null): BrowseFolder[] {
  const wm = workMap(l);
  const item = (r: ItemRef) => wm.get(r.workId) ?? null;
  return l.folders.map((f) => {
    let es = entriesOf(l, f);
    if (open && open.folder === f.id) {
      const b = es.find((e): e is BundleRef => e.t === 'bundle' && e.id === open.bundle);
      if (b) es = b.items;
    }
    const items: BrowseItem[] = [];
    for (const e of es) {
      if (e.t === 'item') { const w = item(e); if (w) items.push(w); }
      else {
        const members = e.items.map(item).filter((w): w is BrowseItem => !!w);
        if (members.length) items.push({ id: e.id, title: e.title ?? 'まとめ', kind: 'bundle', author: '', members, ver: `${e.id}|${members.slice(0, 4).map((m) => m.id).join(',')}|${members.length}` });
      }
    }
    return { id: f.id, kind: f.kind, title: f.title, planet: f.kind === 'user' ? 'folder' : f.rule?.planet ?? 'folder', items };
  });
}
/** the bundle collage: which images to draw (the first four members that have one) */
export const collageOf = (b: BrowseItem): BrowseItem[] => (b.members ?? []).filter((m) => !!m.imageUrl).slice(0, 4);

// ---- folder ops ----
export function createFolder(l: CollectionSource, title: string): Res & { id: string } {
  if (l.folders.filter((f) => f.kind === 'user').length >= FOLDER_MAX) return { ...no(l, 'folderLimit'), id: '' };
  const t = title.trim().slice(0, 12) || 'あたらしいフォルダ';
  const id = `u${l.seq + 1}`;
  const n = clone(l); n.seq++;
  n.folders.push({ id, title: t, kind: 'user', items: [] });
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

// ---- mock library (lab): Jupiter art 40, Mercury songs 25, own works 12 (smart) + user folders with mixed content and two bundles ----
const ART_PICS = ['cover-moon', 'cover-sakura', 'cover-ocean', 'cover-forest', 'cover-candy', 'cover-dawn', 'cover-space', 'cover-city', 'cover-fire', 'cover-rain'].map((n) => `/art/${n}.jpg`)
  .concat(['/art/mercury-island.jpg', '/art/mars-sky-canyon.jpg', '/art/mars-sky-city.jpg', '/art/mars-studio.jpg', '/art/mercury-sea.jpg', '/art/saturn-island.webp']);
const CAST = ['bossg', 'brother', 'croco', 'ebi', 'freezy', 'gari', 'hatg', 'hipokin', 'ika', 'kaiser', 'kani', 'kimorin', 'longg', 'mikie', 'monban', 'onimonk', 'sapon', 'shari', 'sister', 'uni'];
const WHO = ['ミオ', 'ソラ', 'ハル', 'ナギ', 'リン', 'カイ', 'ユズ', 'レン', 'アオイ', 'モモ', 'シオン', 'ツムギ'];
const ART_T = ['あさやけ', 'ねむる森', 'ゆめの海', 'さくら道', 'ほしのまち', 'あめあがり', 'ひなた', 'つきのうえ', 'かくれんぼ', 'あまいくも'];
const SONG_T = ['ひかりのうた', 'ミルクの夜', 'ぽんぽん', 'ゆらゆら', 'とおい星', 'おひさま', 'ことり', 'さんぽ道', 'あおいろ', 'ねがいごと'];
const HOUR = 3_600_000;
/** `nFolders` = how many folders in all (3 smart first, then user folders; 1..8; 8 adds a 200-item user folder) */
export function mockCollection(nFolders = 5, now = 1_766_000_000_000): CollectionSource {
  const art = (pre: string, n: number, off: number, planet: string, who?: string): BrowseItem[] => Array.from({ length: n }, (_, i) => ({ id: `${pre}${i}`, title: `${ART_T[(i + off) % ART_T.length]}${i >= ART_T.length ? ` ${Math.floor(i / ART_T.length) + 1}` : ''}`, kind: 'art' as const, imageUrl: ART_PICS[(i + off) % ART_PICS.length], author: who ?? WHO[(i * 5 + off) % WHO.length], planet }));
  const songs: BrowseItem[] = Array.from({ length: 25 }, (_, i) => {
    const key = CAST[i % CAST.length], n = i >= CAST.length ? 3 : 2; // every cast member has jacket-2 / song-2 and jacket-3 / song-3
    return { id: `s${i}`, title: `${SONG_T[i % SONG_T.length]}${i >= SONG_T.length ? ` ${Math.floor(i / SONG_T.length) + 1}` : ''}`, kind: 'song' as const, imageUrl: `/planets/cast/${key}/jacket-${n}.webp`, audioUrl: `/planets/cast/${key}/song-${n}.mp3`, author: WHO[(i * 7) % WHO.length], planet: 'mercury' };
  });
  const big = nFolders >= 8 ? art('g', 200, 2, 'jupiter') : [];
  const works = [...art('a', 40, 0, 'jupiter'), ...songs, ...art('o', 12, 3, 'own', 'あなた'), ...art('m', 16, 11, 'mars'), ...big];
  const collected: ItemRef[] = works.map((w, i) => ({ t: 'item', workId: w.id, addedAt: now - i * HOUR }));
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
    { id: 'jupiter-art', title: '木星のえ', kind: 'smart', rule: { kind: 'art', planet: 'jupiter' }, items: [] },
    { id: 'mercury-songs', title: '水星のきょく', kind: 'smart', rule: { kind: 'song', planet: 'mercury' }, items: [] },
    { id: 'own-works', title: 'じぶんの作品', kind: 'smart', rule: { planet: 'own' }, items: [] },
  ];
  const n = Math.max(1, Math.min(8, Math.round(nFolders) || 5));
  return { works, collected, folders: [...smart, ...user].slice(0, n), seq: 100 };
}
