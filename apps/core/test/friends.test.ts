import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { FakeMediaBackend } from '../src/media/backend';
import { FRIEND_CODE, friendCodeHash, normalizeFriendCode } from '../src/friends/service';
import { chatKit, json } from './chatKit';
import { makeWorld, type World } from './setup';

let w: World;
let k: ReturnType<typeof chatKit>;
let ann: string, bob: string, cat: string, dan: string, gone: string;
const mint = async (as: string) => json(await w.send('POST', '/v1/me/friend-code', as, {})) as { code: string; expiresAt: string };
const redeem = (as: string, code: string) => w.send('POST', '/v1/friends/redeem', as, { code });
const ringOf = async (as: string) => (json(await w.get('/v1/me/moon/friends', as)).items as { userId: string; displayName: string }[]).map((i) => i.displayName);

beforeAll(async () => {
  w = await makeWorld({ backend: new FakeMediaBackend() });
  k = chatKit(w);
  [ann, bob, cat, dan, gone] = await Promise.all(['ann', 'bob', 'cat', 'dan', 'gone'].map((n) => w.user(n)));
  await w.db.execute(sql`UPDATE users SET status = 'deleted' WHERE id = ${gone}::uuid`);
});
afterAll(async () => void (await w.close()));

describe('friend code', () => {
  it('needs a login', async () => {
    expect((await w.app.inject({ method: 'POST', url: '/v1/me/friend-code' })).statusCode).toBe(401);
    expect((await w.app.inject({ method: 'POST', url: '/v1/friends/redeem', payload: { code: 'x' } })).statusCode).toBe(401);
  });
  it('normalises what was typed (case, hyphen, spaces, look-alike letters)', () => {
    expect(normalizeFriendCode('abcd-efgh')).toBe('ABCDEFGH');
    expect(normalizeFriendCode(' abcd efgh ')).toBe('ABCDEFGH');
    expect(normalizeFriendCode('0Il1-0O0O')).toBe('01110000');
    expect(normalizeFriendCode('abc')).toBeNull();
    expect(normalizeFriendCode('ABCD-EFGU')).toBeNull();
  });
  it('mint -> redeem makes both mutual ダチ, shows them in each ring, and chat opens', async () => {
    const { code, expiresAt } = await mint(ann);
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(Date.parse(expiresAt) - w.clock().getTime()).toBe(FRIEND_CODE.ttlHours * 3_600_000);
    expect((await w.send('POST', '/v1/threads/dm', bob, { friendId: ann })).statusCode).toBe(403); // not yet
    const r = await redeem(bob, code.toLowerCase().replace('-', ' '));
    expect(r.statusCode).toBe(200);
    expect(json(r)).toEqual({ friend: { userId: ann, displayName: 'ann' }, already: false });
    expect(await ringOf(ann)).toEqual(['bob']);
    expect(await ringOf(bob)).toEqual(['ann']);
    const t = await k.dm(bob, ann);
    await k.say(bob, t, 'hello');
    expect((await k.msgs(ann, t)).items.map((m) => m.text)).toEqual(['hello']);
  });
  it('is single use: the same person asking again is idempotent, anybody else is told "invalid"', async () => {
    const { code } = await mint(cat);
    expect((await redeem(dan, code)).statusCode).toBe(200);
    const again = await redeem(dan, code);
    expect(again.statusCode).toBe(200);
    expect(json(again).already).toBe(true);
    const other = await redeem(bob, code);
    expect(other.statusCode).toBe(404);
    expect(json(other).details).toEqual({ field: 'code', reason: 'invalid_code' });
    expect(await ringOf(bob)).toEqual(['ann']);
  });
  it('a new code retires the old one; own code, unknown code, expired code, a deleted owner: the same 404', async () => {
    const a = await mint(bob);
    const b = await mint(bob);
    expect((await redeem(cat, a.code)).statusCode).toBe(404);
    expect((await redeem(bob, b.code)).statusCode).toBe(404); // own
    expect((await redeem(cat, 'ZZZZ-ZZZZ')).statusCode).toBe(404);
    expect((await redeem(cat, 'nonsense')).statusCode).toBe(404);
    w.advance(FRIEND_CODE.ttlHours * 3_600_000 + 1000);
    expect((await redeem(cat, b.code)).statusCode).toBe(404);
    const g = await mint(gone);
    expect((await redeem(cat, g.code)).statusCode).toBe(404);
  });
  it('a blocked pair cannot become ダチ (either direction) and the answer does not say why', async () => {
    const { code } = await mint(bob);
    await w.block(cat, bob);
    const r = await redeem(cat, code);
    expect(r.statusCode).toBe(404);
    expect(json(r).details.reason).toBe('invalid_code');
    const c2 = await mint(cat);
    expect((await redeem(bob, c2.code)).statusCode).toBe(404);
  });
  it('wrong tries are limited: 10 per hour, then RATE_LIMITED even for a right code; an hour later it works again', async () => {
    const eve = await w.user('eve');
    const fay = await w.user('fay');
    const good = await mint(fay);
    for (let i = 0; i < FRIEND_CODE.wrongPerHour; i++) expect((await redeem(eve, `AAAA-${String(1000 + i)}`)).statusCode).toBe(404);
    const limited = await redeem(eve, good.code);
    expect(limited.statusCode).toBe(429);
    expect(json(limited).details.reason).toBe('too_many_wrong');
    w.advance(3_600_000 + 1000);
    const g2 = await mint(fay);
    expect((await redeem(eve, g2.code)).statusCode).toBe(200);
  });
  it('making codes is limited to 10 an hour', async () => {
    const gil = await w.user('gil');
    for (let i = 0; i < FRIEND_CODE.makePerHour; i++) expect((await w.send('POST', '/v1/me/friend-code', gil, {})).statusCode).toBe(201);
    const r = await w.send('POST', '/v1/me/friend-code', gil, {});
    expect(r.statusCode).toBe(429);
    expect(json(await w.get('/v1/me/friend-code', gil)).liveUntil).toBeTruthy();
  });
  it('only the HMAC is stored, never the code', async () => {
    const hal = await w.user('hal');
    const { code } = await mint(hal);
    const rs = (await w.pg.query<{ code_hash: string }>(`SELECT code_hash FROM friend_codes WHERE owner_id = '${hal}'`)).rows;
    expect(rs).toHaveLength(1);
    expect(rs[0].code_hash).toBe(friendCodeHash('friend-code-dev-pepper', normalizeFriendCode(code)!));
    expect(JSON.stringify(rs)).not.toContain(normalizeFriendCode(code)!);
  });
  it('two people typing one code at once: exactly one wins', async () => {
    const ivy = await w.user('ivy');
    const jon = await w.user('jon');
    const kim = await w.user('kim');
    const { code } = await mint(ivy);
    const rs = await Promise.all([redeem(jon, code), redeem(kim, code)]);
    expect(rs.map((r) => r.statusCode).sort()).toEqual([200, 404]);
  });
});

describe('remove a friend', () => {
  it('removes both sides, closes sending but keeps the history readable; idempotent; they can become ダチ again', async () => {
    const t = await k.dm(ann, bob);
    expect((await w.send('POST' as 'PUT', `/v1/threads/${t}/messages`, ann, { kind: 'text', text: 'x' }, { 'idempotency-key': 'rm-key-1' })).statusCode).toBe(201);
    const del = await w.app.inject({ method: 'DELETE', url: `/v1/friends/${bob}`, headers: { 'x-dev-user': ann } });
    expect(del.statusCode).toBe(204);
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/friends/${bob}`, headers: { 'x-dev-user': ann } })).statusCode).toBe(204);
    expect(await ringOf(ann)).toEqual([]);
    expect(await ringOf(bob)).not.toContain('ann');
    expect((await k.send(bob, t, { kind: 'text', text: 'still?' })).statusCode).toBe(403);
    expect((await k.msgs(ann, t)).items.length).toBeGreaterThan(0);
    const { code } = await mint(ann);
    expect((await redeem(bob, code)).statusCode).toBe(200);
    expect((await k.send(bob, t, { kind: 'text', text: 'back' })).statusCode).toBe(201);
  });
  it('404 for an unknown person, 400 for yourself', async () => {
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/friends/${'0'.repeat(8)}-0000-4000-8000-000000000000`, headers: { 'x-dev-user': ann } })).statusCode).toBe(404);
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/friends/${ann}`, headers: { 'x-dev-user': ann } })).statusCode).toBe(400);
  });
});

describe('capabilities', () => {
  it('chat images are on when an object store is wired, off without one; video is never on in this stage', async () => {
    expect(json(await w.get('/v1/me/capabilities', ann))).toEqual({ chatImage: true, chatVideo: false });
    const w2 = await makeWorld();
    const a2 = await w2.user('zed');
    expect(json(await w2.get('/v1/me/capabilities', a2))).toEqual({ chatImage: false, chatVideo: false });
    await w2.close();
  });
});

describe('CORS preflight of the chat calls (a browser refuses DELETE and If-None-Match unless they are listed)', () => {
  it('allows DELETE and If-None-Match from the production web origin', async () => {
    const pre = await w.app.inject({ method: 'OPTIONS', url: '/v1/friends/x', headers: { origin: 'https://www.obolo.life', 'access-control-request-method': 'DELETE', 'access-control-request-headers': 'authorization, if-none-match, idempotency-key' } });
    expect(pre.statusCode).toBe(204);
    expect(pre.headers['access-control-allow-methods']).toContain('DELETE');
    expect(pre.headers['access-control-allow-methods']).toContain('POST');
    expect(pre.headers['access-control-allow-headers']).toContain('if-none-match');
  });
});
