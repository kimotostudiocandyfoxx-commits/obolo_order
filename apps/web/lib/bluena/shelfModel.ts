import {
  collageOf, viewOf, placeEntry, removeFromFolder, unbundle, dissolveBundle, makeBundle,
  type BrowseFolder, type BrowseItem, type CollectionSource, type Res,
} from '@/lib/moon3d/collectionModel';
import { toggleSelect, WORKCARD_MAX, type CardItem } from '@/lib/moonchat/workCard';

/**
 * The logic of the compact Bluena shelf (components/bluena/BluenaShelf.tsx). Pure and tested. It adds NOTHING to the data: the rows ARE the dome browser's rows
 * (`viewOf` from collectionModel.ts: same folders, same order, same smart / user / bundle rules, same bundle opening); only what a tap means, the selection
 * and the edit menu live here.
 *
 * Modes: 'browse' (the plaza: tap = look at it, a bundle opens) and 'send' (chats: tap = select, up to WORKCARD_MAX, 'おくる').
 * Edit (long-press or the pencil) is the same in both. The dome edits by dragging between rows; a sheet is a vertical scroller of rows, so dragging an item
 * to another row would fight the scroll: the compact edit uses a 'move to...' menu (a tap on an item opens it) and 'bundle with...' (tap the partner) instead.
 * The operations underneath are the very same collectionModel functions the dome calls.
 */
export type ShelfMode = 'browse' | 'send';
export type ShelfOpen = { folder: string; bundle: string } | null;
export const SHELF_MAX = WORKCARD_MAX;

/** the rows of the sheet = the rows of the dome (`open` shows one bundle's members instead of its folder) */
export const shelfRows = (lib: CollectionSource, open: ShelfOpen = null): BrowseFolder[] => viewOf(lib, open);

export type TapAction = 'select' | 'preview' | 'openBundle' | 'menu' | 'bundleWith';
/** what a tap on a thumbnail does */
export function tapAction(mode: ShelfMode, item: BrowseItem, o: { editing?: boolean; pendingBundle?: boolean } = {}): TapAction {
  if (o.pendingBundle) return 'bundleWith';
  if (o.editing) return 'menu';
  if (mode === 'send') return 'select';
  return item.kind === 'bundle' ? 'openBundle' : 'preview';
}
/** in send mode a bundle is selected as ONE item, so it needs its own way to open (a small chip on it) */
export const showsOpenChip = (mode: ShelfMode, item: BrowseItem, editing: boolean) => mode === 'send' && item.kind === 'bundle' && !editing;

export const toCard = (b: BrowseItem): CardItem => (b.kind === 'bundle'
  ? { id: b.id, title: b.title, kind: 'bundle', collage: collageOf(b).map((m) => m.imageUrl!).filter(Boolean), count: b.members?.length ?? 0 }
  : { id: b.id, title: b.title, kind: b.kind, imageUrl: b.imageUrl });

/** select / unselect (max 4; a 5th tap is ignored) */
export const toggle = (sel: readonly string[], id: string) => toggleSelect(sel, id, SHELF_MAX);
/** the selected items as chat cards, in the order they were picked; ids that no longer exist are dropped */
export function selectedCards(rows: readonly BrowseFolder[], sel: readonly string[]): CardItem[] {
  const by = new Map(rows.flatMap((r) => r.items).map((i) => [i.id, i]));
  return sel.map((id) => by.get(id)).filter((x): x is BrowseItem => !!x).map(toCard);
}
export const pruneSelection = (rows: readonly BrowseFolder[], sel: readonly string[]) => { const ids = new Set(rows.flatMap((r) => r.items.map((i) => i.id))); return sel.filter((s) => ids.has(s)); };

/** the selection counter, e.g. '2 / 4' */
export const countLabel = (n: number) => `${n} / ${SHELF_MAX}`;

// ---- the edit menu ----
export type MenuAction = 'move' | 'remove' | 'bundleWith' | 'unbundle' | 'dissolve' | 'open';
/** which actions a tapped item offers in edit mode. `row` = the row's folder, `inBundle` = it is a member of the open bundle. A smart folder's items can only be copied out. */
export function menuActions(lib: CollectionSource, row: BrowseFolder, item: BrowseItem, inBundle: boolean): MenuAction[] {
  const user = row.kind === 'user';
  const out: MenuAction[] = ['move'];
  if (item.kind === 'bundle') out.push('open');
  if (!user) return out;
  if (inBundle) out.push('unbundle');
  else {
    if (item.kind === 'bundle') out.push('dissolve');
    if (row.items.length >= 2) out.push('bundleWith');
  }
  if (!inBundle) out.push('remove');
  void lib;
  return out;
}
/** the folders an item can be copied / moved to: every USER folder (a smart folder is derived and cannot be written to), except the one it is already in when moving */
export function moveTargets(lib: CollectionSource, from: string, mode: 'copy' | 'move'): { id: string; title: string }[] {
  return lib.folders.filter((f) => f.kind === 'user' && (mode === 'copy' || f.id !== from)).map((f) => ({ id: f.id, title: f.title }));
}
export type EditOp =
  | { t: 'place'; from: string; key: string; to: string; mode: 'copy' | 'move'; fromBundle?: string }
  | { t: 'remove'; folder: string; key: string }
  | { t: 'unbundle'; folder: string; bundle: string; key: string }
  | { t: 'dissolve'; folder: string; bundle: string }
  | { t: 'bundle'; folder: string; a: string; b: string };
/** run one edit on the library (the same functions the dome uses) */
export function runEdit(lib: CollectionSource, op: EditOp, now: number): Res {
  switch (op.t) {
    case 'place': return placeEntry(lib, { from: op.from, key: op.key, to: op.to, mode: op.mode, now, fromBundle: op.fromBundle });
    case 'remove': return removeFromFolder(lib, op.folder, op.key);
    case 'unbundle': return unbundle(lib, op.folder, op.bundle, op.key);
    case 'dissolve': return dissolveBundle(lib, op.folder, op.bundle);
    case 'bundle': return makeBundle(lib, op.folder, op.a, op.b, now);
  }
}
/** the line shown when an edit is refused */
export const REASON_TEXT: Record<string, string> = { dup: 'もう はいっているよ', smart: 'ここには いれられないよ', folderFull: 'いっぱいだよ', full: 'いっぱいだよ', same: 'おなじ ばしょだよ', missing: 'みつからないよ', notEmpty: 'からっぽに してね', folderLimit: 'フォルダが いっぱいだよ', bundleOnBundle: 'まとめは まとめられないよ', empty: 'なまえを かいてね' };
export const reasonText = (r?: string) => (r && REASON_TEXT[r]) || 'できなかったよ';

