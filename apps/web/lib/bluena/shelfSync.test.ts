import { describe, expect, it } from 'vitest';
import { addToFolder, createFolder, deleteFolder, moveFolder, removeFromFolder, renameFolder, reorderEntry, viewOf, COLLECTED_ROW, MADE_ROW, type CollectionSource } from '@/lib/moon3d/collectionModel';
import { diffShelf, fromShelf, isServerId, remapFolderIds } from './shelfSync';
import type { CoreBluena, CoreBluenaItem } from './coreTypes';

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const item = (n: number, o: Partial<CoreBluenaItem> = {}): CoreBluenaItem => ({ id: U(n), source: 'made', kind: 'art', title: `t${n}`, imageUrl: `/i${n}.webp`, author: 'me', authorId: U(900), planet: 'jupiter', bytes: 1000, at: 1000 + n, fromMessage: null, ...o });
const shelf = (o: Partial<CoreBluena> = {}): CoreBluena => ({ made: [item(1), item(2, { kind: 'song', audioUrl: '/a.m4a', planet: 'mercury' })], collected: [item(3, { source: 'collected', author: 'friend', planet: 'moon' })], folders: [{ id: U(50), title: 'ふぉ', position: 0, version: 2, items: [U(3), U(1)] }, { id: U(51), title: 'ばー', position: 1, version: 1, items: [] }], listVersion: 4, bagFull: false, savedCount: 1, ...o });

describe('fromShelf: the core shelf as the dome browser\'s library', () => {
  it('two fixed rows at the bottom, then the folders in the core\'s order; made items are "mine"; planets and kinds carry over', () => {
    const lib = fromShelf(shelf());
    expect(lib.folders.map((f) => f.id)).toEqual([MADE_ROW, COLLECTED_ROW, U(50), U(51)]);
    const v = viewOf(lib);
    expect(v[0].items.map((i) => i.id).sort()).toEqual([U(1), U(2)]); // made
    expect(v[1].items.map((i) => i.id)).toEqual([U(3)]); // collected from others
    expect(v[2].items.map((i) => i.id)).toEqual([U(3), U(1)]); // a folder, in the stored order
    const w = (id: string) => lib.works.find((x) => x.id === id)!;
    expect(w(U(2))).toMatchObject({ kind: 'song', audioUrl: '/a.m4a', planet: 'mercury', mine: true });
    expect(w(U(3))).toMatchObject({ mine: false, author: 'friend', planet: 'moon' });
  });
  it('an empty shelf is just the two fixed rows', () => {
    const lib = fromShelf(shelf({ made: [], collected: [], folders: [] }));
    expect(lib.folders.map((f) => f.id)).toEqual([MADE_ROW, COLLECTED_ROW]);
    expect(viewOf(lib).every((f) => f.items.length === 0)).toBe(true);
  });
});

describe('diffShelf: what the browser changed, as core calls', () => {
  const base = () => fromShelf(shelf());
  it('nothing changed -> nothing to send', () => { expect(diffShelf(base(), base())).toEqual([]); });
  it('a new folder, a rename, a delete', () => {
    const p = base();
    const c = createFolder(p, 'あたらしい');
    expect(diffShelf(p, c.lib)).toEqual([{ op: 'create', localId: c.id, title: 'あたらしい' }]);
    expect(diffShelf(p, renameFolder(p, U(50), 'なまえ').lib)).toEqual([{ op: 'rename', id: U(50), title: 'なまえ' }]);
    expect(diffShelf(p, deleteFolder(p, U(51)).lib)).toEqual([{ op: 'delete', id: U(51) }]);
  });
  it('copy into a folder = add (to the front); remove the reference = remove; reorder = itemOrder; moving a folder = order', () => {
    const p = base();
    expect(diffShelf(p, addToFolder(p, U(51), U(2), 5).lib)).toEqual([{ op: 'add', folder: U(51), itemId: U(2), at: 0 }]);
    expect(diffShelf(p, removeFromFolder(p, U(50), U(3)).lib)).toEqual([{ op: 'remove', folder: U(50), itemId: U(3) }]);
    expect(diffShelf(p, reorderEntry(p, U(50), U(1), 0).lib)).toEqual([{ op: 'itemOrder', folder: U(50), ids: [U(1), U(3)] }]);
    const m = moveFolder(p, U(51), 2);
    expect(m.ok).toBe(true);
    expect(diffShelf(p, m.lib)).toEqual([{ op: 'order', ids: [U(51), U(50)] }]);
  });
  it('a new folder that already holds entries: create, then add them back to front so the order is kept', () => {
    const p = base();
    const c = createFolder(p, 'x');
    let n = addToFolder(c.lib, c.id, U(1), 1).lib;
    n = addToFolder(n, c.id, U(2), 2).lib; // the front is U(2), then U(1)
    expect(diffShelf(p, n)).toEqual([{ op: 'create', localId: c.id, title: 'x' }, { op: 'add', folder: c.id, itemId: U(1), at: 0 }, { op: 'add', folder: c.id, itemId: U(2), at: 0 }]);
  });
  it('entries the core cannot hold (bundles, the chat mock\'s local ids) are not sent', () => {
    expect(isServerId('recv-pic-1')).toBe(false);
    const p = base();
    const local: CollectionSource = { ...p, folders: p.folders.map((f) => (f.id === U(51) ? { ...f, items: [{ t: 'item', workId: 'recv-pic-1', addedAt: 1 }, { t: 'bundle', id: 'b1', items: [], addedAt: 1 }] } : f)) };
    expect(diffShelf(p, local)).toEqual([]);
  });
  it('remapFolderIds swaps a local folder id for the core\'s', () => {
    const p = base();
    const c = createFolder(p, 'y');
    const r = remapFolderIds(c.lib, new Map([[c.id, U(77)]]));
    expect(r.folders.some((f) => f.id === U(77))).toBe(true);
    expect(r.folders.some((f) => f.id === c.id)).toBe(false);
  });
});
