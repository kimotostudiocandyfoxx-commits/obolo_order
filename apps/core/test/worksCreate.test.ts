import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { media, works, workVersions } from '../src/db/schema';
import type { ProbeMeta } from '../src/media/backend';
import { checkPreset } from '../src/media/preset';
import { makeMoneyWorld, sha, type MoneyWorld } from './moneySetup';

let w: MoneyWorld;
beforeAll(async () => void (w = await makeMoneyWorld({ start: '2026-12-20T12:00:00Z', env: { MEDIA_MAX_FILE_BYTES: '5000000', USER_TOTAL_QUOTA_BYTES: '20000000' } })));
afterAll(async () => void (await w.close()));
const HOUR = 3600_000;

const IMG: ProbeMeta = { mime: 'image/webp', width: 1024, height: 768, hasExif: false };
const AUD: ProbeMeta = { mime: 'audio/mp4', seconds: 42, audioBitrate: 128_000 };
let seq = 0;
/** register -> "upload" to the fake store -> complete: returns the media id */
async function upload(u: string, kind: 'image' | 'audio', meta: ProbeMeta = kind === 'image' ? IMG : AUD, bytes = 1000 + seq, name = `f${seq++}`) {
  const reg = await w.req('POST', '/v1/media', u, { kind, mime: meta.mime, bytes, sha256: sha(name) });
  expect(reg.statusCode, reg.body).toBeLessThan(300);
  const r = reg.json();
  w.backend.put(r.storageKey, { bytes, meta });
  const done = await w.req('POST', `/v1/media/${r.mediaId}/complete`, u);
  return { reg: r, done, id: r.mediaId as string, name };
}
const makeArt = async (u: string, title = 'a work', extra: Record<string, unknown> = {}) => {
  const m = await upload(u, 'image');
  return w.req('POST', '/v1/works', u, { kind: 'art', title, mediaId: m.id, ...extra });
};

describe('media upload: register, probe, accept', () => {
  it('registers, returns a presigned URL, and the probe makes it ready; the stored size is the uploaded size', async () => {
    const u = await w.user('m-ok');
    const m = await upload(u, 'image');
    expect(m.reg).toMatchObject({ state: 'pending', existing: false });
    expect(m.reg.uploadUrl).toContain(m.reg.storageKey);
    expect(m.reg.storageKey).toMatch(new RegExp(`^m/${u.slice(0, 2)}/${u}/[0-9a-f-]{36}\\.webp$`));
    expect(m.done.json()).toMatchObject({ state: 'ready', kind: 'image' });
    expect((await w.db.select().from(media).where(eq(media.id, m.id)))[0]).toMatchObject({ state: 'ready', test: true });
  });
  it('MEDIA IS STORED ONCE: the same file of the same owner returns the same id, no new row, nothing more to pay for', async () => {
    const u = await w.user('m-once');
    const a = await upload(u, 'image', IMG, 1500, 'same-file');
    const b = await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'image/webp', bytes: 1500, sha256: sha('same-file') });
    expect(b.statusCode).toBe(200);
    expect(b.json()).toMatchObject({ mediaId: a.id, existing: true, state: 'ready', uploadUrl: null });
    expect(await w.db.select().from(media).where(eq(media.ownerId, u))).toHaveLength(1);
    // another owner uploading the same bytes is a different file (keys carry the owner id)
    const other = await w.user('m-once-2');
    const c = await w.req('POST', '/v1/media', other, { kind: 'image', mime: 'image/webp', bytes: 1500, sha256: sha('same-file') });
    expect(c.json().mediaId).not.toBe(a.id);
  });
  it('complete is repeatable', async () => {
    const u = await w.user('m-again');
    const m = await upload(u, 'image');
    expect((await w.req('POST', `/v1/media/${m.id}/complete`, u)).json().state).toBe('ready');
  });
  it('someone else\'s media cannot be completed; complete before upload is a 400', async () => {
    const u = await w.user('m-own');
    const reg = (await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'image/webp', bytes: 10, sha256: sha('own-1') })).json();
    expect((await w.req('POST', `/v1/media/${reg.mediaId}/complete`, u)).statusCode).toBe(400);
    expect((await w.req('POST', `/v1/media/${reg.mediaId}/complete`, await w.user('m-thief'))).statusCode).toBe(404);
  });
  it('the hidden safety cap: FILE_TOO_LARGE at register, and at complete if the stored object is bigger than declared', async () => {
    const u = await w.user('m-big');
    const big = await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'image/webp', bytes: 5_000_001, sha256: sha('big') });
    expect(big.statusCode).toBe(413);
    expect(big.json().code).toBe('FILE_TOO_LARGE');
    const reg = (await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'image/webp', bytes: 100, sha256: sha('liar') })).json();
    w.backend.put(reg.storageKey, { bytes: 9_000_000, meta: IMG });
    const r = await w.req('POST', `/v1/media/${reg.mediaId}/complete`, u);
    expect(r.json().code).toBe('FILE_TOO_LARGE');
    expect((await w.db.select().from(media).where(eq(media.id, reg.mediaId)))[0].state).toBe('deleted');
    expect(w.backend.removed).toContain(reg.storageKey);
  });
  it('a file that breaks the preset is rejected with the failing field, marked deleted and removed (never converted)', async () => {
    const u = await w.user('m-preset');
    const bad = await upload(u, 'image', { ...IMG, width: 3000, height: 2000 });
    expect(bad.done.statusCode).toBe(422);
    expect(bad.done.json()).toMatchObject({ code: 'BAD_MEDIA_PRESET' });
    expect(bad.done.json().message).toContain('size');
    expect((await w.db.select().from(media).where(eq(media.id, bad.id)))[0].state).toBe('deleted');
    const exif = await upload(u, 'image', { ...IMG, hasExif: true });
    expect(exif.done.json().message).toContain('exif');
    const longSong = await upload(u, 'audio', { ...AUD, seconds: 3601 });
    expect(longSong.done.json().message).toContain('seconds');
    // after a reject the same file can be registered again (a new row)
    const again = await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'image/webp', bytes: 1000 + (seq - 3), sha256: sha(bad.name) });
    expect(again.json().existing).toBe(false);
  });
  it('declared size and stored size must agree; mime must match the kind and be accepted', async () => {
    const u = await w.user('m-size');
    const reg = (await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'image/webp', bytes: 500, sha256: sha('size-1') })).json();
    w.backend.put(reg.storageKey, { bytes: 501, meta: IMG });
    expect((await w.req('POST', `/v1/media/${reg.mediaId}/complete`, u)).json().message).toContain('bytes');
    expect((await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'audio/mp4', bytes: 5, sha256: sha('size-2') })).statusCode).toBe(422);
    expect((await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'image/gif', bytes: 5, sha256: sha('size-3') })).statusCode).toBe(422);
  });
  it('one total cap over all kinds (hidden, one single number)', async () => {
    const u = await w.user('m-quota');
    for (let i = 0; i < 4; i++) await upload(u, i % 2 ? 'image' : 'audio', i % 2 ? IMG : AUD, 4_900_000, `q${i}`); // 19.6 MB of 20
    const r = await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'image/webp', bytes: 1_000_000, sha256: sha('q-over') });
    expect(r.statusCode).toBe(413);
    expect(r.json().code).toBe('QUOTA_EXCEEDED');
  });
  it('the preset table (pure)', () => {
    expect(checkPreset('video', { mime: 'video/mp4', videoCodec: 'h264', audioCodec: 'aac', pixFmt: 'yuv420p', width: 720, height: 1280, fps: 30, videoBitrate: 1_500_000, audioBitrate: 96_000, seconds: 60 }).ok).toBe(true);
    expect(checkPreset('video', { mime: 'video/mp4', videoCodec: 'hevc', width: 720, height: 1280, seconds: 5 })).toMatchObject({ ok: false, field: 'videoCodec' });
    expect(checkPreset('video', { mime: 'video/mp4', videoCodec: 'h264', width: 1080, height: 1920, seconds: 5 })).toMatchObject({ ok: false, field: 'size' });
    expect(checkPreset('audio', { mime: 'audio/mpeg', seconds: 10, audioBitrate: 320_000 })).toMatchObject({ ok: false, field: 'audioBitrate' });
    expect(checkPreset('model', { mime: 'model/gltf-binary' }).ok).toBe(true);
  });
});

describe('create a work', () => {
  it('art becomes ONE private row for Jupiter: no planet column, no posted_at, one version pointing at the media', async () => {
    const u = await w.user('w-art');
    const r = await makeArt(u, 'my art', { tags: ['a'] });
    expect(r.statusCode).toBe(201);
    const dto = r.json();
    expect(dto).toMatchObject({ kind: 'art', planet: null, title: 'my art', publishedAt: null, flying: false, price: 0, authorId: u });
    const rows = await w.db.select().from(works).where(eq(works.ownerId, u));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ postedAt: null, checkState: 'ok', test: true });
    const v = await w.db.select().from(workVersions).where(eq(workVersions.workId, rows[0].id));
    expect(v).toHaveLength(1);
    expect(v[0].mediaRefs).toEqual([{ role: 'main', mediaId: expect.any(String) }]);
  });
  it('a song takes its seconds from the probe and a default highlight', async () => {
    const u = await w.user('w-song');
    const m = await upload(u, 'audio');
    const cover = await upload(u, 'image');
    const r = await w.req('POST', '/v1/works', u, { kind: 'song', title: 'la', mediaId: m.id, coverMediaId: cover.id, payload: { lyrics: 'la la' } });
    expect(r.statusCode).toBe(201);
    expect(r.json().media).toMatchObject({ t: 'audio', sec: 42, hl: { start: 0, len: 12 }, lyrics: 'la la' });
    expect(r.json().cover).toContain(cover.reg.storageKey);
  });
  it('the planet follows the kind when posted: art -> jupiter, song -> mercury', async () => {
    const u = await w.user('w-planet');
    const art = (await makeArt(u, 'p-art', { post: true })).json();
    const m = await upload(u, 'audio');
    const song = (await w.req('POST', '/v1/works', u, { kind: 'song', title: 'p-song', mediaId: m.id, post: true })).json();
    expect([art.planet, song.planet]).toEqual(['jupiter', 'mercury']);
    expect(song.flying).toBe(true);
  });
  it('the other six kinds are paused (PLANET_NOT_OPEN); wrong media is a 400; media of someone else is a 400', async () => {
    const u = await w.user('w-bad');
    const m = await upload(u, 'image');
    expect((await w.req('POST', '/v1/works', u, { kind: 'video', title: 'v', mediaId: m.id })).json().code).toBe('PLANET_NOT_OPEN');
    expect((await w.req('POST', '/v1/works', u, { kind: 'song', title: 's', mediaId: m.id })).statusCode).toBe(400); // an image is not a song
    const other = await w.user('w-bad-2');
    expect((await w.req('POST', '/v1/works', other, { kind: 'art', title: 'x', mediaId: m.id })).statusCode).toBe(400);
    expect((await w.req('POST', '/v1/works', u, { kind: 'art', title: '', mediaId: m.id })).statusCode).toBe(400);
    expect((await w.req('POST', '/v1/works', u, { kind: 'art', title: 'x', mediaId: '11111111-1111-4111-8111-111111111111' })).statusCode).toBe(400);
    // a pending (not completed) upload cannot be used
    const reg = (await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'image/webp', bytes: 10, sha256: sha('pend') })).json();
    expect((await w.req('POST', '/v1/works', u, { kind: 'art', title: 'x', mediaId: reg.mediaId })).statusCode).toBe(400);
  });
  it('an Idempotency-Key makes a retry return the same work', async () => {
    const u = await w.user('w-idem');
    const m = await upload(u, 'image');
    const send = () => w.req('POST', '/v1/works', u, { kind: 'art', title: 'once', mediaId: m.id }, { 'idempotency-key': 'create-once-1' });
    const [a, b, c] = [await send(), await send(), await send()];
    expect([a.statusCode, b.statusCode, c.statusCode]).toEqual([201, 200, 200]);
    expect(new Set([a.json().id, b.json().id, c.json().id]).size).toBe(1);
    expect(await w.db.select().from(works).where(eq(works.ownerId, u))).toHaveLength(1);
    expect((await w.req('POST', '/v1/works', u, { kind: 'art', title: 'other title', mediaId: m.id }, { 'idempotency-key': 'create-once-1' })).json().code).toBe('IDEMPOTENCY_CONFLICT');
  });
  it('two creates with the same key at once make one work', async () => {
    const u = await w.user('w-race');
    const m = await upload(u, 'image');
    const send = () => w.req('POST', '/v1/works', u, { kind: 'art', title: 'race', mediaId: m.id }, { 'idempotency-key': 'create-race-1' });
    const rs = await Promise.all([send(), send()]);
    expect(new Set(rs.map((r) => r.json().id)).size).toBe(1);
    expect(await w.db.select().from(works).where(eq(works.ownerId, u))).toHaveLength(1);
  });
  it('the same media may be used by two works: stored once, referenced twice', async () => {
    const u = await w.user('w-share');
    const m = await upload(u, 'image');
    await w.req('POST', '/v1/works', u, { kind: 'art', title: 'one', mediaId: m.id });
    await w.req('POST', '/v1/works', u, { kind: 'art', title: 'two', mediaId: m.id });
    expect(await w.db.select().from(media).where(eq(media.ownerId, u))).toHaveLength(1);
  });
});

describe('post once, 88 hours from the clock, no re-post, 月へもどす', () => {
  it('POST /works/:id/post sets posted_at once; flying for 88 h, then inside; the same row all the way', async () => {
    const u = await w.user('p-life');
    const viewer = await w.user('p-viewer');
    const id = (await makeArt(u, 'life')).json().id;
    expect((await w.req('GET', `/v1/works/${id}`, viewer)).statusCode).toBe(404); // private
    const posted = (await w.req('POST', `/v1/works/${id}/post`, u, {})).json();
    expect(posted).toMatchObject({ id, planet: 'jupiter', flying: true, publishedAt: w.clock().getTime(), price: 0 });
    const t0 = w.clock().getTime();
    const flying = async () => ((await w.req('GET', `/v1/plazas/${u}/jupiter/flying`, viewer)).json().items as { id: string }[]).map((x) => x.id);
    const inside = async () => ((await w.req('GET', `/v1/plazas/${u}/jupiter/works`, viewer)).json().items as { id: string }[]).map((x) => x.id);
    expect(await flying()).toEqual([id]);
    w.setNow(t0 + 87 * HOUR + 59 * 60_000);
    expect(await flying()).toEqual([id]);
    w.setNow(t0 + 88 * HOUR);
    expect(await flying()).toEqual([]);
    expect(await inside()).toEqual([id]);
    expect(await w.db.select().from(works).where(eq(works.ownerId, u))).toHaveLength(1);
    w.setNow(t0);
  });
  it('a work cannot be posted again: not while flying, not after the 88 hours, not after taking it back (ALREADY_POSTED)', async () => {
    const u = await w.user('p-once');
    const id = (await makeArt(u, 'once', { post: true })).json().id;
    const t0 = w.clock().getTime();
    expect((await w.req('POST', `/v1/works/${id}/post`, u, {})).json().code).toBe('ALREADY_POSTED');
    w.setNow(t0 + 89 * HOUR);
    const late = await w.req('POST', `/v1/works/${id}/post`, u, {});
    expect(late.statusCode).toBe(409);
    expect(late.json().code).toBe('ALREADY_POSTED');
    w.setNow(t0);
    const back = await w.req('POST', `/v1/works/${id}/unpost`, u);
    expect(back.statusCode).toBe(200);
    expect((await w.req('POST', `/v1/works/${id}/post`, u, {})).json().code).toBe('ALREADY_POSTED');
  });
  it('月へもどす hides it from everybody else and from the My-○○, keeps posted_at, and is repeatable; a private work cannot be taken back', async () => {
    const u = await w.user('p-back');
    const viewer = await w.user('p-back-v');
    const id = (await makeArt(u, 'back', { post: true })).json().id;
    expect((await w.req('GET', `/v1/works/${id}`, viewer)).statusCode).toBe(200);
    const t = w.clock();
    expect((await w.req('POST', `/v1/works/${id}/unpost`, u)).statusCode).toBe(200);
    w.advance(1000);
    expect((await w.req('POST', `/v1/works/${id}/unpost`, u)).statusCode).toBe(200);
    const row = (await w.db.select().from(works).where(eq(works.id, id)))[0];
    expect(row.postedAt).toEqual(t);
    expect(row.takenBackAt).toEqual(t); // the first time stays
    expect((await w.req('GET', `/v1/works/${id}`, viewer)).statusCode).toBe(404);
    expect(((await w.req('GET', `/v1/plazas/${u}/jupiter/flying`, viewer)).json().items as unknown[]).length).toBe(0);
    const priv = (await makeArt(u, 'never posted')).json().id;
    expect((await w.req('POST', `/v1/works/${priv}/unpost`, u)).json().code).toBe('STATE_CONFLICT');
  });
  it('only the owner may post or take back; other people get a 404 (existence not revealed)', async () => {
    const u = await w.user('p-owner');
    const id = (await makeArt(u, 'mine')).json().id;
    const x = await w.user('p-intruder');
    expect((await w.req('POST', `/v1/works/${id}/post`, x, {})).statusCode).toBe(404);
    expect((await w.req('POST', `/v1/works/${id}/unpost`, x)).statusCode).toBe(404);
  });
  it('price is set at posting (0 or 8) and nothing else is accepted', async () => {
    const u = await w.user('p-price');
    const id = (await makeArt(u, 'priced')).json().id;
    expect((await w.req('POST', `/v1/works/${id}/post`, u, { price: 9 })).statusCode).toBe(400);
    expect((await w.req('POST', `/v1/works/${id}/post`, u, { price: 8 })).json()).toMatchObject({ price: 8 });
  });
  it('a My-○○ full of 88 pinned works takes no more (PLAZA_FULL); unpinned ones just leave the view', async () => {
    const u = await w.user('p-full');
    const rows = Array.from({ length: 88 }, (_, i) => ({ id: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`, ownerId: u, kind: 'art', title: `pin${i}`, postedAt: new Date(w.clock().getTime() - 100 * HOUR), pinned: true, test: true }));
    await w.db.insert(works).values(rows);
    const id = (await makeArt(u, 'the 89th')).json().id;
    const r = await w.req('POST', `/v1/works/${id}/post`, u, {});
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('PLAZA_FULL');
    await w.db.update(works).set({ pinned: false }).where(eq(works.id, rows[0].id));
    expect((await w.req('POST', `/v1/works/${id}/post`, u, {})).statusCode).toBe(200);
  });
  it('GET /v1/me/works lists the author\'s own works by state, newest first, with a cursor', async () => {
    const u = await w.user('p-list');
    const a = (await makeArt(u, 'l-a')).json().id;
    w.advance(1000);
    const b = (await makeArt(u, 'l-b', { post: true })).json().id;
    w.advance(1000);
    const c = (await makeArt(u, 'l-c', { post: true })).json().id;
    await w.req('POST', `/v1/works/${c}/unpost`, u);
    const ids = async (s: string) => ((await w.req('GET', `/v1/me/works?state=${s}`, u)).json().items as { id: string }[]).map((x) => x.id);
    expect(await ids('private')).toEqual([a]);
    expect(await ids('posted')).toEqual([b]);
    expect(await ids('back')).toEqual([c]);
    expect(await ids('all')).toEqual([c, b, a]);
    const p1 = (await w.req('GET', '/v1/me/works?limit=2', u)).json();
    expect(p1.items).toHaveLength(2);
    expect(p1.nextCursor).toBe('2');
    expect((await w.req('GET', `/v1/me/works?limit=2&cursor=${p1.nextCursor}`, u)).json()).toMatchObject({ nextCursor: null });
  });
});

describe('a posted work shows up in the M1 read side (the planet comes from the kind)', () => {
  it('the author\'s plaza lists it flying and the work count grows after 88 h', async () => {
    const u = await w.user('r-plaza');
    const v = await w.user('r-plaza-v');
    await makeArt(u, 'r-1', { post: true });
    const t0 = w.clock().getTime();
    expect(((await w.req('GET', `/v1/plazas/${u}/jupiter/flying`, v)).json().items as { title: string }[]).map((x) => x.title)).toEqual(['r-1']);
    expect(((await w.req('GET', `/v1/plazas/${u}/mercury/flying`, v)).json().items as unknown[]).length).toBe(0);
    w.setNow(t0 + 90 * HOUR);
    expect((await w.req('GET', `/v1/plazas/${u}/jupiter`, v)).json().worksCount).toBe(1);
    w.setNow(t0);
  });
});
