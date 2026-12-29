import { describe, expect, it } from 'vitest';
import { linkSofaToShelf, emptyShelf, type SofaBrowser } from './sofaLink';
import { fromShelf } from './shelfSync';
import { createFolder, viewOf, type CollectionSource } from '@/lib/moon3d/collectionModel';
import type { BluenaStore, BRes } from './store';
import type { CoreBluena, CoreBluenaItem } from './coreTypes';

const item = (id: string, source: 'made' | 'collected', planet: string): CoreBluenaItem => ({ id, source, kind: 'art', title: id, imageUrl: `/x/${id}.webp`, author: 'a', authorId: null, planet, bytes: 10, at: 1, fromMessage: null });
/** a fake core: ONE shelf behind the same BluenaStore interface the shelf (useCoreShelf) and the sofa dome both use */
function fakeCore() {
  const shelf: CoreBluena = { made: [], collected: [], folders: [], listVersion: 1, bagFull: false, savedCount: 0 };
  const commits: Array<[CollectionSource, CollectionSource]> = [];
  const store: BluenaStore = {
    load: async () => ({ ok: true, value: fromShelf(shelf) }),
    collectMessage: async () => ({ ok: true, value: { state: 'saved' } }),
    collectWork: async (id) => { shelf.collected.push(item(id, 'collected', 'jupiter')); return { ok: true, value: { state: 'saved' } }; },
    commit: async (p, n) => { commits.push([p, n]); return { ok: true, value: n } as BRes<CollectionSource>; },
    deleteWork: async () => ({ ok: true, value: undefined }),
  };
  return { shelf, store, commits };
}
function fakeBrowser(): SofaBrowser & { sets: CollectionSource[] } {
  let lib = emptyShelf();
  const sets: CollectionSource[] = [];
  return { sets, setSource: (n) => { lib = n; sets.push(n); }, library: () => lib };
}
const rowIds = (l: CollectionSource, row: string) => viewOf(l).find((f) => f.id === row)?.items.map((i) => i.id) ?? [];

describe('the sofa dome and the Bluena shelf are one library', () => {
  it('sitting down shows the shelf exactly as the shelf (store.load) shows it', async () => {
    const c = fakeCore(), b = fakeBrowser(), ev = new EventTarget();
    c.shelf.made.push(item('m1', 'made', 'moon'));
    c.shelf.collected.push(item('c1', 'collected', 'mercury'));
    const link = linkSofaToShelf(() => b, { store: c.store, win: ev as unknown as Window });
    await link.refresh();
    const shelfView = (await c.store.load()) as { ok: true; value: CollectionSource };
    expect(rowIds(b.library(), 'made')).toEqual(rowIds(shelfView.value, 'made'));
    expect(rowIds(b.library(), 'collected')).toEqual(rowIds(shelfView.value, 'collected'));
    expect(rowIds(b.library(), 'made')).toContain('m1');
    expect(rowIds(b.library(), 'collected')).toContain('c1');
    link.stop();
  });
  it('a keep on a planet ("bluenaChanged") and a picture made in the Bati chat reach the dome without sitting down again', async () => {
    const c = fakeCore(), b = fakeBrowser(), ev = new EventTarget();
    const link = linkSofaToShelf(() => b, { store: c.store, win: ev as unknown as Window });
    await link.refresh();
    expect(rowIds(b.library(), 'collected')).toEqual([]);
    await c.store.collectWork('w-jupiter-1'); // what keepWorkToBluena() does on Jupiter / Mercury / Saturn
    c.shelf.made.push(item('made-by-bati', 'made', 'moon')); // what saveMadeImage() does after a Bati chat
    ev.dispatchEvent(new Event('bluenaChanged'));
    await link.settled();
    expect(rowIds(b.library(), 'collected')).toContain('w-jupiter-1');
    expect(rowIds(b.library(), 'made')).toContain('made-by-bati');
    link.stop();
    const n = b.sets.length;
    ev.dispatchEvent(new Event('bluenaChanged'));
    await link.settled();
    expect(b.sets.length).toBe(n); // stopped: no more reloads
  });
  it("the dome's own edit is saved through the same store, and the store's answer wins", async () => {
    const c = fakeCore(), b = fakeBrowser();
    const link = linkSofaToShelf(() => b, { store: c.store, win: null });
    await link.refresh();
    const prev = b.library(), next = createFolder(prev, 'うみ').lib;
    link.onLibrary(prev, next);
    await link.settled();
    expect(c.commits.length).toBe(1);
    expect(c.commits[0][0]).toBe(prev);
    expect(c.commits[0][1]).toBe(next);
  });
  it('a refused edit reloads what the store really holds; an edit never runs two at once', async () => {
    const c = fakeCore(), b = fakeBrowser();
    let open = 0, maxOpen = 0;
    const store: BluenaStore = { ...c.store, commit: async () => { open++; maxOpen = Math.max(maxOpen, open); await Promise.resolve(); open--; return { ok: false, error: { code: 'STALE_VERSION' } }; } };
    c.shelf.made.push(item('m9', 'made', 'moon'));
    const link = linkSofaToShelf(() => b, { store, win: null });
    const base = emptyShelf(), a = createFolder(base, 'a').lib, bb = createFolder(a, 'b').lib;
    link.onLibrary(base, a); link.onLibrary(a, bb);
    await link.settled();
    expect(maxOpen).toBe(1);
    expect(rowIds(b.library(), 'made')).toContain('m9');
  });
});
