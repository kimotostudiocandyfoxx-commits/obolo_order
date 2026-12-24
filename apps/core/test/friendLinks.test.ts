import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { FRIEND_CODE, deriveFriendLinkCode, friendCodeHash, normalizeFriendCode } from '../src/friends/service';
import { json } from './chatKit';
import { makeWorld, type World } from './setup';

let w: World;
const BASE = 'https://www.obolo.life';
type Link = { link: string; expiresAt: string };
type Prev = { valid: boolean; self: boolean; alreadyFriends: boolean; owner: null | { userId: string; displayName: string; memberColor: string | null } };
const make = async (as: string) => json(await w.send('POST', '/v1/me/friend-link', as, {})) as Link;
const tokenOf = (l: string) => l.slice(l.lastIndexOf('/') + 1);
const look = async (as: string, code: string) => json(await w.send('POST', '/v1/friends/preview', as, { code })) as Prev;
const redeem = (as: string, code: string) => w.send('POST', '/v1/friends/redeem', as, { code });
const ringOf = async (as: string) => (json(await w.get('/v1/me/moon/friends', as)).items as { displayName: string }[]).map((i) => i.displayName);
const user = (n: string) => w.user(n);
const NONE: Prev = { valid: false, self: false, alreadyFriends: false, owner: null };

beforeAll(async () => { w = await makeWorld(); });
afterAll(async () => void (await w.close()));

describe('friend link', () => {
  it('needs a login (make, show, look)', async () => {
    for (const [m, u] of [['POST', '/v1/me/friend-link'], ['GET', '/v1/me/friend-link'], ['POST', '/v1/friends/preview']] as const) expect((await w.app.inject({ method: m, url: u, payload: m === 'POST' ? {} : undefined })).statusCode).toBe(401);
  });
  it('is https://<base>/f/<12 characters>, lives 24 h, and comes back after a reload while it is open', async () => {
    const ann = await user('lk-ann');
    expect(json(await w.get('/v1/me/friend-link', ann))).toEqual({ link: null, expiresAt: null });
    const r = await make(ann);
    expect(r.link).toMatch(new RegExp(`^${BASE}/f/[0-9A-HJKMNP-TV-Z]{12}$`));
    expect(Date.parse(r.expiresAt) - w.clock().getTime()).toBe(FRIEND_CODE.ttlHours * 3_600_000);
    expect(json(await w.get('/v1/me/friend-link', ann))).toEqual(r);
    w.advance(FRIEND_CODE.ttlHours * 3_600_000 + 1000);
    expect(json(await w.get('/v1/me/friend-link', ann))).toEqual({ link: null, expiresAt: null });
  });
  it('a typed code is never shown as a link', async () => {
    const u = await user('lk-typed');
    await w.send('POST', '/v1/me/friend-code', u, {});
    expect(json(await w.get('/v1/me/friend-link', u))).toEqual({ link: null, expiresAt: null });
  });
  it('only the HMAC is stored: the token is nowhere in the database', async () => {
    const u = await user('lk-hash');
    const { link } = await make(u);
    const t = tokenOf(link);
    const rows = (await w.pg.query<{ code_hash: string }>(`SELECT code_hash FROM friend_codes WHERE owner_id = '${u}'`)).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].code_hash).toBe(friendCodeHash('friend-code-dev-pepper', t));
    const dump = JSON.stringify((await w.pg.query(`SELECT * FROM friend_codes`)).rows) + JSON.stringify((await w.pg.query(`SELECT * FROM events`)).rows);
    expect(dump).not.toContain(t);
    expect(deriveFriendLinkCode('friend-code-dev-pepper', '00000000-0000-4000-8000-000000000000')).toHaveLength(12);
  });
  it('opening (looking) never uses it up: five looks and then the confirm still works; the owner learns nothing', async () => {
    const a = await user('lk-a'); const b = await user('lk-b');
    const { link } = await make(a);
    const t = tokenOf(link);
    const events = async () => Number((await w.pg.query<{ n: string }>(`SELECT count(*)::text n FROM events`)).rows[0].n);
    const before = await events();
    for (let i = 0; i < 5; i++) {
      const p = await look(b, t);
      expect(p).toMatchObject({ valid: true, self: false, alreadyFriends: false });
      expect(p.owner).toMatchObject({ userId: a, displayName: 'lk-a' });
      expect(p.owner).toHaveProperty('memberColor');
      expect(p.owner).toHaveProperty('avatar');
    }
    expect(await events()).toBe(before); // a look writes nothing at all
    expect((await w.pg.query(`SELECT 1 FROM friend_codes WHERE owner_id = '${a}' AND used_at IS NOT NULL`)).rows).toHaveLength(0);
    expect(await ringOf(a)).toEqual([]);
    const r = await redeem(b, t);
    expect(r.statusCode).toBe(200);
    expect(json(r)).toEqual({ friend: { userId: a, displayName: 'lk-a' }, already: false });
    expect(await ringOf(a)).toEqual(['lk-b']);
    expect(await ringOf(b)).toEqual(['lk-a']);
  });
  it('typed forms of a link token work (lower case, hyphens, spaces); the 8-character typed code still works', async () => {
    const a = await user('lk-t1'); const b = await user('lk-t2'); const c = await user('lk-t3');
    const t = tokenOf((await make(a)).link);
    expect(normalizeFriendCode(`${t.slice(0, 4)}-${t.slice(4, 8)}-${t.slice(8)}`.toLowerCase())).toBe(t);
    expect(normalizeFriendCode(`${t}x`)).toBeNull();
    expect(normalizeFriendCode(t.slice(0, 10))).toBeNull();
    expect((await redeem(b, ` ${t.slice(0, 4)}-${t.slice(4, 8)}-${t.slice(8)} `.toLowerCase())).statusCode).toBe(200);
    const old = json(await w.send('POST', '/v1/me/friend-code', a, {})) as { code: string };
    expect(old.code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect((await look(c, old.code)).valid).toBe(true); // the look works on the old code as well
    expect((await redeem(c, old.code)).statusCode).toBe(200);
  });
  it('single use: a second person is told "invalid"; the same person asking again is safe (already)', async () => {
    const a = await user('lk-s1'); const b = await user('lk-s2'); const c = await user('lk-s3');
    const t = tokenOf((await make(a)).link);
    expect((await redeem(b, t)).statusCode).toBe(200);
    expect(json(await redeem(b, t)).already).toBe(true);
    const other = await redeem(c, t);
    expect(other.statusCode).toBe(404);
    expect(json(other).details).toEqual({ field: 'code', reason: 'invalid_code' });
    expect(await look(c, t)).toEqual(NONE); // the same "invalid" as nothing at all
    expect(await look(c, 'ZZZZZZZZZZZZ')).toEqual(NONE);
    expect(await look(c, 'nonsense')).toEqual(NONE);
    expect(json(await w.send('POST', '/v1/friends/preview', c, { code: 5, extra: 1 }))).toEqual(NONE);
    expect(await ringOf(c)).toEqual([]);
  });
  it('a new link ends the old one (look and redeem both say invalid); a spent link is not "open" for the owner', async () => {
    const a = await user('lk-n1'); const b = await user('lk-n2');
    const one = tokenOf((await make(a)).link);
    const two = tokenOf((await make(a)).link);
    expect(one).not.toBe(two);
    expect(await look(b, one)).toEqual(NONE);
    expect((await redeem(b, one)).statusCode).toBe(404);
    expect((await look(b, two)).valid).toBe(true);
    expect(json(await w.get('/v1/me/friend-link', a)).link).toContain(two);
    await redeem(b, two);
    expect(json(await w.get('/v1/me/friend-link', a))).toEqual({ link: null, expiresAt: null });
  });
  it('expired: invalid for look and redeem', async () => {
    const a = await user('lk-e1'); const b = await user('lk-e2');
    const t = tokenOf((await make(a)).link);
    w.advance(FRIEND_CODE.ttlHours * 3_600_000 + 1000);
    expect(await look(b, t)).toEqual(NONE);
    expect((await redeem(b, t)).statusCode).toBe(404);
  });
  it('your own link says self (and nothing about anybody); redeeming it is invalid', async () => {
    const a = await user('lk-me');
    const t = tokenOf((await make(a)).link);
    expect(await look(a, t)).toEqual({ valid: false, self: true, alreadyFriends: false, owner: null });
    expect((await redeem(a, t)).statusCode).toBe(404);
  });
  it('already friends: the look says so (with who), the link is not wasted by looking', async () => {
    const a = await user('lk-f1'); const b = await user('lk-f2');
    await w.friends(a, b);
    const t = tokenOf((await make(a)).link);
    const p = await look(b, t);
    expect(p).toMatchObject({ valid: true, alreadyFriends: true });
    expect(p.owner?.displayName).toBe('lk-f1');
    expect((await w.pg.query(`SELECT 1 FROM friend_codes WHERE owner_id = '${a}' AND used_at IS NOT NULL`)).rows).toHaveLength(0);
  });
  it('blocked (either direction) and a deleted owner look exactly like an invalid link', async () => {
    const a = await user('lk-b1'); const b = await user('lk-b2'); const c = await user('lk-b3'); const gone = await user('lk-gone');
    const t = tokenOf((await make(a)).link);
    await w.block(b, a);
    expect(await look(b, t)).toEqual(NONE);
    expect((await redeem(b, t)).statusCode).toBe(404);
    const t2 = tokenOf((await make(c)).link);
    await w.block(c, b); // the owner blocked the opener
    expect(await look(b, t2)).toEqual(NONE);
    const tg = tokenOf((await make(gone)).link);
    await w.db.execute(sql`UPDATE users SET status = 'deleted' WHERE id = ${gone}::uuid`);
    expect(await look(a, tg)).toEqual(NONE);
    expect((await redeem(a, tg)).statusCode).toBe(404);
  });
  it('looks are rationed per member (429 too_many_looks), and come back a minute later; making counts 10 an hour for links and codes together', async () => {
    const a = await user('lk-r1'); const b = await user('lk-r2');
    for (let i = 0; i < 20; i++) expect((await w.send('POST', '/v1/friends/preview', b, { code: 'ZZZZZZZZZZZZ' })).statusCode).toBe(200);
    const over = await w.send('POST', '/v1/friends/preview', b, { code: 'ZZZZZZZZZZZZ' });
    expect(over.statusCode).toBe(429);
    expect(json(over).details.reason).toBe('too_many_looks');
    expect((await w.send('POST', '/v1/friends/preview', a, { code: 'ZZZZZZZZZZZZ' })).statusCode).toBe(200); // another member is not affected
    w.advance(61_000);
    expect((await w.send('POST', '/v1/friends/preview', b, { code: 'ZZZZZZZZZZZZ' })).statusCode).toBe(200);
    const g = await user('lk-r3');
    for (let i = 0; i < 5; i++) await make(g);
    for (let i = 0; i < 5; i++) await w.send('POST', '/v1/me/friend-code', g, {});
    const r = await w.send('POST', '/v1/me/friend-link', g, {});
    expect(r.statusCode).toBe(429);
    expect(json(r).details.reason).toBe('too_many_codes');
  });
  it('the preview does not count as a wrong try (only a failed confirm does)', async () => {
    const b = await user('lk-w2');
    for (let i = 0; i < 12; i++) { w.advance(61_000); await look(b, 'ZZZZZZZZZZZZ'); }
    const a = await user('lk-w1');
    const t = tokenOf((await make(a)).link);
    expect((await redeem(b, t)).statusCode).toBe(200);
  });
});
