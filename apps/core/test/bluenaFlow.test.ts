import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { BluenaDto } from '@obolo/core-types';
import { closeAccount, purgeUser } from '../src/account/delete';
import { FakeMediaBackend } from '../src/media/backend';
import { collectFolders, collectLists, collects, placements } from '../src/db/schema-collect';
import { chatKit, json } from './chatKit';
import { makeWorld, testConfig, type World } from './setup';

/**
 * B1 (Bluena on every screen): the paths that put things into a member's Bluena, end to end on the real server (PGlite):
 *   starts empty -> made -> flown state (fly) -> collected from a Jupiter/Mercury room -> sent to a friend in chat as a work card -> kept by the friend -> account delete cleans up.
 */
let w: World;
let k: ReturnType<typeof chatKit>;
beforeAll(async () => { w = await makeWorld({ cfg: testConfig({ COLLECT_CORE_ENABLED: 'true' }), start: '2026-12-22T12:00:00Z' }); k = chatKit(w); });
afterAll(async () => void (w && (await w.close())));
const shelf = async (u: string) => { const r = await w.get('/v1/me/bluena', u); expect(r.statusCode).toBe(200); const z = BluenaDto.safeParse(r.json()); if (!z.success) throw new Error(JSON.stringify(z.error.issues)); return z.data; };

describe('Bluena starts empty and made works carry their flight state', () => {
  it('a new member has nothing (D5: no import of old items)', async () => {
    const u = await w.user('bf-new');
    expect(await shelf(u)).toMatchObject({ made: [], collected: [], folders: [], savedCount: 0 });
  });
  it('made = own works with id, kind, owner, created_at; fly: ready -> posted -> back; kept items carry no fly', async () => {
    const me = await w.user('bf-made'), fr = await w.user('bf-made-fr');
    const wk = await w.work(me, 'bf-made-1');
    let it = (await shelf(me)).made[0];
    expect(it).toMatchObject({ id: wk, source: 'made', kind: 'art', authorId: me, fly: 'ready' });
    expect(typeof it.at).toBe('number');
    expect((await w.send('POST', `/v1/works/${wk}/post`, me, {})).statusCode).toBe(200);
    expect((await shelf(me)).made[0].fly).toBe('posted');
    expect((await w.send('POST', `/v1/works/${wk}/unpost`, me, {})).statusCode).toBe(200);
    expect((await shelf(me)).made[0].fly).toBe('back');
    expect((await w.send('POST', `/v1/works/${wk}/post`, me, {})).json().code).toBe('ALREADY_POSTED'); // a taken-back work cannot be flown again
    // someone else's work kept: no fly field, and it is not in 'made'
    const theirs = await w.work(fr, 'bf-made-fr-1', { postedHoursAgo: 100 });
    expect((await w.send('POST', '/v1/me/collects', me, { workId: theirs })).statusCode).toBe(201);
    it = (await shelf(me)).collected[0];
    expect(it.fly).toBeUndefined();
    expect((await shelf(me)).made.map((x) => x.id)).toEqual([wk]);
  });
});

describe('keep from a Jupiter / Mercury room (the call the web room now makes)', () => {
  it('a friend\'s posted work lands in "collected"; again = already; your own work is refused; a private work is not found', async () => {
    const me = await w.user('bf-keep'), fr = await w.user('bf-keep-fr');
    const pub = await w.work(fr, 'bf-keep-pub', { postedHoursAgo: 100 });
    const song = await w.work(fr, 'bf-keep-song', { kind: 'song', postedHoursAgo: 100 });
    const priv = await w.work(fr, 'bf-keep-priv');
    const mine = await w.work(me, 'bf-keep-mine', { postedHoursAgo: 100 });
    const a = await w.send('POST', '/v1/me/collects', me, { workId: pub });
    expect(a.statusCode).toBe(201);
    expect((await w.send('POST', '/v1/me/collects', me, { workId: pub })).statusCode).toBe(200);
    expect((await w.send('POST', '/v1/me/collects', me, { workId: song })).statusCode).toBe(201);
    expect((await w.send('POST', '/v1/me/collects', me, { workId: mine })).json().code).toBe('OWN_WORK');
    expect((await w.send('POST', '/v1/me/collects', me, { workId: priv })).statusCode).toBe(404);
    const s = await shelf(me);
    expect(s.collected.map((x) => x.kind).sort()).toEqual(['art', 'song']);
    expect(s.collected.every((x) => x.authorId === fr && x.source === 'collected')).toBe(true);
    expect(s.savedCount).toBe(2);
  });
});

describe('send a Bluena item to a friend in chat (work card) and the friend keeps it', () => {
  it('own work -> kind work + meta.wc; the receiver keeps it by messageId; unsend removes their copy (policy A)', async () => {
    const me = await w.user('bf-send'), fr = await w.user('bf-send-fr');
    await w.friends(me, fr);
    const wk = await w.work(me, 'bf-send-1');
    const t = await k.dm(me, fr);
    const msg = json<{ id: string; kind: string; workId: string }>(await k.send(me, t, { kind: 'work', workId: wk, meta: { wc: { v: 1, items: [{ id: wk, title: 'bf', kind: 'art' }] } } }));
    expect(msg).toMatchObject({ kind: 'work', workId: wk });
    const kept = await w.send('POST', '/v1/me/collects', fr, { messageId: msg.id });
    expect(kept.statusCode).toBe(201);
    const s = await shelf(fr);
    expect(s.collected).toHaveLength(1);
    expect(s.collected[0]).toMatchObject({ authorId: me, fromMessage: msg.id, source: 'collected' });
    expect((await shelf(me)).made.map((x) => x.id)).toEqual([wk]); // the sender still has theirs, flyable
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/threads/${t}/messages/${msg.id}`, headers: { 'x-dev-user': me } })).statusCode).toBeLessThan(300);
    expect((await shelf(fr)).collected).toHaveLength(0);
  });
});

describe('account delete cleans up Bluena and placements (CONSISTENCY-PLAN G15)', () => {
  it('the leaver\'s collects, folders, list and placements go; copies of THEIR works leave other members\' shelves; others are untouched', async () => {
    const a = await w.user('bf-del-a'), b = await w.user('bf-del-b');
    const aw = await w.work(a, 'bf-del-aw', { postedHoursAgo: 100 });
    const bw = await w.work(b, 'bf-del-bw', { postedHoursAgo: 100 });
    expect((await w.send('POST', '/v1/me/collects', a, { workId: bw })).statusCode).toBe(201);
    expect((await w.send('POST', '/v1/me/collects', b, { workId: aw })).statusCode).toBe(201);
    const f = await w.send('POST', '/v1/me/collect-folders', a, { title: 'mine' }, { 'idempotency-key': 'bf-folder-0001' });
    expect(f.statusCode).toBe(201);
    expect((await shelf(a)).folders).toHaveLength(1);
    const deps = { db: w.db, backend: new FakeMediaBackend(), clock: w.clock };
    expect(await closeAccount(deps, a, 'self')).toBe(true);
    expect(await purgeUser(deps, a)).toBe(true);
    expect(await w.db.select().from(collects).where(eq(collects.userId, a))).toHaveLength(0);
    expect(await w.db.select().from(collectFolders).where(eq(collectFolders.userId, a))).toHaveLength(0);
    expect(await w.db.select().from(collectLists).where(eq(collectLists.userId, a))).toHaveLength(0);
    expect(await w.db.select().from(placements).where(eq(placements.userId, a))).toHaveLength(0);
    expect((await shelf(b)).collected).toHaveLength(0); // a's work is gone from b's shelf
    expect((await shelf(b)).made.map((x) => x.id)).toEqual([bw]); // b is untouched
  });
});
