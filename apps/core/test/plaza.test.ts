import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { events, plazas, users } from '../src/db/schema';
import { relationOf } from '../src/relation';
import { makeWorld, type World } from './setup';

let w: World;
beforeAll(async () => void (w = await makeWorld()));
afterAll(async () => void (await w.close()));

describe('relationOf', () => {
  it('self beats blocked beats dachi beats guest', () => {
    expect(relationOf({ self: true, blocked: true, mutual: true })).toBe('self');
    expect(relationOf({ self: false, blocked: true, mutual: true })).toBe('blocked');
    expect(relationOf({ self: false, blocked: false, mutual: true })).toBe('dachi');
    expect(relationOf({ self: false, blocked: false, mutual: false })).toBe('guest');
  });
});

describe('GET /v1/plazas/:userId/:planet: relation x ダチのみ (table-driven)', () => {
  const cases: { rel: 'self' | 'dachi' | 'guest' | 'blocked'; fo: boolean; expect: number; code?: string }[] = [
    { rel: 'self', fo: false, expect: 200 },
    { rel: 'self', fo: true, expect: 200 },
    { rel: 'dachi', fo: false, expect: 200 },
    { rel: 'dachi', fo: true, expect: 200 },
    { rel: 'guest', fo: false, expect: 200 },
    { rel: 'guest', fo: true, expect: 403, code: 'FRIENDS_ONLY' },
    { rel: 'blocked', fo: false, expect: 404, code: 'NOT_FOUND' },
    { rel: 'blocked', fo: true, expect: 404, code: 'NOT_FOUND' },
  ];
  it.each(cases)('$rel viewing a plaza with ダチのみ=$fo -> $expect', async (c) => {
    const owner = await w.user(`owner-${c.rel}-${c.fo}`, { friendsOnly: c.fo });
    const viewer = c.rel === 'self' ? owner : await w.user(`viewer-${c.rel}-${c.fo}`);
    if (c.rel === 'dachi') await w.friends(owner, viewer);
    if (c.rel === 'blocked') await w.block(viewer, owner);
    const r = await w.get(`/v1/plazas/${owner}/jupiter`, viewer);
    expect(r.statusCode).toBe(c.expect);
    if (c.code) expect(r.json().code).toBe(c.code);
    else expect(r.json()).toMatchObject({ userId: owner, planet: 'jupiter', relation: c.rel, friendsOnly: c.fo, gated: false });
  });
  it('the blocked side cannot see either (blocking hides both ways)', async () => {
    const a = await w.user('blk-a');
    const b = await w.user('blk-b');
    await w.block(a, b);
    expect((await w.get(`/v1/plazas/${a}/jupiter`, b)).statusCode).toBe(404);
    expect((await w.get(`/v1/plazas/${b}/jupiter`, a)).statusCode).toBe(404);
  });
  it('a one-way "requested" friendship is not a dachi', async () => {
    const o = await w.user('req-o', { friendsOnly: true });
    const v = await w.user('req-v');
    await w.db.insert((await import('../src/db/schema')).friendships).values({ userId: v, friendId: o, status: 'requested', test: true });
    expect((await w.get(`/v1/plazas/${o}/jupiter`, v)).statusCode).toBe(403);
  });
  it('under-15 owner is always ダチのみ, whatever the stored switch', async () => {
    const o = await w.user('kid', { friendsOnly: false, birthYear: 2016 });
    const v = await w.user('kid-guest');
    const r = await w.get(`/v1/plazas/${o}/jupiter`, v);
    expect(r.statusCode).toBe(403);
    await w.friends(o, v);
    const ok = await w.get(`/v1/plazas/${o}/jupiter`, v);
    expect(ok.statusCode).toBe(200);
    expect(ok.json().friendsOnly).toBe(true);
  });
  it('ageClass / birth year / age band never appear in any plaza, list or me response', async () => {
    const o = await w.user('age-o', { birthYear: 2016 });
    const v = await w.user('age-v', { birthYear: 1990 });
    await w.friends(o, v);
    const bodies = [
      (await w.get(`/v1/plazas/${o}/jupiter`, v)).body,
      (await w.get(`/v1/plazas/${o}/mercury`, o)).body,
      (await w.get('/v1/plazas?planet=jupiter&near=me', v)).body,
      (await w.get('/v1/me', o)).body,
    ];
    for (const b of bodies) expect(b).not.toMatch(/ageClass|ageBand|age_band|birth|"u15"|"18\+"|15-17/i);
  });
  it('a missing, deleted or unreleased target', async () => {
    const v = await w.user('miss-v');
    expect((await w.get(`/v1/plazas/99999999-9999-4999-8999-999999999999/jupiter`, v)).statusCode).toBe(404);
    expect((await w.get(`/v1/plazas/not-a-uuid/jupiter`, v)).statusCode).toBe(400);
    const gone = await w.user('gone', { status: 'deleted' });
    expect((await w.get(`/v1/plazas/${gone}/jupiter`, v)).statusCode).toBe(404);
    const live = await w.user('live');
    const r = await w.get(`/v1/plazas/${live}/saturn`, v);
    expect(r.statusCode).toBe(404);
    expect(r.json().code).toBe('PLANET_NOT_OPEN');
    expect((await w.get(`/v1/plazas/${live}/narnia`, v)).json().code).toBe('PLANET_NOT_OPEN');
  });
  it('needs a login', async () => {
    expect((await w.get(`/v1/plazas/${await w.user('anon-o')}/jupiter`)).statusCode).toBe(401);
  });
});

describe('plaza shape', () => {
  it('a plaza nobody wrote yet: version 0, no oshi, stage from the works inside; online from last_seen', async () => {
    const o = await w.user('shape-o');
    const v = await w.user('shape-v');
    for (let i = 0; i < 3; i++) await w.work(o, `shape-w${i}`, { postedHoursAgo: 100 + i });
    await w.work(o, 'shape-flying', { postedHoursAgo: 1 });
    await w.work(o, 'shape-private', { postedHoursAgo: null });
    await w.work(o, 'shape-song', { kind: 'song', postedHoursAgo: 200 });
    const r = (await w.get(`/v1/plazas/${o}/jupiter`, v)).json();
    expect(r).toMatchObject({ worksCount: 3, stage: 2, oshi: [], rings: [], form: null, version: 0, online: false });
    const m = (await w.get(`/v1/plazas/${o}/mercury`, v)).json();
    expect(m.worksCount).toBe(1); // the song, by kind
    await w.get('/v1/me', o); // the owner opens the app: seen now
    expect((await w.get(`/v1/plazas/${o}/jupiter`, v)).json().online).toBe(true);
    w.advance(6 * 60_000);
    expect((await w.get(`/v1/plazas/${o}/jupiter`, v)).json().online).toBe(false);
  });
  it('sends an ETag equal to the version', async () => {
    const o = await w.user('etag-o');
    expect((await w.get(`/v1/plazas/${o}/jupiter`, o)).headers.etag).toBe('"0"');
  });
});

describe('GET /v1/plazas?planet=&near=me', () => {
  it('friends first in the order they became dachi, then seeded test users; ダチのみ plazas of strangers are shells; blocked never appear', async () => {
    const me = await w.user('list-me');
    const f2 = await w.user('list-f2');
    const f1 = await w.user('list-f1');
    await w.friends(me, f2, '2026-12-02T00:00:00Z');
    await w.friends(me, f1, '2026-12-01T00:00:00Z');
    const stranger = await w.user('list-stranger');
    const gatedStranger = await w.user('list-gated', { friendsOnly: true });
    const blockedOne = await w.user('list-blocked');
    await w.block(me, blockedOne);
    await w.db.insert(plazas).values({ userId: f1, planet: 'jupiter', oshi: [{ categoryId: 'cat', word: 'ねこ' }], test: true });
    const items = (await w.get('/v1/plazas?planet=jupiter&near=me&limit=88', me)).json().items as { userId: string; relation: string; gated: boolean; oshi: unknown[] }[];
    const ids = items.map((x) => x.userId);
    expect(ids.slice(0, 2)).toEqual([f1, f2]);
    expect(ids).toContain(stranger);
    expect(ids).not.toContain(blockedOne);
    expect(ids).not.toContain(me);
    expect(items.find((x) => x.userId === f1)).toMatchObject({ relation: 'dachi', gated: false });
    expect(items.find((x) => x.userId === f1)!.oshi).toHaveLength(1);
    expect(items.find((x) => x.userId === gatedStranger)).toMatchObject({ relation: 'guest', gated: true, oshi: [], worksCount: 0, friendsOnly: true });
  });
  it('rejects an unreleased planet', async () => {
    const me = await w.user('list-me2');
    expect((await w.get('/v1/plazas?planet=venus', me)).json().code).toBe('PLANET_NOT_OPEN');
  });
});

describe('PUT /v1/me/friends-only', () => {
  it('sets the one ダチのみ switch for all planets and records an event', async () => {
    const me = await w.user('fo-me');
    expect((await w.get('/v1/me', me)).json()).toMatchObject({ friendsOnly: false, effectiveFriendsOnly: false }); // default off
    const r = await w.send('PUT', '/v1/me/friends-only', me, { friendsOnly: true });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ friendsOnly: true, effectiveFriendsOnly: true });
    const ev = await w.db.select().from(events).where(and(eq(events.type, 'friends_only.set'), eq(events.actorId, me)));
    expect(ev).toHaveLength(1);
    expect(ev[0].test).toBe(true);
    expect((await w.send('PUT', '/v1/me/friends-only', me, { friendsOnly: 'nobody' })).statusCode).toBe(400);
    expect((await w.send('PUT', '/v1/me/friends-only', me, { friendsOnly: false, extra: 1 })).statusCode).toBe(400);
    expect((await w.send('PUT', '/v1/me/plaza-lock', me, { friendsOnly: false })).statusCode).toBe(404); // the old route is gone (nothing used it)
  });
  it('an under-15 user cannot switch it off', async () => {
    const kid = await w.user('fo-kid', { birthYear: 2016, friendsOnly: true });
    const r = await w.send('PUT', '/v1/me/friends-only', kid, { friendsOnly: false });
    expect(r.statusCode).toBe(403);
    expect(r.json().code).toBe('AGE_RESTRICTED');
    const [row] = await w.db.select().from(users).where(eq(users.id, kid));
    expect(row.friendsOnly).toBe(true);
  });
});

describe('PATCH /v1/plazas/me/:planet (If-Match)', () => {
  it('first write needs If-Match 0, then each write needs the current version; a stale one is 409 STALE_VERSION', async () => {
    const me = await w.user('patch-me');
    const body = { oshi: [{ categoryId: 'cat', word: 'ねこ' }] };
    expect((await w.send('PATCH', '/v1/plazas/me/jupiter', me, body)).statusCode).toBe(428);
    const first = await w.send('PATCH', '/v1/plazas/me/jupiter', me, body, { 'if-match': '0' });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({ version: 1, oshi: [{ categoryId: 'cat', word: 'ねこ' }] });
    expect(first.headers.etag).toBe('"1"');
    const again0 = await w.send('PATCH', '/v1/plazas/me/jupiter', me, body, { 'if-match': '0' });
    expect(again0.statusCode).toBe(409);
    expect(again0.json().code).toBe('STALE_VERSION');
    const second = await w.send('PATCH', '/v1/plazas/me/jupiter', me, { form: { shape: 'round' } }, { 'if-match': '"1"' });
    expect(second.json()).toMatchObject({ version: 2, form: { shape: 'round' }, oshi: [{ categoryId: 'cat', word: 'ねこ' }] });
    const stale = await w.send('PATCH', '/v1/plazas/me/jupiter', me, { form: { shape: 'sq' } }, { 'if-match': '1' });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().code).toBe('STALE_VERSION');
    expect((await w.get(`/v1/plazas/${me}/jupiter`, me)).json().form).toEqual({ shape: 'round' });
    const ev = await w.db.select().from(events).where(and(eq(events.type, 'plaza.edit'), eq(events.actorId, me)));
    expect(ev).toHaveLength(2);
  });
  it('each planet has its own plaza row and version', async () => {
    const me = await w.user('patch-planets');
    await w.send('PATCH', '/v1/plazas/me/jupiter', me, { form: { a: 1 } }, { 'if-match': '0' });
    const m = await w.send('PATCH', '/v1/plazas/me/mercury', me, { form: { b: 1 } }, { 'if-match': '0' });
    expect(m.statusCode).toBe(200);
    expect(m.json().version).toBe(1);
  });
  it('validates: more than 8 oshi, nothing to change, unknown fields, bad If-Match, unreleased planet', async () => {
    const me = await w.user('patch-bad');
    const nine = Array.from({ length: 9 }, (_, i) => ({ categoryId: 'c', word: String(i) }));
    expect((await w.send('PATCH', '/v1/plazas/me/jupiter', me, { oshi: nine }, { 'if-match': '0' })).statusCode).toBe(400);
    expect((await w.send('PATCH', '/v1/plazas/me/jupiter', me, {}, { 'if-match': '0' })).statusCode).toBe(400);
    expect((await w.send('PATCH', '/v1/plazas/me/jupiter', me, { friendsOnly: false }, { 'if-match': '0' })).statusCode).toBe(400);
    expect((await w.send('PATCH', '/v1/plazas/me/jupiter', me, { form: {} }, { 'if-match': 'abc' })).statusCode).toBe(400);
    expect((await w.send('PATCH', '/v1/plazas/me/saturn', me, { form: {} }, { 'if-match': '0' })).json().code).toBe('PLANET_NOT_OPEN');
  });
  it('rings may hold only your own works, once each', async () => {
    const me = await w.user('ring-me');
    const other = await w.user('ring-other');
    const mine = await w.work(me, 'ring-mine', { postedHoursAgo: 100 });
    const theirs = await w.work(other, 'ring-theirs', { postedHoursAgo: 100 });
    const ring = (id: string, workIds: string[]) => ({ id, name: id, order: 0, workIds });
    expect((await w.send('PATCH', '/v1/plazas/me/jupiter', me, { rings: [ring('auto', [theirs])] }, { 'if-match': '0' })).statusCode).toBe(400);
    expect((await w.send('PATCH', '/v1/plazas/me/jupiter', me, { rings: [ring('a', [mine]), ring('b', [mine])] }, { 'if-match': '0' })).statusCode).toBe(400);
    expect((await w.send('PATCH', '/v1/plazas/me/jupiter', me, { rings: [ring('a', []), ring('a', [])] }, { 'if-match': '0' })).statusCode).toBe(400);
    const ok = await w.send('PATCH', '/v1/plazas/me/jupiter', me, { rings: [ring('auto', [mine])] }, { 'if-match': '0' });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().rings).toEqual([{ id: 'auto', name: 'auto', order: 0, workIds: [mine] }]);
  });
  it('is only ever the caller\'s own plaza (no userId in the path)', async () => {
    const a = await w.user('own-a');
    const b = await w.user('own-b');
    await w.send('PATCH', '/v1/plazas/me/jupiter', a, { form: { who: 'a' } }, { 'if-match': '0' });
    expect((await w.get(`/v1/plazas/${b}/jupiter`, b)).json().form).toBeNull();
    const [row] = await w.db.select().from(plazas).where(eq(plazas.userId, a));
    expect(row.test).toBe(true);
  });
});
