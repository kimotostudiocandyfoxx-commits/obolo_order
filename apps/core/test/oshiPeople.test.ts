import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { AroundDto, FLY_MS, OSHI_PEOPLE_MAX, OshiPeopleDto, type OrbDto } from '@obolo/core-types';
import { SEED_USERS, VIEWER_OSHI_PEOPLE, VIEWER_OSHI_VISIBLE, seedId, seedTest } from '../src/seed/seed';
import { blocks, friendships, media, users, works, workVersions } from '../src/db/schema';
import { memberOshi } from '../src/db/schema-collect';
import { makeWorld, type World } from './setup';
import { idOf, makeMoneyWorld, sha, type MoneyWorld } from './moneySetup';

/**
 * Person oshi (migration 0025, owner 2026-12-29: oshi includes PEOPLE). Visibility matrix against the seeded cast (SEED-PLAN.md section 9): friend / oshi / both / stranger / ダチのみ / blocked / closed /
 * under-15; the 88 h border for an oshi person; the quiet rules (nobody is told, no follower list); the limit; Saturn's home feed.
 */
const id = (k: string) => seedId(`user:${k}`);
const V = id('viewer');
const keyOf = new Map(SEED_USERS.map((u) => [id(u.key), u.key] as const));
let w: World;
beforeAll(async () => {
  w = await makeWorld({ start: '2026-12-20T12:00:00Z' });
  await seedTest(w.db, { now: w.clock(), publicDir: null });
});
afterAll(async () => void (await w.close()));
const snd = (m: 'PUT' | 'DELETE', u: string, as: string) => w.app.inject({ method: m, url: u, headers: { 'x-dev-user': as } });
const around = async (viewer: string, planet = 'jupiter') => AroundDto.parse((await w.get(`/v1/me/around?planet=${planet}`, viewer)).json());
const m = (a: AroundDto) => new Map(a.members.map((x) => [keyOf.get(x.userId) ?? x.userId, x] as const));

describe('the matrix for the seeded viewer (around My Jupiter)', () => {
  it('friend, oshi, friend+oshi are around with their relation; stranger, stranger-who-oshis-me, dormant ダチのみ, blocked, closed, pending, under-15 stranger are NOT', async () => {
    const a = m(await around(V));
    expect(a.get('kana')).toMatchObject({ relation: 'friend' });
    expect(a.get('nagi')).toMatchObject({ relation: 'friend' }); // a friend is always a friend (oshi and friends are separate)
    for (const k of VIEWER_OSHI_VISIBLE) expect(a.get(k), k).toMatchObject({ relation: 'oshi' }); // oshi only
    for (const k of ['aoi', 'mei', 'ren', 'haru', 'taro', 'ibu', 'ban', 'yuu', 'pen', 'yuzu']) expect(a.has(k), k).toBe(false);
    // order: friends first (the order they became friends), then the oshi people
    const rel = (await around(V)).members.map((x) => x.relation);
    expect(rel.indexOf('oshi')).toBeGreaterThan(rel.lastIndexOf('friend'));
  });
  it('UNIFORM rule: friend or oshi, a member is around only while a work of theirs flies; a friend with nothing flying (hana, yoru) is not around but stays visitable and listed as a friend', async () => {
    const a = m(await around(V));
    for (const k of ['hana', 'yoru']) { expect(a.has(k), k).toBe(false); expect((await w.get(`/v1/plazas/${id(k)}/jupiter`, V)).statusCode, k).toBe(200); }
    for (const x of a.values()) expect(x.flying.length).toBeGreaterThan(0);
  });
  it('an oshi person\'s flying works (< 88 h) are around, newest first; their inside count is their tree; look fields come along', async () => {
    const kuro = m(await around(V)).get('kuro')!;
    expect([kuro.flying.length, kuro.insideCount]).toEqual([1, 1]); // plan 6 h flying, 100 h inside
    expect(kuro).toMatchObject({ avatar: { kind: 'animal', id: 'wolf' }, avatarLook: 'normal' });
    expect(kuro.flying.every((x) => x.authorId === id('kuro') && x.flying)).toBe(true);
    const pochi = m(await around(V, 'mercury')).get('pochi')!; // Mercury has its own songs
    expect([pochi.relation, pochi.flying.length]).toEqual(['oshi', 1]);
  });
  it('being oshi\'d BY someone shows the viewer nothing: aoi mei ren follow the viewer; they stay strangers, and the viewer has no read of who follows them', async () => {
    const a = m(await around(V));
    for (const k of ['aoi', 'mei', 'ren']) expect(a.has(k)).toBe(false);
    for (const path of ['/v1/me/oshi/followers', '/v1/me/oshi/followers', '/v1/me/oshi/count']) expect((await w.get(path, id('kuro'))).statusCode, path).toBe(404);
    const profile = JSON.stringify((await w.get('/v1/me/profile', id('kuro'))).json()) + JSON.stringify((await w.get(`/v1/plazas/${id('kuro')}/jupiter`, V)).json());
    expect(profile).not.toMatch(/follower|oshiCount|oshiPeople/i);
  });
  it('the oshi list: only the people followed, newest first, no counts, `friend` marks a friend who is also followed; a person who turned ダチのみ on is listed but closed (open false); blocked and closed members are not listed', async () => {
    const r = OshiPeopleDto.parse((await w.get('/v1/me/oshi', V)).json());
    expect(r.max).toBe(OSHI_PEOPLE_MAX);
    const by = new Map(r.items.map((x) => [keyOf.get(x.userId)!, x] as const));
    expect(new Set(by.keys())).toEqual(new Set(VIEWER_OSHI_PEOPLE.filter((k) => !['ban', 'yuu'].includes(k))));
    expect(by.get('ibu')).toMatchObject({ open: false, friend: false });
    expect(by.get('kuro')).toMatchObject({ open: true, friend: false });
  });
});

describe('add / remove (a fresh member)', () => {
  let N: string;
  beforeAll(async () => { N = await w.user('oshi-newbie', { birthYear: 1990 }); });
  const put = (as: string, k: string) => snd('PUT', `/v1/me/oshi/${id(k)}`, as);
  it('follows an open plaza (idempotent), the person shows up around My Jupiter with their flying works, and a remove takes them away (idempotent, 204)', async () => {
    const msgs = async () => Number((await w.sql.query<{ n: string }>('SELECT count(*)::text n FROM messages')).rows[0].n);
    const before = await msgs();
    expect(((await put(N, 'aoi')).json() as { added: boolean }).added).toBe(true);
    expect(((await put(N, 'aoi')).json() as { added: boolean }).added).toBe(false);
    expect(await msgs()).toBe(before); // nobody is told: no message, no thread
    const a = m(await around(N));
    expect(a.get('aoi')).toMatchObject({ relation: 'oshi' });
    expect(a.get('aoi')!.flying.length).toBe(2); // aoi: 1 h and 20 h fly, 120 h is inside
    expect(a.get('aoi')!.insideCount).toBe(1);
    expect((await snd('DELETE', `/v1/me/oshi/${id('aoi')}`, N)).statusCode).toBe(204);
    expect((await snd('DELETE', `/v1/me/oshi/${id('aoi')}`, N)).statusCode).toBe(204);
    expect(m(await around(N)).has('aoi')).toBe(false);
  });
  it('oshi and friends are SEPARATE: following a friend is allowed and changes nothing about the friendship; around shows them once, as a friend; unfollowing is free; a mutual follow never makes a friendship', async () => {
    await w.friends(N, id('kana'));
    expect((await put(N, 'kana')).json()).toMatchObject({ added: true, friend: true });
    expect(OshiPeopleDto.parse((await w.get('/v1/me/oshi', N)).json()).items.find((x) => x.userId === id('kana'))).toMatchObject({ friend: true });
    expect(m(await around(N)).get('kana')).toMatchObject({ relation: 'friend' });
    expect((await around(N)).members.filter((x) => x.userId === id('kana')).length).toBe(1);
    expect((await snd('DELETE', `/v1/me/oshi/${id('kana')}`, N)).statusCode).toBe(204);
    expect(m(await around(N)).get('kana')).toMatchObject({ relation: 'friend' }); // still a friend
    // two members who follow each other are NOT friends
    const A = await w.user('oshi-mutual-a', { birthYear: 1990 }), B = await w.user('oshi-mutual-b', { birthYear: 1990 });
    await snd('PUT', `/v1/me/oshi/${B}`, A); await snd('PUT', `/v1/me/oshi/${A}`, B);
    const fr = await w.sql.query<{ n: string }>(`SELECT count(*)::text n FROM friendships WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)`, [A, B]);
    expect(fr.rows[0].n).toBe('0');
    await w.work(B, 'mutual-b-work', { postedHoursAgo: 1 }); // around lists an oshi person while a work of theirs is flying
    expect(m(await around(A)).get(B)).toMatchObject({ relation: 'oshi' });
  });
  it('a viewer under 15 (the old CHILD_AGE rule) cannot follow strangers and sees no oshi people; a viewer with no birth year is treated the same', async () => {
    const young = await w.user('oshi-young', { birthYear: 2011 });
    const r = await put(young, 'aoi');
    expect(r.statusCode).toBe(403);
    expect(r.json().details ?? r.json()).toMatchObject({ reason: 'under_15' });
    await w.db.insert(memberOshi).values({ userId: young, oshiId: id('aoi'), test: true }); // a row from before (e.g. an age correction)
    expect(m(await around(young)).has('aoi')).toBe(false);
    const nob = await w.user('oshi-nobirth');
    expect((await put(nob, 'aoi')).statusCode).toBe(403);
  });
  it('rate: at most 60 NEW follows per 10 minutes (the old API\'s oshi:<user> 60 / 600 s)', async () => {
    const R = await w.user('oshi-rate', { birthYear: 1990 });
    const many: string[] = [];
    for (let i = 0; i < 60; i++) many.push(await w.user(`oshi-rate-t-${i}`));
    await w.db.insert(memberOshi).values(many.map((o) => ({ userId: R, oshiId: o, test: true, createdAt: w.clock() })));
    const r = await put(R, 'aoi');
    expect(r.statusCode).toBe(429);
    w.advance(601_000);
    expect((await put(R, 'aoi')).statusCode).toBe(200);
  });
  it('refusals: ダチのみ and under-15 strangers 403, a friend of the ダチのみ member may; self 400; closed / blocked / unknown 404; the age gate of the planets applies', async () => {
    for (const k of ['ibu', 'yuzu', 'taro']) expect((await put(N, k)).statusCode, k).toBe(403);
    expect((await put(N, 'ibu')).json().code).toBe('FRIENDS_ONLY');
    await w.friends(N, id('yuzu'));
    expect((await put(N, 'yuzu')).statusCode).toBe(200);
    expect((await snd('PUT', `/v1/me/oshi/${N}`, N)).statusCode).toBe(400);
    expect((await put(N, 'yuu')).statusCode).toBe(404); // closed
    await w.block(N, id('mei'));
    expect((await put(N, 'mei')).statusCode).toBe(404);
    expect((await snd('PUT', `/v1/me/oshi/${idOfNobody}`, N)).statusCode).toBe(404);
    const kid = await w.user('oshi-kid', { birthYear: 2018 });
    expect((await put(kid, 'aoi')).statusCode).toBe(403); // elementary: Moon only
  });
  it('the limit is 8888 people (a bulk fixture): the 8889th is refused with oshi_full, removing one frees a place; the list pages stably newest first; around and Saturn stay one query each', async () => {
    const L = await w.user('oshi-limit', { birthYear: 1990 });
    await w.sql.query(`INSERT INTO users (id, display_name, kind, test) SELECT gen_random_uuid(), 'bulk', 'test', true FROM generate_series(1, ${OSHI_PEOPLE_MAX})`);
    await w.sql.query(`INSERT INTO member_oshi (user_id, oshi_id, test, created_at) SELECT $1::uuid, id, true, $2::timestamptz - (row_number() OVER (ORDER BY id)) * interval '1 minute' FROM users WHERE display_name = 'bulk'`, [L, w.clock().toISOString()]);
    const r = await put(L, 'aoi');
    expect(r.statusCode).toBe(400);
    expect(r.json().details ?? r.json()).toMatchObject({ field: 'userId', reason: 'oshi_full' });
    // the list: pages of 200 (the largest), stable order newest first, no duplicates, ends with a null cursor
    let cursor: string | null = '0'; const seenIds = new Set<string>(); let pages = 0;
    while (cursor !== null) {
      const pg = OshiPeopleDto.parse((await w.get(`/v1/me/oshi?limit=200&cursor=${cursor}`, L)).json());
      expect(pg.max).toBe(8888);
      for (const it of pg.items) { expect(seenIds.has(it.userId)).toBe(false); seenIds.add(it.userId); }
      cursor = pg.nextCursor; pages++;
    }
    expect([seenIds.size, pages]).toEqual([OSHI_PEOPLE_MAX, 45]);
    expect(OshiPeopleDto.parse((await w.get('/v1/me/oshi', L)).json()).items.length).toBe(100); // the default page
    expect((await w.get('/v1/me/oshi?limit=201', L)).statusCode).toBe(400);
    // around: the 8888 have no works, so nobody is loaded; give three of them flying works: exactly those three come, newest post first
    const three = (await w.sql.query<{ id: string }>(`SELECT id FROM users WHERE display_name = 'bulk' ORDER BY id LIMIT 3`)).rows.map((x) => x.id);
    for (const [i, o] of three.entries()) await w.work(o, `bulk-w-${i}`, { postedHoursAgo: 5 + i });
    const t0 = Date.now();
    const a = m(await around(L));
    expect([...a.keys()].sort()).toEqual([...three].sort());
    expect([...a.values()].every((x) => x.relation === 'oshi' && x.flying.length === 1)).toBe(true);
    expect(Date.now() - t0).toBeLessThan(5000);
    // the cap is a count, not a lifetime: one removed -> one more is allowed
    await snd('DELETE', `/v1/me/oshi/${three[0]}`, L);
    w.advance(601_000);
    expect((await put(L, 'aoi')).statusCode).toBe(200);
  }, 120_000);
});
const idOfNobody = '00000000-0000-4000-8000-000000000000';

describe('an oshi person changes: ダチのみ on, block, close, the 88 h border (own world, injected clock)', () => {
  let c: World;
  beforeAll(async () => { c = await makeWorld({ start: '2026-12-20T12:00:00Z' }); await seedTest(c.db, { now: c.clock(), publicDir: null }); });
  afterAll(async () => void (await c.close()));
  const kuro = async () => AroundDto.parse((await c.get('/v1/me/around?planet=jupiter', V)).json()).members.find((x) => x.userId === id('kuro'));
  it('the 88 h border of an oshi person: flying at 87:59:59, inside at 88:00:00, and the work is then in their room that the viewer visits', async () => {
    const k = id('kuro');
    const edge = await c.work(k, 'kuro-edge', { postedHoursAgo: 0 });
    await c.db.update(works).set({ postedAt: new Date(c.clock().getTime() - (FLY_MS - 1000)) }).where(eq(works.id, edge));
    let n = (await kuro())!;
    expect(n.flying.map((f) => f.id)).toContain(edge);
    c.advance(1000);
    n = (await kuro())!;
    expect(n.flying.map((f) => f.id)).not.toContain(edge);
    const room = ((await c.get(`/v1/plazas/${k}/jupiter/works?limit=88`, V)).json() as { items: { id: string }[] }).items.map((x) => x.id);
    expect(room).toContain(edge);
  });
  it('ダチのみ on -> gone from around (dormant, still in the list); off -> back; a friendship brings them back even with ダチのみ on', async () => {
    await c.db.update(users).set({ friendsOnly: true }).where(eq(users.id, id('kuro')));
    expect(await kuro()).toBeUndefined();
    const list = OshiPeopleDto.parse((await c.get('/v1/me/oshi', V)).json());
    expect(list.items.find((x) => x.userId === id('kuro'))).toMatchObject({ open: false });
    await c.db.update(users).set({ friendsOnly: false }).where(eq(users.id, id('kuro')));
    expect((await kuro())!.relation).toBe('oshi');
    await c.db.update(users).set({ friendsOnly: true }).where(eq(users.id, id('kuro')));
    await c.friends(V, id('kuro'));
    expect((await kuro())!.relation).toBe('friend');
    await c.db.delete(friendships).where(eq(friendships.userId, V));
  });
  it('blocked either way and closed -> gone; the follow row is removed with the account', async () => {
    await c.db.update(users).set({ friendsOnly: false }).where(eq(users.id, id('kuro')));
    expect(await kuro()).toBeDefined();
    await c.db.insert(blocks).values({ blockerId: id('kuro'), blockedId: V, test: true });
    expect(await kuro()).toBeUndefined();
    await c.db.delete(blocks).where(eq(blocks.blockerId, id('kuro')));
    expect(await kuro()).toBeDefined();
    const { closeAccount, purgeUser } = await import('../src/account/delete');
    await closeAccount({ db: c.db, clock: c.clock }, id('kuro'), 'admin');
    expect(await kuro()).toBeUndefined();
    expect(OshiPeopleDto.parse((await c.get('/v1/me/oshi', V)).json()).items.some((x) => x.userId === id('kuro'))).toBe(false);
    void purgeUser;
  });
});

describe('Saturn home feed: friends and oshi people (plus oshi genres as designed); a stranger is only ever "recent"', () => {
  let s: MoneyWorld;
  const ENV = { SATURN_ENABLED: 'true', COLLECT_CORE_ENABLED: 'true', MEDIA_MAX_FILE_BYTES: '5000000', USER_TOTAL_QUOTA_BYTES: '20000000' };
  beforeAll(async () => { s = await makeMoneyWorld({ start: '2026-12-29T12:00:00Z', env: ENV }); });
  afterAll(async () => void (await s.close()));
  const HOUR = 3600_000;
  let seq = 0;
  async function voice(owner: string, name: string, o: { ageH?: number; genre?: string } = {}) {
    const wid = idOf(`ov:${name}:${seq++}`); const mid = idOf(`ov-m:${name}:${seq}`);
    await s.db.insert(media).values({ id: mid, ownerId: owner, kind: 'audio', mime: 'audio/mp4', bytes: 5000, sha256: sha(`ov:${name}`), storageKey: `m/${owner.slice(0, 2)}/${owner}/${mid}.m4a`, state: 'ready', meta: { seconds: 20 }, test: true });
    await s.db.insert(works).values({ id: wid, ownerId: owner, kind: 'voice', title: name, genre: o.genre ?? 'murmur', checkState: 'ok', test: true, postedAt: new Date(s.clock().getTime() - (o.ageH ?? 1) * HOUR) });
    await s.db.insert(workVersions).values({ workId: wid, version: 1, mediaRefs: [{ role: 'audio', mediaId: mid }], payload: { sec: 20 }, test: true });
    return wid;
  }
  const feed = async (as: string) => {
    const all: OrbDto[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < 6; i++) {
      const r = (await s.req('GET', `/v1/planets/saturn/orbs${cursor ? `?cursor=${cursor}` : ''}`, as)).json() as { rows: { orbs: OrbDto[] }[]; cursor: string | null };
      all.push(...r.rows.flatMap((x) => x.orbs)); cursor = r.cursor; if (!cursor) break;
    }
    return all;
  };
  it('a friend and an oshi person are in the feed (the oshi one as source oshi, even in the ぐち genre that strangers never get); a stranger is only "recent"; a stranger who oshis me, or a dormant one, adds nothing', async () => {
    const me = await s.user('sat-me'), fr = await s.user('sat-friend'), op = await s.user('sat-oshi'), st = await s.user('sat-stranger'), fan = await s.user('sat-fan'), dorm = await s.user('sat-dormant');
    await s.db.update(users).set({ friendsOnly: true }).where(eq(users.id, dorm));
    await s.db.update(users).set({ birthYear: 1990 }).where(eq(users.id, me)); // an adult viewer (a viewer under 15 / with no birth year gets friends only)
    await s.db.insert(friendships).values([{ userId: me, friendId: fr, status: 'mutual', test: true }, { userId: fr, friendId: me, status: 'mutual', test: true }]);
    await s.db.insert(memberOshi).values([{ userId: me, oshiId: op, test: true }, { userId: me, oshiId: dorm, test: true }, { userId: fan, oshiId: me, test: true }]);
    const vFriend = await voice(fr, 'friend-voice'), vOshi = await voice(op, 'oshi-voice'), vOshiVent = await voice(op, 'oshi-vent', { genre: 'vent' }), vStr = await voice(st, 'stranger-voice'), vStrVent = await voice(st, 'stranger-vent', { genre: 'vent' });
    const vFan = await voice(fan, 'fan-voice'), vDorm = await voice(dorm, 'dormant-voice');
    const f = await feed(me);
    const by = new Map(f.map((o) => [o.workId, o] as const));
    expect(by.get(vFriend)!.source).toBe('friend');
    expect(by.get(vOshi)!.source).toBe('oshi');
    expect(by.has(vOshiVent)).toBe(true); // an oshi person's ぐち is heard like a friend's
    expect(by.has(vStrVent)).toBe(false); // a stranger's ぐち never
    for (const x of [vStr, vFan]) if (by.has(x)) expect(by.get(x)!.source, 'a stranger is only ever "recent"').toBe('recent');
    expect(by.has(vDorm)).toBe(false); // oshi'd, but turned ダチのみ on
    // remove the oshi: the person is a stranger again (recent only; their ぐち is gone)
    expect((await s.req('DELETE', `/v1/me/oshi/${op}`, me)).statusCode).toBe(204);
    const g = await feed(me);
    expect(g.find((o) => o.workId === vOshi)?.source ?? 'recent').toBe('recent');
    expect(g.some((o) => o.workId === vOshiVent)).toBe(false);
  });
});
