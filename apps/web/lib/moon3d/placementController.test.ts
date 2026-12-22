import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG as cat } from './placementCatalog';
import { createPlacementController } from './placementController';
import { createMockServerStore, type KV, type PlacementStore } from './placementStore';

const memKV = (): KV => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
const mk = (store?: PlacementStore, demo = false) => createPlacementController({ store: store ?? createMockServerStore(memKV(), cat, { demo }), catalog: cat, owner: 'me', othersMax: demo ? 3 : undefined });
const here = { x: 0, z: 5 };

describe('placement controller', () => {
  it('loads, and edit mode gates the sheet', async () => {
    const c = mk(); await c.load();
    expect(c.state().loaded).toBe(true);
    c.openSheet('s1'); expect(c.state().sheet).toBeNull(); // not in edit mode
    c.setEdit(true); c.openSheet('s1'); expect(c.state().sheet).toMatchObject({ spot: 's1', item: null, saved: null });
    c.openSheet('zz'); expect(c.state().sheet!.spot).toBe('s1');
    c.setEdit(false); expect(c.state().sheet).toBeNull();
  });
  it('tries an item on a spot at once (drawn), saves it on confirm', async () => {
    const c = mk(); await c.load(); c.setEdit(true); c.openSheet('s6');
    c.choose('plush-star');
    expect(c.drawn(here).map((p) => [p.spot, p.item])).toEqual([['s6', 'plush-star']]);
    expect(c.state().mine).toEqual([]); // not saved yet
    c.closeSheet(); expect(c.drawn(here)).toEqual([]); // a closed sheet takes the try-on away
    c.openSheet('s6'); c.choose('stitch-pouf'); c.rotate(); c.rotate();
    await c.confirm();
    expect(c.state().sheet).toBeNull();
    expect(c.state().mine.map((p) => [p.spot, p.item, p.rot])).toEqual([['s6', 'stitch-pouf', 2]]);
  });
  it('the turn button cycles through 8 directions (45 degree steps) and wraps', async () => {
    const c = mk(); await c.load(); c.setEdit(true); c.openSheet('s6'); c.choose('stitch-pouf');
    const seen: number[] = [c.state().sheet!.rot];
    for (let i = 0; i < 8; i++) { c.rotate(); seen.push(c.state().sheet!.rot); }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0]);
  });
  it('persists through the store and loads again', async () => {
    const store = createMockServerStore(memKV(), cat);
    const a = mk(store); await a.load(); a.setEdit(true); a.openSheet('s2'); a.choose('moon-lantern'); await a.confirm();
    const b = mk(store); await b.load();
    expect(b.state().mine.map((p) => p.item)).toEqual(['moon-lantern']);
  });
  it('changes and removes a saved item', async () => {
    const c = mk(); await c.load(); c.setEdit(true);
    c.openSheet('s1'); c.choose('cloud-puff'); await c.confirm();
    c.openSheet('s1'); expect(c.state().sheet).toMatchObject({ item: 'cloud-puff', saved: expect.anything() });
    c.choose('plush-star'); expect(c.drawn(here)[0].item).toBe('plush-star'); await c.confirm();
    expect(c.state().mine.map((p) => p.item)).toEqual(['plush-star']);
    c.openSheet('s1'); c.choose(null); expect(c.drawn(here)).toEqual([]); // "removed" previews as empty
    await c.confirm();
    expect(c.state().mine).toEqual([]);
    c.openSheet('s1'); c.choose('cloud-puff'); await c.confirm(); await c.removeAt('s1'); expect(c.state().mine).toEqual([]);
  });
  it('rolls back and reports when the store fails', async () => {
    let fail = false;
    const c = mk(createMockServerStore(memKV(), cat, { fail: () => fail })); await c.load(); c.setEdit(true);
    c.openSheet('s1'); c.choose('cloud-puff'); await c.confirm();
    fail = true;
    c.openSheet('s2'); c.choose('plush-star'); await c.confirm();
    expect(c.state().mine.map((p) => p.spot)).toEqual(['s1']); expect(c.state().error).toBe('store');
    await c.removeAt('s1'); expect(c.state().mine.map((p) => p.spot)).toEqual(['s1']); expect(c.state().error).toBe('store');
  });
  it('shows a friend\'s item on an empty spot, yours replaces it', async () => {
    const c = mk(undefined, true); await c.load(); c.setEdit(true);
    expect(c.drawn(here).some((p) => p.owner !== 'me')).toBe(true);
    const spot = c.drawn(here).find((p) => p.owner !== 'me')!.spot;
    c.openSheet(spot); expect(c.state().sheet!.friends).toBe(true);
    c.choose('cloud-puff'); expect(c.drawn(here).find((p) => p.spot === spot)!.owner).toBe('me');
    await c.confirm(); expect(c.drawn(here).find((p) => p.spot === spot)!.owner).toBe('me');
  });
  it('first release: friends\' items are not drawn by default', async () => {
    const c = createPlacementController({ store: createMockServerStore(memKV(), cat, { demo: true }), catalog: cat, owner: 'me' }); await c.load();
    expect(c.drawn(here)).toEqual([]);
  });
  it('notifies subscribers and stops after unsubscribe', async () => {
    const c = mk(); let n = 0; const off = c.subscribe(() => n++);
    c.setEdit(true); expect(n).toBe(1); off(); c.setEdit(false); expect(n).toBe(1);
  });
  it('survives a failing first load', async () => {
    const c = mk(createMockServerStore(memKV(), cat, { fail: () => true })); await c.load();
    expect(c.state()).toMatchObject({ loaded: true, error: 'store', mine: [] });
  });
});
