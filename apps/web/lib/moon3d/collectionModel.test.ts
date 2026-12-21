import { describe, expect, it } from 'vitest';
import {
  addToBundle, addToFolder, canUndo, collageOf, createFolder, deleteFolder, dissolveBundle, MAX_BUNDLE, makeBundle, mockCollection, moveFolder, placeEntry, pushUndo,
  FOLDER_ITEMS_MAX, FOLDER_MAX, SAVED_MAX, canSave, removeFromFolder, renameFolder, reorderEntry, undoLeft, unbundle, viewOf, type BundleRef, type CollectionSource,
} from './collectionModel';

const NOW = 2e12;
const ids = (l: CollectionSource, folder: string) => viewOf(l).find((f) => f.id === folder)!.items.map((i) => i.id);
const lib = () => mockCollection(6);
const user = (l: CollectionSource, id: string) => l.folders.find((f) => f.id === id)!.items;

describe('folders', () => {
  it('create, rename, reorder; smart folders cannot be renamed or deleted; only empty user folders are deleted', () => {
    let r = createFolder(lib(), '  ほし  '); expect(r.ok).toBe(true);
    let l = r.lib; expect(l.folders[2]).toMatchObject({ title: 'ほし', kind: 'user' }); expect(l.folders.length).toBe(7); // a new row lands right above the fixed rows (the bottom side)
    expect(createFolder(l, '').lib.folders[2].title).toBe('あたらしいフォルダ');
    expect(renameFolder(l, r.id, 'つき').ok).toBe(true); expect(renameFolder(l, 'planet-collected', 'x')).toMatchObject({ ok: false, reason: 'smart' });
    expect(renameFolder(l, r.id, '   ').ok).toBe(false);
    expect(renameFolder(l, r.id, 'あいうえおかきくけこさしすせそ').lib.folders[2].title.length).toBe(12);
    expect(deleteFolder(l, 'u-fav')).toMatchObject({ ok: false, reason: 'notEmpty' }); expect(deleteFolder(l, 'planet-collected').reason).toBe('smart');
    l = deleteFolder(l, r.id).lib; expect(l.folders.length).toBe(6);
    l = moveFolder(l, 'u-sleep', 3).lib; expect(l.folders[3].id).toBe('u-sleep');
    expect(r.lib).not.toBe(l);
  });
  it('immutable: an op never changes its input', () => {
    const l = lib(); const snap = JSON.stringify(l);
    addToFolder(l, 'u-sleep', 'a1', NOW); makeBundle(l, 'u-sleep', 's7', 'a8', NOW); deleteFolder(l, 'u-fav'); createFolder(l, 'x');
    expect(JSON.stringify(l)).toBe(snap);
  });
});
describe('items in folders', () => {
  it('any content goes into any user folder (art, songs, own, any planet); a smart folder refuses; duplicates in one folder are refused', () => {
    let l = lib();
    for (const w of ['s20', 'o7', 'm3', 'a1']) { const r = addToFolder(l, 'u-sleep', w, NOW); expect(r.ok).toBe(true); l = r.lib; }
    expect(ids(l, 'u-sleep').slice(0, 4)).toEqual(['a1', 'm3', 'o7', 's20']); // new entries go to the front
    expect(addToFolder(l, 'u-sleep', 'a1', NOW).reason).toBe('dup');
    expect(addToFolder(l, 'planet-collected', 'a1', NOW).reason).toBe('smart'); expect(addToFolder(l, 'u-sleep', 'nope', NOW).reason).toBe('noWork');
  });
  it('an item lives in several folders; removing it from one never un-collects it or removes it from the others', () => {
    let l = lib();
    l = addToFolder(l, 'u-3', 's0', NOW).lib; expect(ids(l, 'u-3')).toContain('s0'); expect(ids(l, 'u-fav')).toContain('s0');
    const before = l.collected.length;
    l = removeFromFolder(l, 'u-fav', 's0').lib;
    expect(ids(l, 'u-fav')).not.toContain('s0'); expect(ids(l, 'u-3')).toContain('s0'); expect(ids(l, 'planet-collected')).toContain('s0'); expect(l.collected.length).toBe(before);
    expect(removeFromFolder(l, 'planet-collected', 'a1').reason).toBe('smart');
  });
  it('copy (default) keeps the source; move leaves a user source but a smart source can only be copied', () => {
    let l = lib();
    let r = placeEntry(l, { from: 'planet-collected', key: 'a10', to: 'u-sleep', mode: 'move', now: NOW }); expect(r.ok).toBe(true);
    expect(ids(r.lib, 'u-sleep')[0]).toBe('a10'); expect(ids(r.lib, 'planet-collected')).toContain('a10');
    r = placeEntry(l, { from: 'u-sleep', key: 's7', to: 'u-3', mode: 'copy', now: NOW }); expect(ids(r.lib, 'u-sleep')).toContain('s7'); expect(ids(r.lib, 'u-3')[0]).toBe('s7');
    r = placeEntry(l, { from: 'u-sleep', key: 's7', to: 'u-3', mode: 'move', now: NOW }); expect(ids(r.lib, 'u-sleep')).not.toContain('s7'); expect(ids(r.lib, 'u-3')[0]).toBe('s7');
    expect(placeEntry(l, { from: 'u-sleep', key: 's7', to: 'planet-collected', mode: 'copy', now: NOW }).reason).toBe('smart');
    l = r.lib; expect(placeEntry(l, { from: 'u-3', key: 's7', to: 'u-3', mode: 'copy', now: NOW }).ok).toBe(false);
    expect(placeEntry(lib(), { from: 'u-sleep', key: 'a1', to: 'u-3', mode: 'copy', now: NOW }).reason).toBe('missing');
  });
  it('a bundle copies as a new bundle with the same members', () => {
    const r = placeEntry(lib(), { from: 'u-fav', key: 'b-sea', to: 'u-sleep', mode: 'copy', now: NOW });
    const b = user(r.lib, 'u-sleep')[0] as BundleRef;
    expect(b.t).toBe('bundle'); expect(b.id).not.toBe('b-sea'); expect(b.items.map((x) => x.workId)).toEqual(['a2', 'm4', 'a14', 'a22', 'm9']);
  });
  it('reorder inside a user folder', () => {
    const l = reorderEntry(lib(), 'u-sleep', 'm2', 0).lib; expect(ids(l, 'u-sleep')[0]).toBe('m2');
    expect(reorderEntry(l, 'u-sleep', 'm2', 99).lib.folders.find((f) => f.id === 'u-sleep')!.items.at(-1)).toMatchObject({ workId: 'm2' });
  });
});
describe('bundles', () => {
  it('dropping an item on another forms a bundle at the target place; the folder shrinks by one', () => {
    const l = lib(); const n0 = ids(l, 'u-sleep').length;
    const r = makeBundle(l, 'u-sleep', 'a8', 's12', NOW); expect(r.ok).toBe(true);
    const v = viewOf(r.lib).find((f) => f.id === 'u-sleep')!;
    expect(v.items.length).toBe(n0 - 1);
    const b = v.items.find((i) => i.kind === 'bundle')!; expect(b.members!.map((m) => m.id)).toEqual(['s12', 'a8']);
    expect(collageOf(b).length).toBe(2);
    expect(makeBundle(l, 'u-sleep', 'a8', 'a8', NOW).ok).toBe(false); expect(makeBundle(l, 'planet-collected', 'a1', 'a2', NOW).reason).toBe('smart');
  });
  it('dropping on a bundle joins it (max 24); a bundle dropped on an item takes the item in; two bundles do not merge', () => {
    let l = makeBundle(lib(), 'u-sleep', 'a8', 's12', NOW).lib;
    const bid = (user(l, 'u-sleep').find((e) => e.t === 'bundle') as BundleRef).id;
    l = makeBundle(l, 'u-sleep', 'm2', bid, NOW).lib;
    expect((user(l, 'u-sleep').find((e) => e.t === 'bundle') as BundleRef).items.length).toBe(3);
    l = makeBundle(l, 'u-sleep', bid, 'o2', NOW).lib;
    expect((user(l, 'u-sleep').find((e) => e.t === 'bundle') as BundleRef).items.length).toBe(4);
    expect(makeBundle(lib(), 'u-fav', 'b-sea', 'b-night', NOW).reason).toBe('bundleOnBundle');
  });
  it('a work from another folder joins a bundle without leaving its source; the limit is 24', () => {
    let l = addToBundle(lib(), 'u-fav', 'b-night', 'a1').lib;
    expect((user(l, 'u-fav').find((e) => e.t === 'bundle' && e.id === 'b-night') as BundleRef).items.map((x) => x.workId)).toContain('a1');
    expect(ids(l, 'planet-collected')).toContain('a1'); expect(addToBundle(l, 'u-fav', 'b-night', 'a1').reason).toBe('dup');
    for (let i = 0; i < 40; i++) l = addToBundle(l, 'u-fav', 'b-night', `a${i}`).lib;
    expect((user(l, 'u-fav').find((e) => e.t === 'bundle' && e.id === 'b-night') as BundleRef).items.length).toBe(MAX_BUNDLE);
    expect(addToBundle(l, 'u-fav', 'b-night', 'a39').reason).toBe('full');
  });
  it('dragging out of a bundle: the item becomes plain right after it; a bundle left with one item dissolves', () => {
    let l = unbundle(lib(), 'u-fav', 'b-night', 's4').lib;
    let es = user(l, 'u-fav'); const bi = es.findIndex((e) => e.t === 'bundle' && e.id === 'b-night');
    expect(es[bi + 1]).toMatchObject({ t: 'item', workId: 's4' }); expect((es[bi] as BundleRef).items.length).toBe(2);
    l = unbundle(l, 'u-fav', 'b-night', 's5').lib; es = user(l, 'u-fav');
    expect(es.some((e) => e.t === 'bundle' && e.id === 'b-night')).toBe(false); expect(es.filter((e) => e.t === 'item' && ['s3', 's4', 's5'].includes(e.workId)).length).toBe(3);
  });
  it('dragging a bundle member to another folder: copy keeps it in the bundle, move takes it out', () => {
    const c = placeEntry(lib(), { from: 'u-fav', key: 's4', to: 'u-3', mode: 'copy', now: NOW, fromBundle: 'b-night' });
    expect(ids(c.lib, 'u-3')[0]).toBe('s4'); expect((user(c.lib, 'u-fav').find((e) => e.t === 'bundle' && e.id === 'b-night') as BundleRef).items.length).toBe(3);
    const m = placeEntry(lib(), { from: 'u-fav', key: 's4', to: 'u-3', mode: 'move', now: NOW, fromBundle: 'b-night' });
    expect((user(m.lib, 'u-fav').find((e) => e.t === 'bundle' && e.id === 'b-night') as BundleRef).items.length).toBe(2);
  });
  it('dissolve returns every member to the folder; the sub-row view shows only the members', () => {
    const l = dissolveBundle(lib(), 'u-fav', 'b-sea').lib;
    expect(ids(l, 'u-fav').slice(0, 5)).toEqual(['a2', 'm4', 'a14', 'a22', 'm9']);
    const v = viewOf(lib(), { folder: 'u-fav', bundle: 'b-sea' }).find((f) => f.id === 'u-fav')!;
    expect(v.items.map((i) => i.id)).toEqual(['a2', 'm4', 'a14', 'a22', 'm9']);
  });
});
describe('works that disappear / undo', () => {
  it('a work removed from the library (a deleted seller) vanishes from every folder and bundle', () => {
    const l = lib(); const g = { ...l, works: l.works.filter((w) => w.id !== 'a2') };
    expect(ids(g, 'planet-collected')).not.toContain('a2');
    expect(viewOf(g).find((f) => f.id === 'u-fav')!.items.find((i) => i.id === 'b-sea')!.members!.map((m) => m.id)).not.toContain('a2');
  });
  it('undo is one step for 5 seconds', () => {
    const prev = lib(); const u = pushUndo(prev, 1000);
    expect(canUndo(u, 1000 + 4999)).toBe(true); expect(canUndo(u, 1000 + 5000)).toBe(false); expect(undoLeft(u, 2000)).toBe(4000); expect(canUndo(null, 0)).toBe(false);
    const after = addToFolder(prev, 'u-sleep', 'a1', NOW).lib;
    expect(ids(after, 'u-sleep')).toContain('a1'); expect(ids(u!.lib, 'u-sleep')).not.toContain('a1');
  });
});

describe('Bluena limits (888 folders, 8888 saved, 8888 per folder)', () => {
  it('the numbers', () => { expect([FOLDER_MAX, SAVED_MAX, FOLDER_ITEMS_MAX]).toEqual([888, 8888, 8888]); });
  it('the 889th user folder is refused (smart folders do not count)', () => {
    let l = mockCollection(2); // the 2 fixed rows only
    for (let i = 0; i < FOLDER_MAX; i++) l = createFolder(l, `f${i}`).lib;
    expect(l.folders.filter((f) => f.kind === 'user').length).toBe(888);
    const r = createFolder(l, 'x'); expect(r).toMatchObject({ ok: false, reason: 'folderLimit' }); expect(r.lib).toBe(l);
    expect(deleteFolder(l, l.folders.at(-1)!.id).ok).toBe(true);
  });
  it('a folder holds up to 8888 entries; copying or adding into a full folder is refused, removing frees a place', () => {
    let l = mockCollection(6);
    const f = l.folders.find((x) => x.id === 'u-sleep')!;
    const works = Array.from({ length: FOLDER_ITEMS_MAX }, (_, i) => ({ id: `w${i}`, title: 't', kind: 'art' as const, author: '' }));
    l = { ...l, works: [...l.works, ...works], folders: l.folders.map((x) => (x.id === f.id ? { ...x, items: works.map((w) => ({ t: 'item' as const, workId: w.id, addedAt: 0 })) } : x)) };
    expect(addToFolder(l, 'u-sleep', 'a1', NOW)).toMatchObject({ ok: false, reason: 'folderFull' });
    expect(placeEntry(l, { from: 'planet-collected', key: 'a1', to: 'u-sleep', mode: 'copy', now: NOW }).reason).toBe('folderFull');
    const r = removeFromFolder(l, 'u-sleep', 'w5'); expect(addToFolder(r.lib, 'u-sleep', 'a1', NOW).ok).toBe(true);
  });
  it('the saved-works total is 8888; the collect itself belongs to the core, the lab asks canSave()', () => {
    const l = mockCollection(2);
    expect(canSave(l)).toBe(true);
    expect(canSave({ ...l, collected: Array.from({ length: SAVED_MAX }, (_, i) => ({ t: 'item' as const, workId: `x${i}`, addedAt: 0 })) })).toBe(false);
  });
});
