import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG as cat } from './placementCatalog';
import { DEMO_OTHERS, LOCAL_KEY, SERVER_KEY, createLocalStore, createMockServerStore, type KV } from './placementStore';

const memKV = (): KV & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
const brokenKV: KV = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };

describe('local store', () => {
  it('lists empty, places, persists across instances, removes', async () => {
    const kv = memKV();
    const a = createLocalStore(kv, cat);
    expect((await a.list('me')).items).toEqual([]);
    expect((await a.place('me', 's1', 'cloud-puff', 1)).check.ok).toBe(true);
    const b = createLocalStore(kv, cat); // a reload
    expect((await b.list('me')).items.map((p) => [p.spot, p.item, p.rot])).toEqual([['s1', 'cloud-puff', 1]]);
    expect(kv.m.has(`${LOCAL_KEY}.me`)).toBe(true);
    expect((await b.remove('me', 's1')).items).toEqual([]);
    expect((await createLocalStore(kv, cat).list('me')).items).toEqual([]);
  });
  it('keeps users apart and never shows others', async () => {
    const s = createLocalStore(memKV(), cat);
    await s.place('a', 's1', 'stitch-pouf', 0);
    expect((await s.list('b')).items).toEqual([]);
    expect(await s.others('b')).toEqual([]);
  });
  it('reports a refused placement and stores nothing', async () => {
    const kv = memKV(), s = createLocalStore(kv, cat);
    const r = await s.place('me', 's1', 'ghost', 0);
    expect(r.check).toEqual({ ok: false, reason: 'no-item' });
    expect((await s.list('me')).items).toEqual([]);
  });
  it('still works for the session when storage is blocked or missing', async () => {
    for (const kv of [brokenKV, null]) {
      const s = createLocalStore(kv, cat);
      await s.place('me', 's2', 'plush-star', 0);
      expect((await s.list('me')).items.length).toBe(1);
    }
  });
  it('ignores a corrupt stored value', async () => {
    const kv = memKV(); kv.setItem(`${LOCAL_KEY}.me`, '{bad');
    expect((await createLocalStore(kv, cat).list('me')).items).toEqual([]);
  });
});

describe('mock server store', () => {
  it('stores per owner under its own key and validates again', async () => {
    const kv = memKV(), s = createMockServerStore(kv, cat);
    await s.place('me', 's3', 'moon-flowers', 2);
    expect(kv.m.has(SERVER_KEY)).toBe(true); expect(kv.m.has(`${LOCAL_KEY}.me`)).toBe(false);
    expect((await createMockServerStore(kv, cat).list('me')).items[0]).toMatchObject({ spot: 's3', item: 'moon-flowers', rot: 2 });
    expect((await s.place('me', 'nope', 'moon-flowers', 0)).check.ok).toBe(false);
  });
  it('returns friends\' items only with the demo on, never the viewer\'s own', async () => {
    expect(await createMockServerStore(memKV(), cat).others('me')).toEqual([]);
    const d = createMockServerStore(memKV(), cat, { demo: true });
    expect((await d.others('me')).length).toBe(DEMO_OTHERS.length);
    expect((await d.others('demo-friend-1')).every((p) => p.owner !== 'demo-friend-1')).toBe(true);
  });
  it('can fail like a network (the controller rolls back)', async () => {
    const s = createMockServerStore(memKV(), cat, { fail: () => true });
    await expect(s.list('me')).rejects.toThrow('network');
    await expect(s.place('me', 's1', 'cloud-puff', 0)).rejects.toThrow();
  });
  it('works with a blocked storage', async () => {
    const s = createMockServerStore(brokenKV, cat);
    await s.place('me', 's1', 'cloud-puff', 0);
    expect((await s.list('me')).items.length).toBe(1);
  });
});
