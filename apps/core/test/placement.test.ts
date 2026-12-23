import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PLACEMENT_CATALOG } from '../src/placement/catalog';
import { deleteUserPlacements } from '../src/placement/service';
import { makeWorld, testConfig, type World } from './setup';

/** Stage 3A step 3: the member's placed items are stored by the core (own items only), validated again with the web's rules. */
let w: World;
beforeAll(async () => { w = await makeWorld({ cfg: testConfig({ PLACE_CORE_ENABLED: 'true' }), start: '2026-12-22T12:00:00Z' }); });
afterAll(async () => void (await w.close()));
const IDS = PLACEMENT_CATALOG.map((c) => c.id);
const put = (as: string, spot: string, body: object, h: Record<string, string> = {}) => w.send('PUT', `/v1/me/placements/${spot}`, as, body, h);
const get = async (as: string) => (await w.get('/v1/me/placements', as)).json();
const del = (as: string, spot: string, h: Record<string, string> = {}) => w.app.inject({ method: 'DELETE', url: `/v1/me/placements/${spot}`, headers: { 'x-dev-user': as, ...h } });

describe('placements', () => {
  it('is off by default (FEATURE_DISABLED) and needs a login', async () => {
    const off = await makeWorld();
    const u = await off.user('pl-off');
    expect((await off.get('/v1/me/placements', u)).json().code).toBe('FEATURE_DISABLED');
    await off.close();
    expect((await w.get('/v1/me/placements')).statusCode).toBe(401);
  });
  it('an empty layout, then place / replace / rotate / remove; versions grow; the rotation is stored as 0..7', async () => {
    const me = await w.user('pl-me');
    expect(await get(me)).toEqual({ v: 2, items: [], version: 1 });
    const a = await put(me, 's1', { item: IDS[0], rot: 3 });
    expect(a.statusCode).toBe(200);
    expect(a.json()).toMatchObject({ check: { ok: true }, doc: { v: 2, version: 2, items: [{ spot: 's1', item: IDS[0], rot: 3 }] } });
    await put(me, 's3', { item: IDS[1] });
    const rep = await put(me, 's1', { item: IDS[2], rot: 7 }); // replacing the own item on a spot
    expect(rep.json().doc.items.map((i: { spot: string; item: string; rot: number }) => [i.spot, i.item, i.rot])).toEqual([['s1', IDS[2], 7], ['s3', IDS[1], 0]]);
    expect(rep.json().doc.version).toBe(4);
    expect((await put(me, 's1', { item: IDS[2], rot: 8 })).statusCode).toBe(400); // out of range
    const gone = await del(me, 's1');
    expect(gone.json().items.map((i: { spot: string }) => i.spot)).toEqual(['s3']);
    expect((await del(me, 's1')).json().version).toBe(gone.json().version); // an empty spot: nothing changes
    expect((await del(me, 's9')).statusCode).toBe(400);
  });
  it('the web\'s reasons: no-item, no-spot, quota (the 9th spot), and each member has their own layout only', async () => {
    const me = await w.user('pl-q'), other = await w.user('pl-q2');
    const bad = await put(me, 's1', { item: 'nope' });
    expect(bad.statusCode).toBe(422);
    expect(bad.json()).toMatchObject({ code: 'BAD_REQUEST', details: { field: 'item', reason: 'no-item' } });
    expect((await put(me, 's9', { item: IDS[0] })).statusCode).toBe(400);
    for (let k = 1; k <= 8; k++) expect((await put(me, `s${k}`, { item: IDS[k % IDS.length] })).statusCode).toBe(200);
    expect((await get(me)).items).toHaveLength(8);
    expect((await get(other)).items).toEqual([]);
    expect((await put(me, 's8', { item: IDS[0] })).statusCode).toBe(200); // replacing is not a 9th item
  });
  it('If-Match: a stale version is 409; the right one passes', async () => {
    const me = await w.user('pl-ifm');
    await put(me, 's1', { item: IDS[0] });
    const v = (await get(me)).version as number;
    const stale = await put(me, 's2', { item: IDS[1] }, { 'if-match': String(v - 1) });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().code).toBe('STALE_VERSION');
    expect((await put(me, 's2', { item: IDS[1] }, { 'if-match': String(v) })).statusCode).toBe(200);
    expect((await del(me, 's2', { 'if-match': '1' })).statusCode).toBe(409);
  });
  it('delete me removes the layout', async () => {
    const me = await w.user('pl-del');
    await put(me, 's1', { item: IDS[0] });
    expect(await deleteUserPlacements(w.db, me)).toBe(1);
    expect((await get(me)).items).toEqual([]);
  });
});
