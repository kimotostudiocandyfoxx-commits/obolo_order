import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { media, works } from '../src/db/schema';
import type { ProbeMeta } from '../src/media/backend';
import { makeMoneyWorld, sha, type MoneyWorld } from './moneySetup';

/** Stage 3A step 1: a member's own works are saved by the core, listed in Bluena's 'made' row, shown on the own planet, and deletable (idempotent). */
let w: MoneyWorld;
beforeAll(async () => void (w = await makeMoneyWorld({ start: '2026-12-22T12:00:00Z', env: { MEDIA_MAX_FILE_BYTES: '5000000', USER_TOTAL_QUOTA_BYTES: '20000000' } })));
afterAll(async () => void (await w.close()));
const HOUR = 3600_000;
const IMG: ProbeMeta = { mime: 'image/webp', width: 1024, height: 768, hasExif: false };
let seq = 0;
async function upload(u: string) {
  const name = `own-${seq++}`;
  const reg = (await w.req('POST', '/v1/media', u, { kind: 'image', mime: IMG.mime, bytes: 2000 + seq, sha256: sha(name) })).json();
  w.backend.put(reg.storageKey, { bytes: 2000 + seq, meta: IMG });
  await w.req('POST', `/v1/media/${reg.mediaId}/complete`, u);
  return reg.mediaId as string;
}
const make = async (u: string, title: string, extra: Record<string, unknown> = {}, key?: string) =>
  w.req('POST', '/v1/works', u, { kind: 'art', title, mediaId: await upload(u), ...extra }, key ? { 'idempotency-key': key } : {});

describe('own works: create, list, get, delete', () => {
  it('create is idempotent by key, the list is the member\'s own only (newest first), get returns it', async () => {
    const me = await w.user('o-me'), other = await w.user('o-other');
    const a = await make(me, 'first', {}, 'create-key-0001');
    expect(a.statusCode).toBe(201);
    const again = await w.req('POST', '/v1/works', me, { kind: 'art', title: 'first', mediaId: await upload(me) }, { 'idempotency-key': 'create-key-0001' });
    expect(again.statusCode).toBe(200);
    expect(again.json().id).toBe(a.json().id);
    w.advance(1000);
    const b = await make(me, 'second');
    await make(other, 'not mine');
    const list = (await w.req('GET', '/v1/me/works', me)).json();
    expect(list.items.map((x: { title: string }) => x.title)).toEqual(['second', 'first']);
    expect(list.items[0]).toMatchObject({ kind: 'art', authorId: me, planet: null, publishedAt: null });
    expect(list.items[0].media.src).toMatch(/^https:\/\/media\.test\/m\//);
    expect((await w.req('GET', `/v1/works/${b.json().id}`, me)).statusCode).toBe(200);
    expect((await w.req('GET', `/v1/works/${b.json().id}`, other)).statusCode).toBe(404); // private to its owner
    expect(await w.db.select().from(works).where(eq(works.ownerId, me))).toHaveLength(2);
  });
  it('a posted work shows on the own planet at once (flying), then inside after 88 hours; private ones stay out of the planet', async () => {
    const me = await w.user('o-planet');
    const priv = await make(me, 'private one');
    const posted = await make(me, 'posted one', { post: true });
    expect(posted.json()).toMatchObject({ planet: 'jupiter', flying: true });
    const fly = (await w.req('GET', `/v1/plazas/${me}/jupiter/flying`, me)).json();
    expect(fly.items.map((x: { id: string }) => x.id)).toEqual([posted.json().id]);
    w.advance(89 * HOUR);
    const inside = (await w.req('GET', `/v1/plazas/${me}/jupiter/works`, me)).json();
    expect(inside.items.map((x: { id: string }) => x.id)).toEqual([posted.json().id]);
    expect((await w.req('GET', `/v1/plazas/${me}/jupiter`, me)).json().worksCount).toBe(1);
    const all = (await w.req('GET', '/v1/me/works?state=all', me)).json().items.map((x: { id: string }) => x.id);
    expect(all).toContain(priv.json().id); // the Bluena 'made' row has both
    expect(all).toContain(posted.json().id);
  });
  it('delete: 204, gone from the list / get / planet, its files stop counting, repeatable; someone else\'s is a 404', async () => {
    const me = await w.user('o-del'), other = await w.user('o-del2');
    const x = await make(me, 'to delete', { post: true });
    const id = x.json().id as string;
    const mediaId = (await w.db.select().from(works).where(eq(works.id, id)))[0].coverMediaId;
    expect((await w.req('DELETE', `/v1/works/${id}`, other)).statusCode).toBe(404);
    expect((await w.req('GET', `/v1/works/${id}`, me)).statusCode).toBe(200);
    expect((await w.req('DELETE', `/v1/works/${id}`, me)).statusCode).toBe(204);
    expect((await w.req('DELETE', `/v1/works/${id}`, me)).statusCode).toBe(204); // idempotent
    expect((await w.req('GET', `/v1/works/${id}`, me)).statusCode).toBe(404);
    expect((await w.req('GET', '/v1/me/works', me)).json().items).toEqual([]);
    expect((await w.req('GET', `/v1/plazas/${me}/jupiter/flying`, me)).json().items).toEqual([]);
    const rows = await w.db.select().from(media).where(eq(media.ownerId, me));
    expect(rows.every((r) => r.state === 'deleted')).toBe(true);
    void mediaId;
    expect((await w.req('DELETE', `/v1/works/${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}`, me)).statusCode).toBe(404);
  });
});
