import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { EXPLORE_GENRE_IDS, SATURN_GENRE_IDS, type OrbDto } from '@obolo/core-types';
import { blocks, friendships, media, users, works, workVersions } from '../src/db/schema';
import { reports } from '../src/db/schema-chat';
import { memberOshi } from '../src/db/schema-collect';
import { genreCourseInfo, hostCourseInfo } from '../src/saturn/explore';
import { hash32 } from '../src/saturn/compose';
import { idOf, makeMoneyWorld, sha, type MoneyWorld } from './moneySetup';

/** Saturn P4 (server): explore feed (genre course / friend's course), the course list, shapes, privacy matrix, paging, rate limits. */
let w: MoneyWorld;
const ENV = { SATURN_ENABLED: 'true', COLLECT_CORE_ENABLED: 'true' };
beforeAll(async () => void (w = await makeMoneyWorld({ start: '2026-12-30T12:00:00Z', env: ENV })));
afterAll(async () => void (await w.close()));
const HOUR = 3600_000;
type Feed = { course?: { kind: string; genre?: string; host?: string; shape: number; seed: number }; rows: { rowId: string; orbs: OrbDto[] }[]; cursor: string | null; code?: string };

async function voice(owner: string, name: string, o: { ageH?: number; genre?: string; check?: string; takenBack?: boolean; text?: string } = {}) {
  const id = idOf(`ev:${name}`), mid = idOf(`ev-m:${name}`);
  await w.db.insert(media).values({ id: mid, ownerId: owner, kind: 'audio', mime: 'audio/mp4', bytes: 5000, sha256: sha(`ev:${name}`), storageKey: `m/${owner.slice(0, 2)}/${owner}/${mid}.m4a`, state: 'ready', meta: { seconds: 20 }, test: true });
  await w.db.insert(works).values({ id, ownerId: owner, kind: 'voice', title: name, genre: o.genre ?? 'food', checkState: o.check ?? 'ok', test: true, postedAt: new Date(w.clock().getTime() - (o.ageH ?? 1) * HOUR), takenBackAt: o.takenBack ? w.clock() : null });
  await w.db.insert(workVersions).values({ workId: id, version: 1, mediaRefs: [{ role: 'audio', mediaId: mid }], payload: { sec: 20, ...(o.text ? { text: o.text } : {}) }, test: true });
  return id;
}
const friends = async (a: string, b: string) => void (await w.db.insert(friendships).values([{ userId: a, friendId: b, status: 'mutual', test: true }, { userId: b, friendId: a, status: 'mutual', test: true }]));
const get = async (as: string, qs: string) => (await w.req('GET', `/v1/planets/saturn/orbs?${qs}`, as)).json() as Feed;
const ids = (f: Feed) => f.rows.flatMap((r) => r.orbs.map((o) => o.workId));
const orbs = (f: Feed) => f.rows.flatMap((r) => r.orbs);
const all = async (as: string, qs: string): Promise<Feed['rows'][number]['orbs']> => {
  const out: OrbDto[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 30; i++) {
    const f = await get(as, `${qs}${cursor ? `&cursor=${cursor}` : ''}`);
    out.push(...orbs(f));
    cursor = f.cursor;
    if (!cursor) break;
  }
  return out;
};

describe('the gate', () => {
  it('explore routes are closed with Saturn: PLANET_NOT_OPEN', async () => {
    const x = await makeMoneyWorld({ start: '2026-12-30T12:00:00Z' });
    const u = await x.user('g-u');
    for (const url of ['/v1/planets/saturn/orbs?mode=explore&genre=food', '/v1/planets/saturn/explore/courses']) expect((await x.req('GET', url, u)).json().code).toBe('PLANET_NOT_OPEN');
    await x.close();
  });
});

describe('a genre course: the privacy matrix', () => {
  it('serves public voices of ONE genre; never own, ダチのみ, under-15, blocked, closed, reported, held, taken back, older than 88 h, seen, other genres, ぐち', async () => {
    const V = await w.user('m-v'), F = await w.user('m-friend'), P = await w.user('m-person');
    const S1 = await w.user('m-s1'), S2 = await w.user('m-s2');
    const closedOnly = await w.user('m-friendsonly'), kid = await w.user('m-kid'), B = await w.user('m-blocked'), D = await w.user('m-closed'), R = await w.user('m-reporter');
    await w.db.update(users).set({ friendsOnly: true }).where(eq(users.id, closedOnly));
    await w.db.update(users).set({ birthYear: 2016 }).where(eq(users.id, kid));
    await w.db.update(users).set({ status: 'deleted' }).where(eq(users.id, D));
    await friends(V, F);
    await w.db.update(users).set({ birthYear: 1990 }).where(eq(users.id, V)); // a viewer with no birth year counts as young: no oshi people
    await w.db.insert(blocks).values({ blockerId: V, blockedId: B, test: true });
    await w.db.insert(memberOshi).values({ userId: V, oshiId: P, test: true });
    const ok = { friend: await voice(F, 'm-f', { text: 'ともだちの声' }), person: await voice(P, 'm-p'), s1: await voice(S1, 'm-s1'), s2: await voice(S2, 'm-s2', { ageH: 87.9 }) };
    const no = {
      own: await voice(V, 'm-own'), friendsOnly: await voice(closedOnly, 'm-fo'), kid: await voice(kid, 'm-kid'), blocked: await voice(B, 'm-b'), closed: await voice(D, 'm-c'),
      held: await voice(S1, 'm-held', { check: 'held' }), back: await voice(S1, 'm-back', { takenBack: true }), old: await voice(S1, 'm-old', { ageH: 88.1 }),
      otherGenre: await voice(S1, 'm-pet', { genre: 'pet' }), strangerVent: await voice(S1, 'm-vent', { genre: 'vent' }), friendVent: await voice(F, 'm-fvent', { genre: 'vent' }),
      reported: await voice(S2, 'm-rep'), seen: await voice(S2, 'm-seen'),
    };
    await w.db.insert(reports).values({ id: idOf('m-report'), reporterId: R, targetUserId: S2, workId: no.reported, reason: 'harassment', state: 'open', test: true });
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${no.seen}/picked`, V)).statusCode).toBe(200);
    const got = await all(V, 'mode=explore&genre=food&course=food-1');
    const gotIds = got.map((o) => o.workId);
    expect(new Set(gotIds)).toEqual(new Set(Object.values(ok)));
    expect(new Set(gotIds).size).toBe(gotIds.length); // no repeat across pages
    for (const id of Object.values(no)) expect(gotIds).not.toContain(id);
    expect(got.every((o) => o.genre === 'food' && o.text.length > 0)).toBe(true);
    expect(got.find((o) => o.workId === ok.friend)).toMatchObject({ source: 'friend', text: 'ともだちの声' });
    expect(got.find((o) => o.workId === ok.person)?.source).toBe('oshi');
    expect(got.find((o) => o.workId === ok.s1)?.source).toBe('genre');
    expect(JSON.stringify(got)).not.toMatch(/like|count|rank|follower|plays/i);
  });
  it('a friend appears at most once per row', async () => {
    const V = await w.user('r-v'), F = await w.user('r-f');
    await friends(V, F);
    for (let i = 0; i < 4; i++) await voice(F, `r-f${i}`, { ageH: 1 + i });
    for (let i = 0; i < 12; i++) await voice(await w.user(`r-s${i}`), `r-s${i}`, { genre: 'game' });
    for (let i = 0; i < 3; i++) await voice(F, `r-fg${i}`, { genre: 'game', ageH: 2 + i });
    const f = await get(V, 'mode=explore&genre=game&course=g-1&rows=6');
    for (const row of f.rows) expect(row.orbs.filter((o) => o.source === 'friend').length).toBeLessThanOrEqual(1);
  });
  it('ぐち has no public course (400); bad query shapes are 400', async () => {
    const V = await w.user('q-v'), F = await w.user('q-f');
    for (const qs of ['mode=explore&genre=vent', 'mode=explore&genre=nope', 'mode=explore', `mode=explore&genre=food&host=${F}`, 'mode=home&genre=food', 'mode=explore&genre=food&course=bad course!', 'mode=nowhere']) {
      expect((await w.req('GET', `/v1/planets/saturn/orbs?${qs}`, V)).statusCode, qs).toBe(400);
    }
    expect(EXPLORE_GENRE_IDS).toHaveLength(7);
    expect(EXPLORE_GENRE_IDS).not.toContain('vent');
  });
  it('the 88 h border: 87:59 in, 88:00 out', async () => {
    const V = await w.user('b-v'), A = await w.user('b-a');
    const id = await voice(A, 'b-1', { genre: 'fan', ageH: 87.5 });
    expect(ids(await get(V, 'mode=explore&genre=fan&course=f-1'))).toContain(id);
    w.advance(29 * 60_000);
    expect(ids(await get(V, 'mode=explore&genre=fan&course=f-1'))).toContain(id);
    w.advance(60_000);
    expect(ids(await get(V, 'mode=explore&genre=fan&course=f-1'))).not.toContain(id);
    w.advance(-30 * 60_000);
  });
  it('pages without repeats; the last page has no cursor; a cursor cannot cross modes or courses', async () => {
    const V = await w.user('pg-v');
    const made: string[] = [];
    for (let i = 0; i < 14; i++) made.push(await voice(await w.user(`pg-a${i}`), `pg-${i}`, { genre: 'retire', ageH: (i * 5) % 80 + 1 }));
    const p1 = await get(V, 'mode=explore&genre=retire&course=r-1&rows=2');
    expect(p1.rows).toHaveLength(2);
    expect(p1.cursor).toBeTruthy();
    const p2 = await get(V, `mode=explore&genre=retire&course=r-1&rows=2&cursor=${p1.cursor}`);
    const p3 = await get(V, `mode=explore&genre=retire&course=r-1&rows=6&cursor=${p2.cursor}`);
    const seen = [...ids(p1), ...ids(p2), ...ids(p3)];
    expect(new Set(seen).size).toBe(seen.length);
    expect(new Set(seen)).toEqual(new Set(made));
    expect(p3.cursor).toBeNull();
    // the same request gives the same road
    expect(ids(await get(V, 'mode=explore&genre=retire&course=r-1&rows=2'))).toEqual(ids(p1));
    // another course instance is a different shuffle but the same pool
    const other = await get(V, 'mode=explore&genre=retire&course=r-2&rows=2');
    expect(other.course?.seed).not.toBe(p1.course?.seed);
    expect((await w.req('GET', `/v1/planets/saturn/orbs?mode=explore&genre=retire&course=r-2&cursor=${p1.cursor}`, V)).statusCode).toBe(400);
    expect((await w.req('GET', `/v1/planets/saturn/orbs?mode=explore&genre=pet&course=r-1&cursor=${p1.cursor}`, V)).statusCode).toBe(400);
    expect((await w.req('GET', `/v1/planets/saturn/orbs?mode=home&cursor=${p1.cursor}`, V)).statusCode).toBe(400);
    const home = await get(V, 'mode=home&rows=1');
    expect((await w.req('GET', `/v1/planets/saturn/orbs?mode=explore&genre=retire&course=r-1&cursor=${home.cursor}`, V)).statusCode).toBe(400);
  });
});

describe('a friend\'s course', () => {
  it('only for a mutual ダチ (403 NOT_FRIEND otherwise: stranger, one-way, blocked, closed, myself); their voices: the 88 h ones first, then older ones; ぐち allowed for a friend', async () => {
    const V = await w.user('h-v'), F = await w.user('h-f'), S = await w.user('h-s'), O = await w.user('h-oneway'), B = await w.user('h-blocked'), D = await w.user('h-closed');
    await friends(V, F);
    await w.db.insert(friendships).values({ userId: V, friendId: O, status: 'requested', test: true });
    await friends(V, B); await w.db.insert(blocks).values({ blockerId: B, blockedId: V, test: true });
    await friends(V, D); await w.db.update(users).set({ status: 'deleted' }).where(eq(users.id, D));
    const a = await voice(F, 'h-a', { ageH: 3, genre: 'murmur' }), b = await voice(F, 'h-b', { ageH: 40, genre: 'vent' }), c = await voice(F, 'h-c', { ageH: 87.5, genre: 'food' });
    const old1 = await voice(F, 'h-o1', { ageH: 120 }), old2 = await voice(F, 'h-o2', { ageH: 500, genre: 'pet' });
    const hidden = [await voice(F, 'h-held', { check: 'held' }), await voice(F, 'h-back', { takenBack: true })];
    const rep = await voice(F, 'h-rep');
    await w.db.insert(reports).values({ id: idOf('h-report'), reporterId: S, targetUserId: F, workId: rep, reason: 'other', state: 'open', test: true });
    await voice(S, 'h-stranger');
    const f1 = await get(V, `mode=explore&host=${F}&rows=6`);
    expect(f1.course).toMatchObject({ kind: 'host', host: F });
    const got = ids(f1);
    expect(new Set(got)).toEqual(new Set([a, b, c, old1, old2]));
    for (const id of [...hidden, rep]) expect(got).not.toContain(id);
    // the window ones come before the older ones
    const idx = (id: string) => got.indexOf(id);
    for (const fresh of [a, b, c]) for (const older of [old1, old2]) expect(idx(fresh)).toBeLessThan(idx(older));
    expect(orbs(f1).every((o) => o.source === 'host' && o.text.length > 0 && o.author.userId === F)).toBe(true);
    expect(f1.rows.every((r) => r.orbs.length <= 3)).toBe(true);
    for (const who of [S, O, B, D, V]) {
      const r = await w.req('GET', `/v1/planets/saturn/orbs?mode=explore&host=${who}`, V);
      expect(r.statusCode, who).toBe(403);
      expect(r.json().code).toBe('NOT_FRIEND');
    }
    // a heard voice is not offered again
    await w.req('POST', `/v1/planets/saturn/orbs/${a}/picked`, V);
    expect(ids(await get(V, `mode=explore&host=${F}&rows=6`))).not.toContain(a);
    // a friend's course works although the friend's plaza is ダチのみ (friends are always welcome)
    await w.db.update(users).set({ friendsOnly: true, birthYear: 2016 }).where(eq(users.id, F));
    expect(ids(await get(V, `mode=explore&host=${F}&rows=6`)).length).toBeGreaterThan(0);
    // a friend's cursor cannot be used on another friend
    const F2 = await w.user('h-f2'); await friends(V, F2); await voice(F2, 'h-f2v');
    const pg = await get(V, `mode=explore&host=${F}&rows=1`);
    expect((await w.req('GET', `/v1/planets/saturn/orbs?mode=explore&host=${F2}&cursor=${pg.cursor}`, V)).statusCode).toBe(400);
  });
  it('pages the friend\'s voices without repeats', async () => {
    const V = await w.user('hp-v'), F = await w.user('hp-f');
    await friends(V, F);
    const made: string[] = [];
    for (let i = 0; i < 11; i++) made.push(await voice(F, `hp-${i}`, { ageH: i < 6 ? 1 + i : 100 + i, genre: SATURN_GENRE_IDS[i % 8] }));
    const got = await all(V, `mode=explore&host=${F}&rows=2`);
    expect(got.map((o) => o.workId).sort()).toEqual([...made].sort());
  });
});

describe('the course list', () => {
  it('only booleans, 7 public genres in the fixed order (no ぐち), awake with enough voices; cached 300 s; 12 per minute', async () => {
    const V = await w.user('cl-v');
    for (let i = 0; i < 10; i++) await voice(await w.user(`cl-a${i}`), `cl-${i}`, { genre: 'game' });
    for (let i = 0; i < 3; i++) await voice(await w.user(`cl-b${i}`), `cl-b${i}`, { genre: 'pet' });
    const r = await w.req('GET', '/v1/planets/saturn/explore/courses', V);
    expect(r.statusCode).toBe(200);
    const body = r.json() as { genres: { genre: string; awake: boolean }[] };
    expect(body.genres.map((g) => g.genre)).toEqual(EXPLORE_GENRE_IDS);
    for (const g of body.genres) expect(Object.keys(g).sort()).toEqual(['awake', 'genre']);
    expect(body.genres.find((g) => g.genre === 'game')?.awake).toBe(true);
    expect(body.genres.find((g) => g.genre === 'pet')?.awake).toBe(false);
    // cached: a new voice does not change the answer inside 300 s, but does afterwards
    for (let i = 0; i < 8; i++) await voice(await w.user(`cl-c${i}`), `cl-c${i}`, { genre: 'pet' });
    expect((await w.req('GET', '/v1/planets/saturn/explore/courses', V)).json()).toEqual(body);
    w.advance(301_000);
    expect(((await w.req('GET', '/v1/planets/saturn/explore/courses', V)).json() as typeof body).genres.find((g) => g.genre === 'pet')?.awake).toBe(true);
    // 12 per minute
    const U = await w.user('cl-u');
    let last = 200;
    for (let i = 0; i < 13; i++) last = (await w.req('GET', '/v1/planets/saturn/explore/courses', U)).statusCode;
    expect(last).toBe(429);
    w.advance(61_000);
    expect((await w.req('GET', '/v1/planets/saturn/explore/courses', U)).statusCode).toBe(200);
  });
  it('privacy: ダチのみ and under-15 authors never make a course awake', async () => {
    const V = await w.user('cp-v');
    for (let i = 0; i < 6; i++) { const u = await w.user(`cp-fo${i}`); await w.db.update(users).set({ friendsOnly: true }).where(eq(users.id, u)); await voice(u, `cp-fo${i}`, { genre: 'fan' }); }
    for (let i = 0; i < 6; i++) { const u = await w.user(`cp-kid${i}`); await w.db.update(users).set({ birthYear: 2016 }).where(eq(users.id, u)); await voice(u, `cp-kid${i}`, { genre: 'fan' }); }
    const body = (await w.req('GET', '/v1/planets/saturn/explore/courses', V)).json() as { genres: { genre: string; awake: boolean }[] };
    expect(body.genres.find((g) => g.genre === 'fan')?.awake).toBe(false);
  });
});

describe('shapes and rate limit', () => {
  it('a genre course shape is fixed per (genre, course) in 0-2 and the same for everybody; a friend\'s shape depends on their user id only', async () => {
    const a = genreCourseInfo('food', 'food-1'), b = genreCourseInfo('food', 'food-1');
    expect(a).toEqual(b);
    expect(a.seed).toBe(hash32('food:food-1'));
    const shapes = new Set(Array.from({ length: 30 }, (_, i) => genreCourseInfo('food', `food-${i}`).shape));
    expect(shapes).toEqual(new Set([0, 1, 2]));
    expect(hostCourseInfo(idOf('x')).shape).toBe(hostCourseInfo(idOf('x').toUpperCase()).shape);
    const V1 = await w.user('s-v1'), V2 = await w.user('s-v2'), F = await w.user('s-f');
    await friends(V1, F); await friends(V2, F);
    await voice(F, 's-fv');
    const f1 = await get(V1, `mode=explore&host=${F}`), f2 = await get(V2, `mode=explore&host=${F}`);
    expect(f1.course).toEqual(f2.course);
    expect(f1.course).toEqual(hostCourseInfo(F));
    const g1 = await get(V1, 'mode=explore&genre=food&course=food-2'), g2 = await get(V2, 'mode=explore&genre=food&course=food-2');
    expect(g1.course).toEqual(g2.course);
  });
  it('explore feeds are limited to 60 a minute', async () => {
    const V = await w.user('rl-v');
    let last = 200;
    for (let i = 0; i < 61; i++) last = (await w.req('GET', '/v1/planets/saturn/orbs?mode=explore&genre=food&course=rl', V)).statusCode;
    expect(last).toBe(429);
    w.advance(61_000);
    expect((await w.req('GET', '/v1/planets/saturn/orbs?mode=explore&genre=food&course=rl', V)).statusCode).toBe(200);
  });
});
