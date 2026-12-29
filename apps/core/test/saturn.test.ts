import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { and, eq, getTableColumns, getTableName } from 'drizzle-orm';
import { VOICE_DEFAULT_TEXT, DEFAULT_VOICE_GENRE, SATURN_GENRES, SATURN_GENRE_WORDS, type OrbDto } from '@obolo/core-types';
import { blocks, friendships, media, users, works, workVersions } from '../src/db/schema';
import { collects, saturnSeen, saturnTables } from '../src/db/schema-collect';
import { reports } from '../src/db/schema-chat';
import type { ProbeMeta } from '../src/media/backend';
import { sweepSeen } from '../src/saturn/feed';
import { idOf, makeMoneyWorld, sha, type MoneyWorld } from './moneySetup';

/** Saturn Phase 1 server side (My Saturn): voice kind, genre, the flag, the orb feed, seen / heard, 推し genres. */
let main: MoneyWorld;
let w: MoneyWorld; // the world the helpers use: each feed describe gets its own (strangers are shared inside one database)
let closed: MoneyWorld;
const ENV = { SATURN_ENABLED: 'true', COLLECT_CORE_ENABLED: 'true', MEDIA_MAX_FILE_BYTES: '5000000', USER_TOTAL_QUOTA_BYTES: '20000000' };
beforeAll(async () => {
  main = w = await makeMoneyWorld({ start: '2026-12-29T12:00:00Z', env: ENV });
  closed = await makeMoneyWorld({ start: '2026-12-29T12:00:00Z', env: { COLLECT_CORE_ENABLED: 'true', MEDIA_MAX_FILE_BYTES: '5000000', USER_TOTAL_QUOTA_BYTES: '20000000' } });
});
afterAll(async () => {
  await w.close();
  await closed.close();
});
const HOUR = 3600_000;
/** a describe with its own empty database (the feed offers strangers' voices to everybody, so exact-set tests need an empty world) */
function freshWorld(each = false) {
  (each ? beforeEach : beforeAll)(async () => void (w = await makeMoneyWorld({ start: '2026-12-29T12:00:00Z', env: ENV })));
  (each ? afterEach : afterAll)(async () => {
    await w.close();
    w = main;
  });
}
const AUD: ProbeMeta = { mime: 'audio/mp4', seconds: 42, audioBitrate: 64_000 };
const IMG: ProbeMeta = { mime: 'image/webp', width: 800, height: 600, hasExif: false };
let seq = 0;
const friends = async (a: string, b: string) => void (await w.db.insert(friendships).values([{ userId: a, friendId: b, status: 'mutual', test: true }, { userId: b, friendId: a, status: 'mutual', test: true }]));
const block = async (blocker: string, blocked: string) => void (await w.db.insert(blocks).values({ blockerId: blocker, blockedId: blocked, test: true }));

async function upload(x: MoneyWorld, u: string, kind: 'image' | 'audio', meta: ProbeMeta, bytes = 5000 + seq) {
  const name = `f${seq++}`;
  const reg = await x.req('POST', '/v1/media', u, { kind, mime: meta.mime, bytes, sha256: sha(name) });
  expect(reg.statusCode, reg.body).toBeLessThan(300);
  const r = reg.json();
  x.backend.put(r.storageKey, { bytes, meta });
  const done = await x.req('POST', `/v1/media/${r.mediaId}/complete`, u);
  return { id: r.mediaId as string, done };
}
const makeVoice = async (x: MoneyWorld, u: string, body: Record<string, unknown> = {}, meta: ProbeMeta = AUD, bytes?: number) => {
  const m = await upload(x, u, 'audio', meta, bytes);
  return x.req('POST', '/v1/works', u, { kind: 'voice', title: 'ひとこと', mediaId: m.id, ...body });
};

/** a voice written straight into the tables (fast feed fixtures): posted `ageH` hours before the clock */
async function seedVoice(owner: string, name: string, o: { ageH?: number; genre?: string; sec?: number; check?: string; takenBack?: boolean; kind?: string; text?: string } = {}) {
  const id = idOf(`sv:${name}`);
  const mid = idOf(`sv-m:${name}`);
  await w.db.insert(media).values({ id: mid, ownerId: owner, kind: 'audio', mime: 'audio/mp4', bytes: 5000, sha256: sha(`sv:${name}`), storageKey: `m/${owner.slice(0, 2)}/${owner}/${mid}.m4a`, state: 'ready', meta: { seconds: o.sec ?? 20 }, test: true });
  await w.db.insert(works).values({
    id, ownerId: owner, kind: o.kind ?? 'voice', title: name, genre: o.genre ?? 'murmur', checkState: o.check ?? 'ok', test: true,
    postedAt: new Date(w.clock().getTime() - (o.ageH ?? 1) * HOUR), takenBackAt: o.takenBack ? w.clock() : null,
  });
  await w.db.insert(workVersions).values({ workId: id, version: 1, mediaRefs: [{ role: 'audio', mediaId: mid }], payload: { sec: o.sec ?? 20, ...(o.text ? { text: o.text } : {}) }, test: true });
  return id;
}
const feed = async (as: string, q = '') => (await w.req('GET', `/v1/planets/saturn/orbs${q}`, as)).json() as { rows: { rowId: string; orbs: OrbDto[] }[]; cursor: string | null };
const orbIds = (f: { rows: { orbs: OrbDto[] }[] }) => f.rows.flatMap((r) => r.orbs.map((o) => o.workId));

describe('the planet gate: Saturn is CLOSED by default', () => {
  it('voice works, the orb feed, the seen / heard / 推し routes and the Saturn plaza answer PLANET_NOT_OPEN', async () => {
    const u = await closed.user('gate-u');
    const m = await upload(closed, u, 'audio', AUD);
    const r = await closed.req('POST', '/v1/works', u, { kind: 'voice', title: 'v', mediaId: m.id });
    expect(r.statusCode).toBe(404);
    expect(r.json().code).toBe('PLANET_NOT_OPEN');
    const otherId = idOf('sv:gate');
    for (const [method, url] of [['GET', '/v1/planets/saturn/orbs'], ['POST', `/v1/planets/saturn/orbs/${otherId}/seen`], ['POST', `/v1/planets/saturn/orbs/${otherId}/heard`], ['POST', `/v1/planets/saturn/orbs/${otherId}/picked`], ['POST', `/v1/planets/saturn/orbs/${otherId}/collect`], ['GET', '/v1/me/saturn/oshi-genres'], ['PUT', '/v1/me/saturn/oshi-genres'], ['GET', `/v1/plazas/${u}/saturn`]] as const) {
      const x = await closed.req(method, url, u, method === 'PUT' ? { genres: [] } : method === 'POST' ? {} : undefined);
      expect(x.statusCode, `${method} ${url}`).toBe(404);
      expect(x.json().code, `${method} ${url}`).toBe('PLANET_NOT_OPEN');
    }
  });
  it('jupiter / mercury are unaffected, other planets stay closed even with the Saturn flag on', async () => {
    const u = await w.user('gate-other');
    expect((await w.req('GET', `/v1/plazas/${u}/jupiter`, u)).statusCode).toBe(200);
    expect((await w.req('GET', `/v1/plazas/${u}/saturn`, u)).statusCode).toBe(200);
    expect((await w.req('GET', `/v1/plazas/${u}/venus`, u)).json().code).toBe('PLANET_NOT_OPEN');
    const m = await upload(w, u, 'audio', AUD);
    expect((await w.req('POST', '/v1/works', u, { kind: 'radio', title: 'r', mediaId: m.id })).json().code).toBe('PLANET_NOT_OPEN');
  });
});

describe('the voice kind: rules, genre', () => {
  it('creates a voice: the genre defaults to ひとりごと (murmur), the media is a voice of the probed length, the work is private until posted', async () => {
    const u = await w.user('vc-1');
    const r = await makeVoice(w, u);
    expect(r.statusCode, r.body).toBe(201);
    const d = r.json();
    expect(DEFAULT_VOICE_GENRE).toBe('murmur');
    expect(d).toMatchObject({ kind: 'voice', planet: null, genre: 'murmur', media: { t: 'voice', sec: 42 } });
    expect(d.media.src).toContain('https://media.test/');
    expect((await w.db.select().from(works).where(eq(works.id, d.id)))[0].genre).toBe('murmur');
  });
  it('takes any of the 8 genre ids, posts at once, and lists / reads return the genre', async () => {
    const u = await w.user('vc-2');
    const r = await makeVoice(w, u, { genre: 'food', post: true });
    expect(r.statusCode, r.body).toBe(201);
    const d = r.json();
    expect(d).toMatchObject({ genre: 'food', planet: 'saturn', flying: true });
    const mine = (await w.req('GET', '/v1/me/works?state=posted', u)).json().items;
    expect(mine.find((x: { id: string }) => x.id === d.id).genre).toBe('food');
    const v = await w.user('vc-2-viewer');
    expect((await w.req('GET', `/v1/works/${d.id}`, v)).json()).toMatchObject({ id: d.id, genre: 'food', kind: 'voice' });
    const fly = (await w.req('GET', `/v1/plazas/${u}/saturn/flying`, v)).json();
    expect(JSON.stringify(fly)).toContain('"genre":"food"');
  });
  it('every voice carries text: the poster\'s (sanitised, at most 140), else the genre\'s calm default; never on other kinds', async () => {
    const u = await w.user('tx-1');
    const a = (await makeVoice(w, u, { genre: 'food', text: '  きょうの\n\tカレー　おいしかった \u0007 ' })).json();
    expect(a.media).toMatchObject({ t: 'voice', text: 'きょうの カレー おいしかった' });
    const b = (await makeVoice(w, u, { genre: 'pet' })).json();
    expect(b.media.text).toBe(VOICE_DEFAULT_TEXT.pet);
    expect((await makeVoice(w, u, { genre: 'vent', text: '   ' })).json().media.text).toBe(VOICE_DEFAULT_TEXT.vent);
    const long = await makeVoice(w, u, { text: 'あ'.repeat(141) });
    expect(long.statusCode).toBe(400);
    expect((await makeVoice(w, u, { text: 'あ'.repeat(140) })).json().media.text).toHaveLength(140);
    const m = await upload(w, u, 'image', IMG);
    const art = await w.req('POST', '/v1/works', u, { kind: 'art', title: 'a', mediaId: m.id, text: 'x' });
    expect(art.statusCode).toBe(400);
    expect(art.json().details).toMatchObject({ field: 'text' });
    // a voice written before this field (no text in its version) still shows the default
    const old = await seedVoice(u, 'tx-old', { genre: 'retire' });
    await w.db.update(workVersions).set({ payload: { sec: 20 } }).where(eq(workVersions.workId, old));
    expect((await w.req('GET', `/v1/works/${old}`, await w.user('tx-viewer'))).json().media.text).toBe(VOICE_DEFAULT_TEXT.retire);
  });
  it('refuses an unknown genre (400), and a genre on art (400)', async () => {
    const u = await w.user('vc-3');
    expect((await makeVoice(w, u, { genre: 'popular' })).statusCode).toBe(400);
    const m = await upload(w, u, 'image', IMG);
    const art = await w.req('POST', '/v1/works', u, { kind: 'art', title: 'a', mediaId: m.id, genre: 'food' });
    expect(art.statusCode).toBe(400);
    expect(art.json().details).toMatchObject({ field: 'genre' });
  });
  it('the 60 second cap: 60 s passes, 61 s is refused; a longer file is still fine for a song; size and type limits too', async () => {
    const u = await w.user('vc-4');
    expect((await makeVoice(w, u, {}, { ...AUD, seconds: 60 })).statusCode).toBe(201);
    const long = await makeVoice(w, u, {}, { ...AUD, seconds: 61 });
    expect(long.statusCode).toBe(422);
    expect(long.json()).toMatchObject({ code: 'BAD_MEDIA_PRESET', details: { field: 'seconds', reason: 'voice_too_long' } });
    const big = await makeVoice(w, u, {}, { ...AUD, seconds: 30 }, 2_000_001);
    expect(big.statusCode).toBe(413);
    expect(big.json().code).toBe('FILE_TOO_LARGE');
    const ogg = await makeVoice(w, u, {}, { mime: 'audio/ogg', seconds: 30, audioBitrate: 64_000 });
    expect(ogg.statusCode).toBe(201);
    // the same 90 s upload is a valid song (the generic audio preset allows 30 minutes)
    const m = await upload(w, u, 'audio', { ...AUD, seconds: 90 });
    expect((await w.req('POST', '/v1/works', u, { kind: 'song', title: 's', mediaId: m.id })).statusCode).toBe(201);
  });
  it('the author can change the genre of their own voice; nobody else, nothing but a voice', async () => {
    const u = await w.user('vc-5'), o = await w.user('vc-5-other');
    const d = (await makeVoice(w, u, { post: true })).json();
    const r = await w.req('PATCH', `/v1/works/${d.id}/genre`, u, { genre: 'pet' });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ genre: 'pet', publishedAt: d.publishedAt });
    expect((await w.req('PATCH', `/v1/works/${d.id}/genre`, o, { genre: 'game' })).statusCode).toBe(404);
    expect((await w.req('PATCH', `/v1/works/${d.id}/genre`, u, { genre: 'nope' })).statusCode).toBe(400);
    const m = await upload(w, u, 'image', IMG);
    const art = (await w.req('POST', '/v1/works', u, { kind: 'art', title: 'a', mediaId: m.id })).json();
    expect((await w.req('PATCH', `/v1/works/${art.id}/genre`, u, { genre: 'game' })).statusCode).toBe(400);
  });
});

describe('the orb feed', () => {
  freshWorld(true);
  it('only voices within 88 h of the visible kinds reach the viewer; the DTO has what the web needs and nothing like a count', async () => {
    const V = await w.user('f-v'), F = await w.user('f-friend'), S = await w.user('f-stranger');
    await w.db.update(users).set({ avatarKind: 'animal', avatarId: 'cat', memberColor: 'sky', avatarLook: 'soft' }).where(eq(users.id, S));
    await w.db.insert(users).values({ id: idOf('f-closed'), displayName: 'f-closed', kind: 'test', test: true, friendsOnly: true }).onConflictDoNothing();
    const C = idOf('f-closed'), B = await w.user('f-blocked'), D = await w.user('f-deleted');
    await w.db.update(users).set({ status: 'deleted' }).where(eq(users.id, D));
    await friends(V, F);
    await block(V, B);
    const ok = {
      friend: await seedVoice(F, 'f-friend-1', { ageH: 2, text: 'こんにちは' }),
      stranger: await seedVoice(S, 'f-stranger-1', { ageH: 3, genre: 'pet', sec: 50 }),
    };
    const no = {
      own: await seedVoice(V, 'f-own', { ageH: 1 }),
      old: await seedVoice(S, 'f-old', { ageH: 88.5 }),
      held: await seedVoice(S, 'f-held', { ageH: 1, check: 'held' }),
      back: await seedVoice(S, 'f-back', { ageH: 1, takenBack: true }),
      closedPlaza: await seedVoice(C, 'f-closed-1', { ageH: 1 }),
      blocked: await seedVoice(B, 'f-blocked-1', { ageH: 1 }),
      deleted: await seedVoice(D, 'f-deleted-1', { ageH: 1 }),
      art: await seedVoice(S, 'f-art', { ageH: 1, kind: 'art', genre: undefined }).catch(() => null),
    };
    void no.art;
    const f = await feed(V);
    const got = orbIds(f);
    expect(new Set(got)).toEqual(new Set([ok.friend, ok.stranger]));
    for (const id of Object.values(no)) if (id) expect(got).not.toContain(id);
    const orbs = f.rows.flatMap((r) => r.orbs);
    for (const row of f.rows) expect(row.orbs.length).toBeLessThanOrEqual(3);
    const withText = orbs.find((o) => o.workId === ok.friend)!;
    expect(withText.text).toBe('こんにちは');
    const strangerOrb = orbs.find((o) => o.workId === ok.stranger)!;
    expect(strangerOrb).toMatchObject({
      source: 'recent', genre: 'pet', text: VOICE_DEFAULT_TEXT.pet, durationSec: 50, sizeClass: 3,
      author: { userId: S, displayName: 'f-stranger', avatarSpec: { v: 1, kind: 'animal', animal: 'cat', colour: 'sky', look: 'soft' } },
    });
    expect(strangerOrb.mediaUrl).toMatch(/^https:\/\/media\.test\/m\//);
    expect(strangerOrb.flyUntil - strangerOrb.postedAt).toBe(88 * HOUR);
    expect(orbs.find((o) => o.workId === ok.friend)).toMatchObject({ source: 'friend', author: { avatarSpec: null } });
    // no popularity-like field anywhere in the answer
    expect(JSON.stringify(f)).not.toMatch(/like|count|rank|follower|plays/i);
    expect(f.cursor).toBeNull(); // the pool is dry: the calm end state
  });

  it('88 h boundary with the server clock: 87:59 in, 88:00 out', async () => {
    const V = await w.user('b-v'), A = await w.user('b-a');
    const id = await seedVoice(A, 'b-1', { ageH: 87 + 30 / 60 });
    expect(orbIds(await feed(V))).toContain(id);
    w.advance(29 * 60_000); // 87:59
    expect(orbIds(await feed(V))).toContain(id);
    w.advance(60_000); // 88:00
    expect(orbIds(await feed(V))).not.toContain(id);
    w.advance(-30 * 60_000);
  });

  it('ぐち: out of the strangers\' slot by default, in for a mutual ダチ and for a viewer who follows ぐち', async () => {
    const V = await w.user('v-v'), S = await w.user('v-stranger'), F = await w.user('v-friend');
    await friends(V, F);
    const sv = await seedVoice(S, 'v-s', { genre: 'vent' }), fv = await seedVoice(F, 'v-f', { genre: 'vent' });
    const before = orbIds(await feed(V));
    expect(before).not.toContain(sv);
    expect(before).toContain(fv);
    expect((await w.req('PUT', '/v1/me/saturn/oshi-genres', V, { genres: ['vent'] })).statusCode).toBe(200);
    const after = await feed(V);
    expect(orbIds(after)).toContain(sv);
    expect(after.rows.flatMap((r) => r.orbs).find((o) => o.workId === sv)?.source).toBe('oshi');
    // another viewer with no 推し still never gets the stranger's vent voice
    expect(orbIds(await feed(await w.user('v-other')))).not.toContain(sv);
  });

  it('a voice with an open report is held back; once reviewed or dismissed it returns', async () => {
    const V = await w.user('r-v'), A = await w.user('r-a'), R = await w.user('r-reporter');
    const id = await seedVoice(A, 'r-1');
    expect(orbIds(await feed(V))).toContain(id);
    const rid = idOf('r-report');
    await w.db.insert(reports).values({ id: rid, reporterId: R, targetUserId: A, workId: id, reason: 'harassment', state: 'open', test: true });
    expect(orbIds(await feed(V))).not.toContain(id);
    await w.db.update(reports).set({ state: 'dismissed' }).where(eq(reports.id, rid));
    expect(orbIds(await feed(V))).toContain(id);
  });

  it('pages: a cursor continues without repeats, keeps the author gap and the slot rotation; the last page has no cursor', async () => {
    const V = await w.user('p-v');
    const authors = await Promise.all(Array.from({ length: 15 }, (_, i) => w.user(`p-a${i}`)));
    const made: string[] = [];
    for (let i = 0; i < 15; i++) made.push(await seedVoice(authors[i], `p-${i}`, { ageH: (i * 5) % 80 + 1 }));
    const p1 = await feed(V, '?rows=2');
    expect(p1.rows).toHaveLength(2);
    expect(p1.cursor).toBeTruthy();
    const p2 = await feed(V, `?rows=2&cursor=${p1.cursor}`);
    const p3 = await feed(V, `?rows=6&cursor=${p2.cursor}`);
    const all = [...orbIds(p1), ...orbIds(p2), ...orbIds(p3)];
    expect(new Set(all).size).toBe(all.length);
    expect(new Set(all)).toEqual(new Set(made));
    expect(p3.cursor).toBeNull();
    expect([...p1.rows, ...p2.rows, ...p3.rows].map((r) => r.rowId).length).toBe(new Set([...p1.rows, ...p2.rows, ...p3.rows].map((r) => r.rowId)).size);
    // the same request twice gives the same road (stable across a reload)
    expect(orbIds(await feed(V, '?rows=2'))).toEqual(orbIds(p1));
    expect((await w.req('GET', '/v1/planets/saturn/orbs?cursor=garbage', V)).statusCode).toBe(400);
    expect((await w.req('GET', '/v1/planets/saturn/orbs?mode=visit', V)).statusCode).toBe(400);
  });
});

describe('seen / heard', () => {
  freshWorld();
  it('skipped: not offered again, NOT collected, cannot be collected; heard is never downgraded', async () => {
    const V = await w.user('s-v'), A = await w.user('s-a');
    const id = await seedVoice(A, 's-1');
    expect(orbIds(await feed(V))).toContain(id);
    const r = await w.req('POST', `/v1/planets/saturn/orbs/${id}/seen`, V, {});
    expect(r.statusCode, r.body).toBe(200);
    expect((await w.db.select().from(saturnSeen).where(and(eq(saturnSeen.userId, V), eq(saturnSeen.workId, id))))[0].action).toBe('skipped');
    expect(orbIds(await feed(V))).not.toContain(id);
    expect(await w.db.select().from(collects).where(eq(collects.userId, V))).toHaveLength(0);
    // another viewer is not affected
    expect(orbIds(await feed(await w.user('s-v2')))).toContain(id);
    // a skipped voice cannot be collected (it was never heard)
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${id}/collect`, V)).json().code).toBe('STATE_CONFLICT');
    const h = await w.req('POST', `/v1/planets/saturn/orbs/${id}/heard`, V);
    expect(h.json()).toEqual({ heard: true });
    expect(await w.db.select().from(collects).where(eq(collects.userId, V))).toHaveLength(0);
    expect((await w.db.select().from(saturnSeen).where(and(eq(saturnSeen.userId, V), eq(saturnSeen.workId, id))))[0].action).toBe('heard');
    await w.req('POST', `/v1/planets/saturn/orbs/${id}/seen`, V, { action: 'skipped' });
    expect((await w.db.select().from(saturnSeen).where(and(eq(saturnSeen.userId, V), eq(saturnSeen.workId, id))))[0].action).toBe('heard');
  });
  it('heard to the end does NOT collect; only the explicit second tap (collect) does, once (idempotent); a heard voice is not offered again', async () => {
    const V = await w.user('h-v'), A = await w.user('h-a');
    const id = await seedVoice(A, 'h-1', { genre: 'food' });
    const a = await w.req('POST', `/v1/planets/saturn/orbs/${id}/heard`, V);
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json()).toEqual({ heard: true });
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${id}/heard`, V)).json()).toEqual({ heard: true });
    // nothing else happens: Bluena stays empty, the voice is not offered again
    expect(await w.db.select().from(collects).where(eq(collects.userId, V))).toHaveLength(0);
    expect((await w.req('GET', '/v1/me/bluena', V)).json().collected).toEqual([]);
    expect(orbIds(await feed(V))).not.toContain(id);
    const c1 = await w.req('POST', `/v1/planets/saturn/orbs/${id}/collect`, V);
    expect(c1.statusCode, c1.body).toBe(200);
    expect(c1.json()).toEqual({ collected: true, already: false });
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${id}/collect`, V)).json()).toEqual({ collected: true, already: true });
    const rows = await w.db.select().from(collects).where(eq(collects.userId, V));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ workId: id, kind: 'voice', planet: 'saturn', authorId: A });
    const shelf = (await w.req('GET', '/v1/me/bluena', V)).json();
    expect(shelf.collected[0]).toMatchObject({ kind: 'voice', planet: 'saturn', author: 'h-a' });
    expect(shelf.collected[0].audioUrl).toContain('https://media.test/');
    // the maker never learns who collected: nothing about collectors on the author's side
    expect(JSON.stringify((await w.req('GET', '/v1/me/works?state=all', A)).json())).not.toContain(V);
  });
  it('collect needs a voice picked within 10 minutes (the voice\'s own 88 h is irrelevant); an unpicked one is a 409; a kept one answers already', async () => {
    const V = await w.user('c-v'), A = await w.user('c-a');
    const id = await seedVoice(A, 'c-1', { ageH: 87.95 });
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${id}/collect`, V)).statusCode).toBe(409); // never heard
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${id}/picked`, V)).json()).toEqual({ heard: true });
    // tapping to collect WHILE the voice is still playing is valid (only `picked` was sent)
    w.advance(9 * 60_000); // the voice is now past its 88 h, 9 minutes after the pick: still inside the grace
    expect(orbIds(await feed(V))).not.toContain(id);
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${id}/collect`, V)).json()).toEqual({ collected: true, already: false });
    const id2 = await seedVoice(A, 'c-2', { ageH: 1 });
    await w.req('POST', `/v1/planets/saturn/orbs/${id2}/picked`, V);
    w.advance(11 * 60_000); // picked too long ago (the grace is only technical)
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${id2}/collect`, V)).statusCode).toBe(409);
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${id}/collect`, V)).json()).toEqual({ collected: true, already: true }); // kept earlier: still fine
  });
  it('a full bag does not fail collect: collected:false + reason, the voice stays heard', async () => {
    const V = await w.user('bag-v'), A = await w.user('bag-a');
    const id = await seedVoice(A, 'bag-1');
    await w.req('POST', `/v1/planets/saturn/orbs/${id}/heard`, V);
    // fill the shelf to its limit (8888 kept pictures) with one SQL statement
    const mid = idOf('sv-m:bag-1');
    await w.sql.query(`INSERT INTO collects (id, user_id, media_id, kind, title, test) SELECT gen_random_uuid(), $1, $2, 'image', '', true FROM generate_series(1, 8888)`, [V, mid]);
    const r = await w.req('POST', `/v1/planets/saturn/orbs/${id}/collect`, V);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toEqual({ collected: false, already: false, reason: 'SAVED_LIMIT' });
    expect((await w.db.select().from(saturnSeen).where(and(eq(saturnSeen.userId, V), eq(saturnSeen.workId, id))))[0].action).toBe('heard');
  });
  it('your own voice, a missing voice and a non-voice are a 404; a bad body is a 400', async () => {
    const V = await w.user('e-v'), A = await w.user('e-a');
    const own = await seedVoice(V, 'e-own');
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${own}/heard`, V)).statusCode).toBe(404);
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${idOf('nothing')}/seen`, V, {})).statusCode).toBe(404);
    const m = await upload(w, A, 'image', IMG);
    const art = (await w.req('POST', '/v1/works', A, { kind: 'art', title: 'a', mediaId: m.id, post: true })).json();
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${art.id}/seen`, V, {})).statusCode).toBe(404);
    const other = await seedVoice(A, 'e-other');
    expect((await w.req('POST', `/v1/planets/saturn/orbs/${other}/seen`, V, { action: 'liked' })).statusCode).toBe(400);
  });
  it('the sweep removes only rows older than the TTL', async () => {
    const V = await w.user('sw-v'), A = await w.user('sw-a');
    const id = await seedVoice(A, 'sw-1');
    await w.req('POST', `/v1/planets/saturn/orbs/${id}/seen`, V, {});
    expect(await sweepSeen(w.db, w.clock())).toBe(0);
    expect(await sweepSeen(w.db, new Date(w.clock().getTime() + 200 * HOUR))).toBeGreaterThanOrEqual(1);
  });
  it('collect needs the core Bluena switch (COLLECT_CORE_ENABLED); heard does not', async () => {
    const x = await makeMoneyWorld({ start: '2026-12-29T12:00:00Z', env: { SATURN_ENABLED: 'true' } });
    const u = await x.user('nb-v');
    const r = await x.req('POST', `/v1/planets/saturn/orbs/${idOf('whatever')}/collect`, u);
    expect(r.json().code).toBe('FEATURE_DISABLED');
    await x.close();
  });
});

describe('推し genres', () => {
  freshWorld();
  it('get / set: the fixed genre order, a repeated id counts once, at most 8, unknown ids refused, setting twice is the same', async () => {
    const V = await w.user('o-v');
    expect((await w.req('GET', '/v1/me/saturn/oshi-genres', V)).json()).toEqual({ genres: [] });
    const put = await w.req('PUT', '/v1/me/saturn/oshi-genres', V, { genres: ['game', 'food', 'game', 'vent'] });
    expect(put.json()).toEqual({ genres: ['food', 'vent', 'game'] });
    expect((await w.req('PUT', '/v1/me/saturn/oshi-genres', V, { genres: ['game', 'food', 'game', 'vent'] })).json()).toEqual({ genres: ['food', 'vent', 'game'] });
    expect((await w.req('GET', '/v1/me/saturn/oshi-genres', V)).json()).toEqual({ genres: ['food', 'vent', 'game'] });
    const all = SATURN_GENRES.map((g) => g.id);
    expect((await w.req('PUT', '/v1/me/saturn/oshi-genres', V, { genres: all })).json().genres).toEqual(all);
    expect((await w.req('PUT', '/v1/me/saturn/oshi-genres', V, { genres: [...all, 'food'] })).statusCode).toBe(400);
    expect((await w.req('PUT', '/v1/me/saturn/oshi-genres', V, { genres: ['jazz'] })).statusCode).toBe(400);
    expect((await w.req('PUT', '/v1/me/saturn/oshi-genres', V, { genres: [] })).json()).toEqual({ genres: [] });
    // someone else's list is separate
    expect((await w.req('GET', '/v1/me/saturn/oshi-genres', await w.user('o-v2'))).json()).toEqual({ genres: [] });
  });
  it('a followed genre puts the voices of that genre into the 推し slot (strangers too)', async () => {
    const V = await w.user('og-v'), S = await w.user('og-s');
    const id = await seedVoice(S, 'og-1', { genre: 'retire' });
    await w.req('PUT', '/v1/me/saturn/oshi-genres', V, { genres: ['retire'] });
    expect((await feed(V)).rows.flatMap((r) => r.orbs).find((o) => o.workId === id)?.source).toBe('oshi');
  });
});

describe('migrations 0023 / 0024', () => {
  it('works.genre is nullable text with the 8-id CHECK, only on voices; the Drizzle tables match the database', async () => {
    const A = await w.user('m-a');
    const ins = (id: string, kind: string, genre: string | null) => w.sql.query(`INSERT INTO works (id, owner_id, kind, title, genre, test) VALUES ($1, $2, $3, 't', $4, true)`, [id, A, kind, genre]);
    await ins(idOf('m-ok1'), 'voice', 'voiceplay');
    await ins(idOf('m-ok2'), 'voice', null);
    await ins(idOf('m-ok3'), 'art', null);
    await expect(ins(idOf('m-bad1'), 'voice', 'popular')).rejects.toThrow();
    await expect(ins(idOf('m-bad2'), 'art', 'food')).rejects.toThrow();
    for (const t of [...Object.values(saturnTables), works]) {
      const name = getTableName(t);
      const cols = Object.values(getTableColumns(t)).map((c) => c.name).sort();
      const r = await w.sql.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = $1`, [name]);
      expect(r.rows.map((x) => x.column_name).sort(), name).toEqual(cols);
    }
    const names = (await w.sql.query<{ name: string }>('SELECT name FROM _migrations ORDER BY name')).rows.map((x) => x.name);
    expect(names).toContain('0023_works_genre.sql');
    expect(names).toContain('0024_saturn_feed.sql');
  });
  it('saturn_seen allows heard | skipped only, one row per (viewer, voice); the genre table accepts the 8 ids only', async () => {
    const V = await w.user('m-sv'), A = await w.user('m-sa');
    const id = await seedVoice(A, 'm-s1');
    const ins = (a: string) => w.sql.query(`INSERT INTO saturn_seen (user_id, work_id, action, test) VALUES ($1, $2, $3, true)`, [V, id, a]);
    await expect(ins('liked')).rejects.toThrow();
    await ins('heard');
    await expect(ins('skipped')).rejects.toThrow();
    await expect(w.sql.query(`INSERT INTO saturn_oshi_genres (user_id, genre, test) VALUES ($1, 'jazz', true)`, [V])).rejects.toThrow();
  });
});

describe('the genre words', () => {
  it('the 8 ids and words are fixed, unique and in the documented order', () => {
    expect(SATURN_GENRES.map((g) => g.id)).toEqual(['food', 'pet', 'vent', 'retire', 'fan', 'game', 'murmur', 'voiceplay']);
    expect(SATURN_GENRE_WORDS).toEqual(['たべもの', 'ペット', 'ぐち', 'リタイア', '推し活', 'ゲーム', 'ひとりごと', '声あそび']);
    expect(new Set(SATURN_GENRES.map((g) => g.hex)).size).toBe(8);
    for (const g of SATURN_GENRES) {
      expect(g.hex).toMatch(/^#[0-9A-F]{6}$/);
      expect(g.tint).toMatch(/^#[0-9A-F]{6}$/);
      expect(g.label.length).toBeLessThanOrEqual(6);
    }
  });
  it('PLANETS.saturn.oshiWords on the web is the same list (read from the source: the web does not depend on core-types)', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'web', 'lib', 'planet', 'planets.ts'), 'utf8');
    const saturn = src.slice(src.indexOf('  saturn: {'), src.indexOf('  mercury: {'));
    const m = /oshiWords: \[([^\]]*)\]/.exec(saturn);
    expect(m).toBeTruthy();
    const words = [...m![1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    expect(words).toEqual([...SATURN_GENRE_WORDS]);
  });
});
