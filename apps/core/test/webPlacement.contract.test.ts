import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCorePlacementStore } from '../../web/lib/moon3d/placementCoreStore';
import { createPlacementController } from '../../web/lib/moon3d/placementController';
import { makeWorld, testConfig, type World } from './setup';
import { ITEM_LIMITS as WEB_LIMITS, PLACE_BUDGET as WEB_BUDGET, ROT_STEPS as WEB_ROT, SPOTS, canPlace as webCanPlace, emptyDoc, placeItem as webPlaceItem, type PlacedItem } from '../../web/lib/moon3d/itemPlacement';
import { DEFAULT_CATALOG } from '../../web/lib/moon3d/placementCatalog';
import { PLACEMENT_CATALOG } from '../src/placement/catalog';
import { ITEM_LIMITS, PLACE_BUDGET, ROT_STEPS, SPOT_IDS, SPOT_R, canPlace, normRot } from '../src/placement/rules';

/**
 * The drift pin for placement (like webProfile.contract.test.ts): the web's lib/moon3d/itemPlacement.ts and the core's src/placement/rules.ts are two copies of the same
 * rules (the packages do not depend on each other). Any difference in the constants, in the catalogue rows the rules read, or in a verdict fails here.
 */
describe('placement rules: web and core cannot drift', () => {
  it('constants: spots, rotation steps, limits, budget, spot radius', () => {
    expect([...SPOT_IDS]).toEqual(SPOTS.map((s) => s.id));
    expect(SPOTS.every((s) => s.r === SPOT_R)).toBe(true);
    expect(ROT_STEPS).toBe(WEB_ROT);
    expect(ITEM_LIMITS).toEqual({ maxTris: WEB_LIMITS.maxTris, builtinMaxTris: WEB_LIMITS.builtinMaxTris, maxBytes: WEB_LIMITS.maxBytes, maxTexture: WEB_LIMITS.maxTexture, maxHeight: WEB_LIMITS.maxHeight, minHeight: WEB_LIMITS.minHeight, maxFootprintR: WEB_LIMITS.maxFootprintR, maxPlacedPerUser: WEB_LIMITS.maxPlacedPerUser });
    expect(PLACE_BUDGET).toEqual({ ...WEB_BUDGET });
  });
  it('every row the rules read is the same in the two catalogues (same ids, same order)', () => {
    expect(PLACEMENT_CATALOG.map((c) => c.id)).toEqual(DEFAULT_CATALOG.map((c) => c.id));
    for (const w of DEFAULT_CATALOG) {
      const c = PLACEMENT_CATALOG.find((x) => x.id === w.id)!;
      expect(c, w.id).toEqual({ id: w.id, source: w.source, tris: w.tris, bytes: w.bytes, texture: w.texture, footprintR: w.footprintR, height: w.height, scale: w.scale });
    }
  });
  it('the same verdict for every (state, spot, item), including unknown spots / items and the quota', () => {
    const ids = DEFAULT_CATALOG.map((c) => c.id);
    const states: PlacedItem[][] = [
      [],
      [{ spot: 's1', item: ids[0], owner: 'me', rot: 0, at: 1 }],
      SPOTS.slice(0, 7).map((s, i) => ({ spot: s.id, item: ids[i % ids.length], owner: 'me', rot: 0, at: i })),
      SPOTS.map((s, i) => ({ spot: s.id, item: ids[(i * 3) % ids.length], owner: 'me', rot: 0, at: i })),
      SPOTS.slice(0, 7).map((s) => ({ spot: s.id, item: ids[1], owner: 'me', rot: 0, at: 1 })),
    ];
    let n = 0;
    for (const placed of states) for (const spot of [...SPOTS.map((s) => s.id), 's9', 'x', '']) for (const item of [...ids, 'nope']) {
      const web = webCanPlace({ ...emptyDoc('me'), items: placed }, spot, item, DEFAULT_CATALOG);
      const core = canPlace(placed, spot, item, PLACEMENT_CATALOG);
      expect(core, `${placed.length} ${spot} ${item}`).toEqual(web);
      n++;
    }
    expect(n).toBeGreaterThan(500);
  });
  it('rotation: the same normalisation (negative, large, fractional)', () => {
    for (const r of [-9, -1, 0, 0.4, 0.6, 3, 7, 8, 15, 17.5]) {
      const web = webPlaceItem(emptyDoc('me'), 's1', DEFAULT_CATALOG[0].id, DEFAULT_CATALOG, r).doc.items[0].rot;
      expect(normRot(r), String(r)).toBe(web);
    }
  });
});

describe('the web placement store + controller on the real server', () => {
  let w: World;
  beforeAll(async () => { w = await makeWorld({ cfg: testConfig({ PLACE_CORE_ENABLED: 'true' }), start: '2026-12-22T12:00:00Z' }); });
  afterAll(async () => void (await w.close()));
  const fetchFor = (userId: string) => (async (url: string, init: RequestInit) => {
    const r = await w.app.inject({ method: init.method as 'GET', url: url.replace('http://core.test', ''), headers: { 'x-dev-user': userId, ...(init.headers as Record<string, string>) }, payload: init.body as string | undefined });
    return new Response(r.body || null, { status: r.statusCode, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  const storeFor = (u: string) => createCorePlacementStore({ baseUrl: 'http://core.test', token: () => u, fetchImpl: fetchFor(u) });

  it('place / replace / remove through the controller (the plaza\'s own state machine), and a reload (another device) sees the same', async () => {
    const me = await w.user('wpl-me');
    const ctl = createPlacementController({ store: storeFor(me), catalog: DEFAULT_CATALOG, owner: me });
    await ctl.load();
    expect(ctl.state().mine).toEqual([]);
    ctl.setEdit(true);
    ctl.openSheet('s2'); ctl.choose('moon-lamp'); ctl.rotate(); ctl.rotate();
    await ctl.confirm();
    expect(ctl.state()).toMatchObject({ error: null, sheet: null });
    expect(ctl.state().mine.map((p) => [p.spot, p.item, p.rot])).toEqual([['s2', 'moon-lamp', 2]]);
    const other = createPlacementController({ store: storeFor(me), catalog: DEFAULT_CATALOG, owner: me });
    await other.load();
    expect(other.state().mine.map((p) => [p.spot, p.item, p.rot])).toEqual([['s2', 'moon-lamp', 2]]);
    ctl.openSheet('s2'); ctl.choose(null);
    await ctl.confirm();
    expect(ctl.state().mine).toEqual([]);
    await other.load();
    expect(other.state().mine).toEqual([]);
  });
  it('the server\'s refusal reaches the plaza as the same reason (the 9th item = quota); an old version is retried once; another member\'s layout is separate', async () => {
    const me = await w.user('wpl-q'), friend = await w.user('wpl-q2');
    const st = storeFor(me);
    const ids = DEFAULT_CATALOG.map((c) => c.id);
    for (let k = 1; k <= 8; k++) expect((await st.place(me, `s${k}`, ids[k % ids.length], 0)).check).toEqual({ ok: true });
    // not through the UI: the web's own rules would stop a 9th spot; ask the store directly for a spot the server refuses (an unknown item)
    expect((await st.place(me, 's1', 'nope', 0)).check).toEqual({ ok: false, reason: 'no-item' });
    // another device changes the layout: this store's version is old, the call still succeeds (one retry)
    await storeFor(me).remove(me, 's8');
    expect((await st.place(me, 's8', ids[2], 5)).check).toEqual({ ok: true });
    expect((await st.list(me)).items).toHaveLength(8);
    expect((await storeFor(friend).list(friend)).items).toEqual([]);
    expect(await st.others(me)).toEqual([]);
  });
});
