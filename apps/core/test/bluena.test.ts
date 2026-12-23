import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { BLUENA_LIMITS } from '@obolo/core-types';
import { collectFolderItems, collectFolders, collects } from '../src/db/schema-collect';
import { storageBills } from '../src/db/schema-money';
import { deleteUserBluena } from '../src/bluena/service';
import { chatKit, json } from './chatKit';
import { makeWorld, testConfig, type World } from './setup';

/** Stage 3A step 2: Bluena collect + folders in the core (COLLECT-FOLDERS.md, ATTACHMENTS.md policy A). */
let w: World;
let k: ReturnType<typeof chatKit>;
beforeAll(async () => { w = await makeWorld({ cfg: testConfig({ COLLECT_CORE_ENABLED: 'true' }), start: '2026-12-22T12:00:00Z' }); k = chatKit(w); });
afterAll(async () => void (await w.close()));
const G = (url: string, as: string) => w.get(url, as);
const shelf = async (as: string) => json((await G('/v1/me/bluena', as)));
const collect = (as: string, body: object, key?: string) => w.send('POST', '/v1/me/collects', as, body, key ? { 'idempotency-key': key } : {});
/** me + a friend with a chat in which the friend sent a picture and (optionally) a work card */
async function pair(name: string) {
  const me = await w.user(`${name}-me`), fr = await w.user(`${name}-fr`);
  await w.friends(me, fr);
  const t = await k.dm(me, fr);
  return { me, fr, t };
}
const sendImage = async (as: string, t: string, name: string) => json<{ id: string }>(await k.send(as, t, { kind: 'image', mediaId: await w.media(as, name) }));

describe('flag', () => {
  it('is off by default: the routes answer FEATURE_DISABLED', async () => {
    const off = await makeWorld();
    const u = await off.user('flag-off');
    const r = await off.get('/v1/me/bluena', u);
    expect(r.statusCode).toBe(403);
    expect(r.json().code).toBe('FEATURE_DISABLED');
    await off.close();
  });
});

describe('collect from a chat message', () => {
  it('keeps a received picture under "collected"; the second press changes nothing (already); only a friend\'s message, only as a member of the chat', async () => {
    const { me, fr, t } = await pair('c1');
    const img = await sendImage(fr, t, 'c1-img');
    const r1 = await collect(me, { messageId: img.id });
    expect(r1.statusCode).toBe(201);
    expect(r1.json()).toMatchObject({ already: false, item: { source: 'collected', kind: 'art', planet: 'moon', fromMessage: img.id, author: 'c1-fr' } });
    expect(r1.json().item.imageUrl).toMatch(/^https:\/\/media\.test\/m\//);
    const r2 = await collect(me, { messageId: img.id });
    expect(r2.statusCode).toBe(200);
    expect(r2.json()).toMatchObject({ already: true, item: { id: r1.json().item.id } });
    expect((await shelf(me)).collected).toHaveLength(1);
    // your own message cannot be kept; a stranger sees the same 404 as for a missing message
    const mine = await sendImage(me, t, 'c1-mine');
    expect((await collect(me, { messageId: mine.id })).statusCode).toBe(400);
    const stranger = await w.user('c1-stranger');
    expect((await collect(stranger, { messageId: img.id })).statusCode).toBe(404);
    expect((await collect(me, { messageId: '00000000-0000-4000-8000-000000000000' })).statusCode).toBe(404);
    expect((await collect(me, { messageId: img.id, workId: img.id })).statusCode).toBe(400); // exactly one of the two
  });
  it('a work card keeps the work (copy under "collected", its planet from its kind); a plain text line has nothing to keep', async () => {
    const { me, fr, t } = await pair('c2');
    const work = await w.work(fr, 'c2-song', { kind: 'song', postedHoursAgo: 1 });
    const card = json<{ id: string }>(await k.send(fr, t, { kind: 'work', workId: work }));
    const r = await collect(me, { messageId: card.id });
    expect(r.statusCode).toBe(201);
    expect(r.json().item).toMatchObject({ kind: 'song', planet: 'mercury', title: 'c2-song', authorId: fr });
    expect(r.json().item.audioUrl).toBeTruthy();
    const text = await k.say(fr, t, 'hello');
    expect((await collect(me, { messageId: text.id })).statusCode).toBe(400);
  });
  it('POLICY A: when the sender unsends, the receiver\'s saved copy goes too (and its folder entries), idempotently; other items stay', async () => {
    const { me, fr, t } = await pair('c3');
    const a = await sendImage(fr, t, 'c3-a'), b = await sendImage(fr, t, 'c3-b');
    const ia = (await collect(me, { messageId: a.id })).json().item.id as string;
    const ib = (await collect(me, { messageId: b.id })).json().item.id as string;
    const f = (await w.send('POST', '/v1/me/collect-folders', me, { title: 'ふぉるだ' })).json().folder.id as string;
    await w.send('POST', `/v1/me/collect-folders/${f}/items`, me, { itemId: ia });
    await w.send('POST', `/v1/me/collect-folders/${f}/items`, me, { itemId: ib });
    const v0 = (await shelf(me)).folders[0].version;
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/threads/${t}/messages/${a.id}`, headers: { 'x-dev-user': fr } })).statusCode).toBe(204);
    const s = await shelf(me);
    expect(s.collected.map((x: { id: string }) => x.id)).toEqual([ib]);
    expect(s.folders[0].items).toEqual([ib]);
    expect(s.folders[0].version).toBeGreaterThan(v0); // another device is told to refetch
    expect(await w.db.select().from(collects).where(eq(collects.sourceMessageId, a.id))).toHaveLength(0);
    // the receiver cannot unsend the sender's message, and a second unsend by the sender is a 404 (nothing changes)
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/threads/${t}/messages/${b.id}`, headers: { 'x-dev-user': me } })).statusCode).toBe(404);
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/threads/${t}/messages/${a.id}`, headers: { 'x-dev-user': fr } })).statusCode).toBe(404);
    expect((await shelf(me)).collected).toHaveLength(1);
  });
  it('a copy kept earlier from a planet stays its own when the card message is unsent', async () => {
    const { me, fr, t } = await pair('c3b');
    const work = await w.work(fr, 'c3b-art', { postedHoursAgo: 1 });
    const kept = (await collect(me, { workId: work })).json();
    expect(kept.item.fromMessage).toBeNull();
    const card = json<{ id: string }>(await k.send(fr, t, { kind: 'work', workId: work }));
    expect((await collect(me, { messageId: card.id })).json()).toMatchObject({ already: true, item: { id: kept.item.id } });
    await w.app.inject({ method: 'DELETE', url: `/v1/threads/${t}/messages/${card.id}`, headers: { 'x-dev-user': fr } });
    expect((await shelf(me)).collected).toHaveLength(1);
  });
});

describe('collect a friend\'s public work', () => {
  it('works for a posted free work of a friend; not your own, not private / for sale / deleted; idempotent', async () => {
    const me = await w.user('p-me'), fr = await w.user('p-fr'), stranger = await w.user('p-st');
    await w.friends(me, fr);
    const pub = await w.work(fr, 'p-pub', { postedHoursAgo: 100 });
    const priv = await w.work(fr, 'p-priv');
    const sale = await w.work(fr, 'p-sale', { postedHoursAgo: 100, price: 8 });
    const gone = await w.work(fr, 'p-gone', { postedHoursAgo: 100, deleted: true });
    const mine = await w.work(me, 'p-mine', { postedHoursAgo: 100 });
    const r = await collect(me, { workId: pub }, 'collect-key-0001');
    expect(r.statusCode).toBe(201);
    expect(r.json().item).toMatchObject({ source: 'collected', kind: 'art', planet: 'jupiter', title: 'p-pub' });
    expect((await collect(me, { workId: pub }, 'collect-key-0002')).json().already).toBe(true);
    expect((await collect(me, { workId: priv })).statusCode).toBe(404);
    expect((await collect(me, { workId: gone })).statusCode).toBe(404);
    expect((await collect(me, { workId: sale })).json().code).toBe('FOR_SALE');
    expect((await collect(me, { workId: mine })).json().code).toBe('OWN_WORK');
    expect((await collect(stranger, { workId: pub })).statusCode).toBe(201); // a stranger may keep a public work of a plaza anyone can enter (the plaza's own rules apply)
    expect((await shelf(me)).collected.map((x: { title: string }) => x.title)).toEqual(['p-pub']);
  });
  it('the creator deleting the work removes it from every collector\'s shelf and folder (read side)', async () => {
    const me = await w.user('d-me'), fr = await w.user('d-fr');
    await w.friends(me, fr);
    const id = await w.work(fr, 'd-work', { postedHoursAgo: 100 });
    const item = (await collect(me, { workId: id })).json().item.id as string;
    const f = (await w.send('POST', '/v1/me/collect-folders', me, { title: 'x' })).json().folder.id as string;
    await w.send('POST', `/v1/me/collect-folders/${f}/items`, me, { itemId: item });
    expect((await shelf(me)).folders[0].items).toEqual([item]);
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/works/${id}`, headers: { 'x-dev-user': fr } })).statusCode).toBe(204);
    const s = await shelf(me);
    expect(s.collected).toEqual([]);
    expect(s.folders[0].items).toEqual([]);
  });
});

describe('the room: 8888 saved, the bag', () => {
  it('SAVED_LIMIT at 8888 (the 8889th is refused; an already-kept one still answers already); removing is not provided (keeping is final)', async () => {
    const { me, fr, t } = await pair('q1');
    const img = await sendImage(fr, t, 'q1-img');
    const extra = await sendImage(fr, t, 'q1-extra');
    await collect(me, { messageId: img.id });
    // fill up with synthetic rows (a direct insert; 8887 more)
    const mid = await w.media(fr, 'q1-fill');
    const rows = Array.from({ length: BLUENA_LIMITS.savedMax - 1 }, (_, i) => ({ id: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`, userId: me, mediaId: mid, authorId: fr, kind: 'image', title: '', test: true }));
    for (let i = 0; i < rows.length; i += 1000) await w.db.insert(collects).values(rows.slice(i, i + 1000));
    const full = await collect(me, { messageId: extra.id });
    expect(full.statusCode).toBe(409);
    expect(full.json().code).toBe('SAVED_LIMIT');
    expect((await collect(me, { messageId: img.id })).json().already).toBe(true);
    expect((await shelf(me)).savedCount).toBe(BLUENA_LIMITS.savedMax);
  });
  it('BAG_FULL while the storage bill is unpaid (nothing is saved); kept ones stay; paying frees it', async () => {
    const { me, fr, t } = await pair('q2');
    const a = await sendImage(fr, t, 'q2-a'), b = await sendImage(fr, t, 'q2-b');
    expect((await collect(me, { messageId: a.id })).statusCode).toBe(201);
    await w.db.insert(storageBills).values({ id: '00000000-0000-4000-a000-000000000001', userId: me, periodStart: '2026-11-01', periodEnd: '2026-12-01', days: 30, avgBytes: 1, feeTenths: 50, paidTenths: 0, graceStartedAt: new Date('2026-12-02'), test: true, createdAt: new Date('2026-12-02') } as never);
    expect((await shelf(me)).bagFull).toBe(true);
    const r = await collect(me, { messageId: b.id });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('BAG_FULL');
    expect((await collect(me, { messageId: a.id })).json().already).toBe(true); // an already-kept one is not refused
    expect((await shelf(me)).collected).toHaveLength(1);
    await w.db.update(storageBills).set({ paidTenths: 50 }).where(eq(storageBills.userId, me));
    expect((await shelf(me)).bagFull).toBe(false);
    expect((await collect(me, { messageId: b.id })).statusCode).toBe(201);
  });
});

describe('folders', () => {
  it('create (idempotent by key, newest lands first), rename, add / remove references, reorder, delete only when empty; versions and If-Match', async () => {
    const me = await w.user('f-me');
    const mine = await w.work(me, 'f-mine');
    const mk = (title: string, key?: string) => w.send('POST', '/v1/me/collect-folders', me, { title }, key ? { 'idempotency-key': key } : {});
    const a = await mk('あ', 'folder-key-0001');
    expect(a.statusCode).toBe(201);
    expect((await mk('あ', 'folder-key-0001')).statusCode).toBe(200); // retry: the same folder
    const b = await mk('い');
    let s = await shelf(me);
    expect(s.folders.map((f: { title: string }) => f.title)).toEqual(['い', 'あ']); // bottom first: the new one is right above the fixed rows
    expect(s.listVersion).toBeGreaterThan(1);
    expect((await w.send('PATCH', `/v1/me/collect-folders/${a.json().folder.id}`, me, { title: 'あたらしい' })).json()).toMatchObject({ title: 'あたらしい', version: 2 });
    expect((await w.send('PATCH', `/v1/me/collect-folders/${a.json().folder.id}`, me, { title: '十三文字十三文字十三文字十' })).statusCode).toBe(400); // 12 characters at most
    // any content into any folder; a duplicate is a no-op (200 already); an item that is not yours is a 404
    const fid = b.json().folder.id as string;
    const add = await w.send('POST', `/v1/me/collect-folders/${fid}/items`, me, { itemId: mine });
    expect(add.statusCode).toBe(201);
    expect((await w.send('POST', `/v1/me/collect-folders/${fid}/items`, me, { itemId: mine })).json().already).toBe(true);
    const other = await w.work(await w.user('f-other'), 'f-other-work', { postedHoursAgo: 99 });
    expect((await w.send('POST', `/v1/me/collect-folders/${fid}/items`, me, { itemId: other })).statusCode).toBe(404);
    // optimistic concurrency
    const ver = (await shelf(me)).folders.find((f: { id: string }) => f.id === fid).version as number;
    const stale = await w.app.inject({ method: 'PATCH', url: `/v1/me/collect-folders/${fid}`, payload: { title: 'zz' }, headers: { 'x-dev-user': me, 'if-match': String(ver - 1) } });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().code).toBe('STALE_VERSION');
    expect((await w.app.inject({ method: 'PATCH', url: `/v1/me/collect-folders/${fid}`, payload: { title: 'zz' }, headers: { 'x-dev-user': me, 'if-match': String(ver) } })).statusCode).toBe(200);
    // not empty -> 409; remove the reference (the work stays), then delete; deleting twice is fine
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/me/collect-folders/${fid}`, headers: { 'x-dev-user': me } })).json().code).toBe('NOT_EMPTY');
    await w.app.inject({ method: 'DELETE', url: `/v1/me/collect-folders/${fid}/items/${mine}`, headers: { 'x-dev-user': me } });
    expect((await shelf(me)).made.map((x: { id: string }) => x.id)).toEqual([mine]);
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/me/collect-folders/${fid}`, headers: { 'x-dev-user': me } })).statusCode).toBe(204);
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/me/collect-folders/${fid}`, headers: { 'x-dev-user': me } })).statusCode).toBe(204);
    // folders belong to their owner
    const intruder = await w.user('f-intruder');
    expect((await w.send('PATCH', `/v1/me/collect-folders/${a.json().folder.id}`, intruder, { title: 'x' })).statusCode).toBe(404);
  });
  it('order: folders and entries; the lists must be exactly what exists', async () => {
    const me = await w.user('o-me2');
    const ids: string[] = [];
    for (const t of ['1', '2', '3']) ids.push((await w.send('POST', '/v1/me/collect-folders', me, { title: t })).json().folder.id);
    const want = [ids[0], ids[2], ids[1]];
    expect((await w.send('PUT', '/v1/me/collect-folders/order', me, { ids: want })).statusCode).toBe(200);
    expect((await shelf(me)).folders.map((f: { id: string }) => f.id)).toEqual(want);
    expect((await w.send('PUT', '/v1/me/collect-folders/order', me, { ids: want.slice(1) })).statusCode).toBe(409);
    const works = [await w.work(me, 'o-a'), await w.work(me, 'o-b'), await w.work(me, 'o-c')];
    for (const x of works) await w.send('POST', `/v1/me/collect-folders/${ids[0]}/items`, me, { itemId: x });
    expect((await shelf(me)).folders.find((f: { id: string }) => f.id === ids[0]).items).toEqual([works[2], works[1], works[0]]); // new entries go to the front
    const ord = [works[0], works[2], works[1]];
    expect((await w.send('PUT', `/v1/me/collect-folders/${ids[0]}/items/order`, me, { ids: ord })).json().items).toEqual(ord);
    // insert at a place
    const extra = await w.work(me, 'o-d');
    const r = (await w.send('POST', `/v1/me/collect-folders/${ids[0]}/items`, me, { itemId: extra, at: 2 })).json();
    expect(r.folder.items).toEqual([works[0], works[2], extra, works[1]]);
  });
  it('limits: FOLDER_LIMIT at 888 folders, FOLDER_FULL at 8888 entries; removing frees a place', async () => {
    const me = await w.user('lim-me');
    const rows = Array.from({ length: BLUENA_LIMITS.folderMax }, (_, i) => ({ id: `00000000-0000-4000-b000-${String(i).padStart(12, '0')}`, userId: me, title: 'f', position: i, test: true }));
    await w.db.insert(collectFolders).values(rows);
    const r = await w.send('POST', '/v1/me/collect-folders', me, { title: 'one more' });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('FOLDER_LIMIT');
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/me/collect-folders/${rows[0].id}`, headers: { 'x-dev-user': me } })).statusCode).toBe(204);
    expect((await w.send('POST', '/v1/me/collect-folders', me, { title: 'now ok' })).statusCode).toBe(201);
    // entries: fill one folder with synthetic collects
    const fr = await w.user('lim-fr');
    const mid = await w.media(fr, 'lim-img');
    const cs = Array.from({ length: BLUENA_LIMITS.folderItemsMax }, (_, i) => ({ id: `00000000-0000-4000-c000-${String(i).padStart(12, '0')}`, userId: me, mediaId: mid, authorId: fr, kind: 'image', test: true }));
    for (let i = 0; i < cs.length; i += 1000) await w.db.insert(collects).values(cs.slice(i, i + 1000));
    const f = rows[1].id;
    const items = cs.map((c, i) => ({ id: `00000000-0000-4000-d000-${String(i).padStart(12, '0')}`, folderId: f, position: i, collectId: c.id, test: true }));
    for (let i = 0; i < items.length; i += 1000) await w.db.insert(collectFolderItems).values(items.slice(i, i + 1000));
    const mine = await w.work(me, 'lim-mine');
    const full = await w.send('POST', `/v1/me/collect-folders/${f}/items`, me, { itemId: mine });
    expect(full.json().code).toBe('FOLDER_FULL');
    await w.app.inject({ method: 'DELETE', url: `/v1/me/collect-folders/${f}/items/${cs[0].id}`, headers: { 'x-dev-user': me } });
    expect((await w.send('POST', `/v1/me/collect-folders/${f}/items`, me, { itemId: mine })).statusCode).toBe(201);
    void and;
  });
  it('privacy: nothing returns who kept a work, and another member\'s shelf is not reachable', async () => {
    const me = await w.user('pv-me'), fr = await w.user('pv-fr');
    await w.friends(me, fr);
    const id = await w.work(fr, 'pv-work', { postedHoursAgo: 100 });
    await collect(me, { workId: id });
    const view = JSON.stringify([(await w.get(`/v1/works/${id}`, fr)).json(), (await shelf(fr))]);
    expect(view).not.toContain(me);
    expect((await shelf(fr)).collected).toEqual([]);
  });
});

describe('delete me', () => {
  it('removes the member\'s folders and kept copies, and what others kept of the member\'s sent pictures', async () => {
    const { me, fr, t } = await pair('dm1');
    const img = await sendImage(fr, t, 'dm1-img');
    await collect(me, { messageId: img.id });
    await w.send('POST', '/v1/me/collect-folders', me, { title: 'x' });
    expect(await deleteUserBluena(w.db, me)).toEqual({ folders: 1, collects: 1 });
    expect((await shelf(me)).folders).toEqual([]);
    const { me: me2, fr: fr2, t: t2 } = await pair('dm2');
    await collect(me2, { messageId: (await sendImage(fr2, t2, 'dm2-img')).id });
    expect((await deleteUserBluena(w.db, fr2)).collects).toBe(1); // the sender leaves: their pictures leave the collectors' shelves
    expect((await shelf(me2)).collected).toEqual([]);
  });
});
