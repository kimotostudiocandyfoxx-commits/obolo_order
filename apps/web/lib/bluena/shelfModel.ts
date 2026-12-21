import {
  collageOf, viewOf, placeEntry, removeFromFolder, unbundle, dissolveBundle, makeBundle, keepOnly, deleteVersion, deleteVersionBundle, pinCover, sizeOf,
  type Plan, COLLECTED_ROW,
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
  if (item.kind === 'bundle') return 'openBundle'; // a bundle icon always unfolds / folds its column; send mode selects it whole through the column's 'まるごと えらぶ'
  return mode === 'send' ? 'select' : 'preview';
}


export const toCard = (b: BrowseItem): CardItem => (b.kind === 'bundle'
  ? { id: b.id, title: b.title, kind: 'bundle', collage: collageOf(b).map((m) => m.imageUrl!).filter(Boolean), count: b.members?.length ?? 0 }
  : { id: b.id, title: b.title, kind: b.kind, imageUrl: b.imageUrl });

/** select / unselect (max 4; a 5th tap is ignored) */
export const toggle = (sel: readonly string[], id: string) => toggleSelect(sel, id, SHELF_MAX);
/** the selected items as chat cards, in the order they were picked; ids that no longer exist are dropped */
export function selectedCards(rows: readonly BrowseFolder[], sel: readonly string[]): CardItem[] {
  const by = new Map(rows.flatMap((r) => r.items.flatMap((i) => [i, ...(i.members ?? [])])).map((i) => [i.id, i]));
  return sel.map((id) => by.get(id)).filter((x): x is BrowseItem => !!x).map(toCard);
}
export const pruneSelection = (rows: readonly BrowseFolder[], sel: readonly string[]) => { const ids = new Set(rows.flatMap((r) => r.items.flatMap((i) => [i.id, ...(i.members ?? []).map((m) => m.id)]))); return sel.filter((s) => ids.has(s)); };

/** the selection counter, e.g. '2 / 4' */
export const countLabel = (n: number) => `${n} / ${SHELF_MAX}`;

// ---- the edit menu ----
export type MenuAction = 'move' | 'remove' | 'bundleWith' | 'unbundle' | 'dissolve' | 'open' | 'pinCover' | 'keepOnly' | 'deleteVersion' | 'deleteBundle' | 'keepPick';
/** which actions a tapped item offers in edit mode. `row` = the row's folder, `inBundle` = it is a member of the open bundle. A smart folder's items can only be copied out. */
export function menuActions(lib: CollectionSource, row: BrowseFolder, item: BrowseItem, inBundle: boolean): MenuAction[] {
  const user = row.kind === 'user';
  const out: MenuAction[] = ['move'];
  // version bundles (a creation thread): their own set of actions, in ANY folder (they act on the works, not on a folder entry)
  if (item.bundleKind === 'versions') return [...out, 'open', 'keepPick', 'deleteBundle'];
  if (inBundle && item.vmark !== undefined) return [...out, 'keepOnly', 'pinCover', 'deleteVersion'];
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
  | { t: 'bundle'; folder: string; a: string; b: string }
  | { t: 'keepOnly'; bundle: string; key: string }
  | { t: 'deleteVersion'; key: string }
  | { t: 'deleteBundle'; bundle: string }
  | { t: 'pin'; bundle: string; key: string };
/** run one edit on the library (the same functions the dome uses) */
export function runEdit(lib: CollectionSource, op: EditOp, now: number): Res {
  switch (op.t) {
    case 'place': return placeEntry(lib, { from: op.from, key: op.key, to: op.to, mode: op.mode, now, fromBundle: op.fromBundle });
    case 'remove': return removeFromFolder(lib, op.folder, op.key);
    case 'unbundle': return unbundle(lib, op.folder, op.bundle, op.key);
    case 'dissolve': return dissolveBundle(lib, op.folder, op.bundle);
    case 'bundle': return makeBundle(lib, op.folder, op.a, op.b, now);
    case 'keepOnly': return keepOnly(lib, op.bundle, op.key);
    case 'deleteVersion': return deleteVersion(lib, op.key);
    case 'deleteBundle': return deleteVersionBundle(lib, op.bundle);
    case 'pin': return pinCover(lib, op.bundle, op.key);
  }
}
/** the line shown when an edit is refused */
export const REASON_TEXT: Record<string, string> = { dup: 'もう はいっているよ', smart: 'ここには いれられないよ', folderFull: 'いっぱいだよ', full: 'いっぱいだよ', same: 'おなじ ばしょだよ', missing: 'みつからないよ', notEmpty: 'からっぽに してね', folderLimit: 'フォルダが いっぱいだよ', bundleOnBundle: 'まとめは まとめられないよ', empty: 'なまえを かいてね' };
export const reasonText = (r?: string) => (r && REASON_TEXT[r]) || 'できなかったよ';


// ---- tidy-up: sizes ----
/** the rows with the biggest first inside each row (edit mode 'おおきい順'; display only, nothing is ranked or stored) */
export const sortBySize = (rows: readonly BrowseFolder[]): BrowseFolder[] => rows.map((r) => ({ ...r, items: r.items.slice().sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0)) }));
export type Confirm = { act: 'keepOnly' | 'deleteVersion' | 'deleteBundle'; bundle: string; key: string; plan: Plan };
/** the sentence of the delete confirmation: how many versions go (no MB / GB; the bag shows the size, see bag.ts) */
export function confirmText(c: Confirm): string {
  if (c.act === 'keepOnly') return `この版だけ のこして、ほかの ${c.plan.count}こ を けします`;
  if (c.act === 'deleteVersion') return 'この版を けします';
  return `${c.plan.count}この版 ぜんぶ を けします`;
}
export { sizeOf };

// ---- planet chips (the fixed 'from the planets' row): small round planet icons above the row; tap = filter, tap again = clear ----
/** the planets present in a row, in order of first appearance (bundles and items without a planet are skipped) */
export const planetChips = (row: BrowseFolder): string[] => { const out: string[] = []; for (const i of row.items) if (i.kind !== 'bundle' && i.planet && !out.includes(i.planet)) out.push(i.planet); return out; };
export const toggleChip = (cur: string | null, p: string): string | null => (cur === p ? null : p);
/** show only one planet's works in the planet row (display only); a chip that is no longer in the row clears itself */
export const withChip = (rows: readonly BrowseFolder[], chip: string | null): BrowseFolder[] => withChips(rows, chip ? { [COLLECTED_ROW]: chip } : {});
/** per-folder narrowing (owner 2026-12-21: a chip beside EVERY folder name): `chips` maps a row id to its chosen planet; rows without an entry (or whose chosen planet is no longer in them) are untouched; bundles are hidden while a planet is chosen */
export const withChips = (rows: readonly BrowseFolder[], chips: Readonly<Record<string, string | null | undefined>>): BrowseFolder[] => rows.map((r) => { const c = chips[r.id]; return c && planetChips(r).includes(c) ? { ...r, items: r.items.filter((i) => i.kind !== 'bundle' && i.planet === c) } : r; });
/** the chips a row shows: only when it holds works of 2+ planets (one planet = nothing to narrow, so the chips are hidden) */
export const chipsFor = (row: BrowseFolder): string[] => { const c = planetChips(row); return c.length > 1 ? c : []; };
/** the tiny marks of an item: its planet (where it came from) and whether it is yours */
export const marksOf = (b: BrowseItem): { planet?: string; mine: boolean } => (b.kind === 'bundle' ? { mine: false } : { planet: b.planet, mine: !!b.mine });
