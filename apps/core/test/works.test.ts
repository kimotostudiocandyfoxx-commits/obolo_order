import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { headAssets, media, users, works } from '../src/db/schema';
import { idOf, makeWorld, type World } from './setup';

let w: World;
beforeAll(async () => void (w = await makeWorld()));
afterAll(async () => void (await w.close()));

const HOUR = 3600_000;
type WorkItem = { id: string; title: string; flying: boolean; planet: string | null; kind: string };

describe('88 h boundary (fake clock)', () => {
  it('87:59 is flying, 88:00 is inside; moving the clock moves the work', async () => {
    const o = await w.user('b-owner');
    const v = await w.user('b-viewer');
    const id = await w.work(o, 'b-work', { postedHoursAgo: 0 });
    const posted = w.clock().getTime();
    const flying = async () => ((await w.get(`/v1/plazas/${o}/jupiter/flying`, v)).json().items as WorkItem[]).map((x) => x.id);
    const inside = async () => ((await w.get(`/v1/plazas/${o}/jupiter/works`, v)).json().items as WorkItem[]).map((x) => x.id);

    w.setNow(posted + 87 * HOUR + 59 * 60_000);
    expect(await flying()).toEqual([id]);
    expect(await inside()).toEqual([]);
    expect((await w.get(`/v1/works/${id}`, v)).json()).toMatchObject({ flying: true, flyUntil: posted + 88 * HOUR });

    w.setNow(posted + 88 * HOUR);
    expect(await flying()).toEqual([]);
    expect(await inside()).toEqual([id]);
    expect((await w.get(`/v1/works/${id}`, v)).json()).toMatchObject({ flying: false });
    expect((await w.get(`/v1/plazas/${o}/jupiter`, v)).json().worksCount).toBe(1);
    w.setNow(posted);
  });
  it('the work never changes id or row: no copy when it moves inside (one row per work)', async () => {
    const o = await w.user('one-row');
    await w.work(o, 'one-row-w', { postedHoursAgo: 1 });
    const rows = await w.db.select().from(works).where(eq(works.ownerId, o));
    expect(rows).toHaveLength(1);
  });
});

describe('what a viewer may see', () => {
  it('private, taken back, deleted and held works are never returned to others; the owner sees private and held in his own lists only when posted', async () => {
    const o = await w.user('vis-o');
    const v = await w.user('vis-v');
    const pub = await w.work(o, 'vis-public', { postedHoursAgo: 100 });
    const priv = await w.work(o, 'vis-private', { postedHoursAgo: null });
    const back = await w.work(o, 'vis-back', { postedHoursAgo: 100, takenBack: true });
    const del = await w.work(o, 'vis-del', { postedHoursAgo: 100, deleted: true });
    const held = await w.work(o, 'vis-held', { postedHoursAgo: 100, check: 'held' });
    const fly = await w.work(o, 'vis-fly', { postedHoursAgo: 2 });
    const ids = async (url: string, as: string) => ((await w.get(url, as)).json().items as WorkItem[]).map((x) => x.id).sort();
    expect(await ids(`/v1/plazas/${o}/jupiter/works`, v)).toEqual([pub]);
    expect(await ids(`/v1/plazas/${o}/jupiter/flying`, v)).toEqual([fly]);
    expect(await ids(`/v1/plazas/${o}/jupiter/works`, o)).toEqual([pub, held].sort());
    for (const id of [priv, back, del, held]) expect((await w.get(`/v1/works/${id}`, v)).statusCode, id).toBe(404);
    expect((await w.get(`/v1/works/${priv}`, o)).statusCode).toBe(200); // private is the owner's (Bluena)
    expect((await w.get(`/v1/works/${held}`, o)).statusCode).toBe(200);
    for (const id of [back, del]) expect((await w.get(`/v1/works/${id}`, o)).statusCode).toBe(404);
    expect((await w.get(`/v1/works/${pub}`, v)).statusCode).toBe(200);
  });
  it('a locked plaza keeps its works out too: 403 FRIENDS_ONLY for a stranger, ok for a dachi; blocked is 404', async () => {
    const o = await w.user('lk-o', { plazaLock: 'friends' });
    const stranger = await w.user('lk-s');
    const dachi = await w.user('lk-d');
    const blocked = await w.user('lk-b');
    await w.friends(o, dachi);
    await w.block(o, blocked);
    const id = await w.work(o, 'lk-w', { postedHoursAgo: 100 });
    for (const path of [`/v1/plazas/${o}/jupiter/works`, `/v1/plazas/${o}/jupiter/flying`, `/v1/works/${id}`]) {
      const r = await w.get(path, stranger);
      expect(r.statusCode, path).toBe(403);
      expect(r.json().code).toBe('FRIENDS_ONLY');
      expect((await w.get(path, dachi)).statusCode, path).toBe(200);
      expect((await w.get(path, blocked)).statusCode, path).toBe(404);
    }
  });
  it('the planet comes from the kind: art on jupiter, song on mercury, never on the other planet', async () => {
    const o = await w.user('pk-o');
    const v = await w.user('pk-v');
    const art = await w.work(o, 'pk-art', { kind: 'art', postedHoursAgo: 100 });
    const song = await w.work(o, 'pk-song', { kind: 'song', postedHoursAgo: 100 });
    const j = (await w.get(`/v1/plazas/${o}/jupiter/works`, v)).json().items as WorkItem[];
    const m = (await w.get(`/v1/plazas/${o}/mercury/works`, v)).json().items as WorkItem[];
    expect(j.map((x) => x.id)).toEqual([art]);
    expect(m.map((x) => x.id)).toEqual([song]);
    expect(j[0]).toMatchObject({ kind: 'art', planet: 'jupiter' });
    expect(m[0]).toMatchObject({ kind: 'song', planet: 'mercury' });
  });
  it('a work of a paused planet kind is not served at all', async () => {
    const o = await w.user('pz-o');
    await w.db.insert(works).values({ id: idOf('pz-w'), ownerId: o, kind: 'voice', title: 'v', postedAt: new Date(w.clock().getTime() - 100 * HOUR), test: true });
    expect((await w.get(`/v1/works/${idOf('pz-w')}`, o)).statusCode).toBe(404);
  });
  it('unknown id is 404, a bad id is 400, no login is 401', async () => {
    const v = await w.user('nf-v');
    expect((await w.get(`/v1/works/${idOf('nothing')}`, v)).statusCode).toBe(404);
    expect((await w.get('/v1/works/xyz', v)).statusCode).toBe(400);
    expect((await w.get(`/v1/works/${idOf('nothing')}`)).statusCode).toBe(401);
  });
});

describe('the work shape (the web WorkRef + price + posted)', () => {
  it('art: media {t:art}, cover url from the media base; no keeper fields anywhere', async () => {
    const o = await w.user('sh-o', { displayName: 'ミオ' });
    const v = await w.user('sh-v');
    const id = await w.work(o, 'sh-art', { postedHoursAgo: 100, price: 8, pinned: true });
    const r = (await w.get(`/v1/works/${id}`, v)).json();
    expect(r).toMatchObject({ id, kind: 'art', planet: 'jupiter', authorId: o, authorName: 'ミオ', title: 'sh-art', price: 8, pinned: true, flying: false, tags: [] });
    expect(r.media.t).toBe('art');
    expect(r.media.src).toMatch(/^https:\/\/media\.test\/m\//);
    expect(r.cover).toMatch(/^https:\/\/media\.test\/m\//);
    expect(JSON.stringify(r)).not.toMatch(/keep|collect|rank/i);
  });
  it('song: media {t:audio} with seconds, highlight and lyrics', async () => {
    const o = await w.user('sh-so');
    const id = await w.work(o, 'sh-song', { kind: 'song', postedHoursAgo: 100 });
    const r = (await w.get(`/v1/works/${id}`, o)).json();
    expect(r.media).toMatchObject({ t: 'audio', sec: 30, hl: { start: 5, len: 12 }, lyrics: 'la la' });
    expect(r.media.cover).toBe(r.cover);
  });
  it('a work whose media is not ready is left out of lists rather than shown broken', async () => {
    const o = await w.user('nm-o');
    await w.work(o, 'nm-ok', { postedHoursAgo: 100 });
    await w.work(o, 'nm-bad', { postedHoursAgo: 100 });
    await w.db.update(media).set({ state: 'pending' }).where(eq(media.id, idOf('media:nm-bad:main')));
    const items = (await w.get(`/v1/plazas/${o}/jupiter/works`, o)).json().items as WorkItem[];
    expect(items.map((x) => x.title)).toEqual(['nm-ok']);
  });
});

describe('inside list: cap 88, pins first, paging, rings', () => {
  it('shows at most 88, pinned first then newest; the oldest unpinned leaves the view; pages by cursor', async () => {
    const o = await w.user('cap-o');
    const pinnedOld = await w.work(o, 'cap-pinned-old', { postedHoursAgo: 5000, pinned: true });
    const ids: string[] = [];
    for (let i = 0; i < 90; i++) ids.push(await w.work(o, `cap-${i}`, { postedHoursAgo: 100 + i }));
    expect((await w.get(`/v1/plazas/${o}/jupiter`, o)).json().worksCount).toBe(88);
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const r: { items: WorkItem[]; nextCursor: string | null } = (await w.get(`/v1/plazas/${o}/jupiter/works?limit=40${cursor ? `&cursor=${cursor}` : ''}`, o)).json();
      seen.push(...r.items.map((x) => x.id));
      cursor = r.nextCursor;
      pages++;
    } while (cursor);
    expect(pages).toBe(3);
    expect(seen).toHaveLength(88);
    expect(seen[0]).toBe(pinnedOld);
    expect(seen[1]).toBe(ids[0]); // newest unpinned first
    expect(seen).not.toContain(ids[89]); // the oldest unpinned is out of the view (still in Bluena)
    expect(seen).not.toContain(ids[88]);
    expect((await w.get(`/v1/plazas/${o}/jupiter/works?limit=89`, o)).statusCode).toBe(400);
    expect((await w.get(`/v1/plazas/${o}/jupiter/works?cursor=abc`, o)).statusCode).toBe(400);
  });
  it('?ring= returns that ring\'s works in the ring\'s order; an unknown ring is 404', async () => {
    const o = await w.user('ring-o');
    const a = await w.work(o, 'ring-a', { postedHoursAgo: 100 });
    const b = await w.work(o, 'ring-b', { postedHoursAgo: 101 });
    const c = await w.work(o, 'ring-c', { postedHoursAgo: 102 });
    const rings = [{ id: 'auto', name: '', order: 0, workIds: [a] }, { id: 'r1', name: 'うみ', order: 1, workIds: [c, b] }];
    expect((await w.send('PATCH', '/v1/plazas/me/jupiter', o, { rings }, { 'if-match': '0' })).statusCode).toBe(200);
    const r = (await w.get(`/v1/plazas/${o}/jupiter/works?ring=r1`, o)).json().items as WorkItem[];
    expect(r.map((x) => x.id)).toEqual([c, b]);
    expect((await w.get(`/v1/plazas/${o}/jupiter/works?ring=nope`, o)).statusCode).toBe(404);
    // a visitor sees the ring names but only works they may see
    const v = await w.user('ring-v');
    expect((await w.get(`/v1/plazas/${o}/jupiter`, v)).json().rings[1].workIds).toEqual([c, b]);
  });
});

describe('heads: GET /v1/users/:id/head', () => {
  it('none when there is no head; the record with urls when ready; relation checked first', async () => {
    const o = await w.user('hd-o', { plazaLock: 'friends' });
    const dachi = await w.user('hd-d');
    const stranger = await w.user('hd-s');
    await w.friends(o, dachi);
    expect((await w.get(`/v1/users/${o}/head`, dachi)).json()).toEqual({ userId: o, version: null, status: 'none', tiers: {} });
    const m1 = await w.media(o, 'head-R');
    const m2 = await w.media(o, 'head-card');
    await w.db.insert(headAssets).values([
      { userId: o, version: 3, tier: 'R', mediaId: m1, fit: { scale: 1.2 }, status: 'ready', test: true },
      { userId: o, version: 3, tier: 'card', mediaId: m2, fit: null, status: 'ready', test: true },
      { userId: o, version: 3, tier: 'S', mediaId: null, status: 'pending', test: true },
    ]);
    await w.db.update(users).set({ currentHeadVersion: 3 }).where(eq(users.id, o));
    const r = (await w.get(`/v1/users/${o}/head`, dachi)).json();
    expect(r).toMatchObject({ userId: o, version: 3, status: 'ready', tiers: { R: { fit: { scale: 1.2 } }, card: { fit: null } } });
    expect(r.tiers.R.url).toMatch(/^https:\/\/media\.test\//);
    expect(r.tiers.S).toBeUndefined();
    const denied = await w.get(`/v1/users/${o}/head`, stranger);
    expect(denied.statusCode).toBe(403);
    expect(denied.body).not.toContain('media.test');
    expect((await w.get(`/v1/users/${o}/head`, o)).statusCode).toBe(200);
  });
});
