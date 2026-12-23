import { afterAll, describe, expect, it } from 'vitest';
import { FACE_PHOTO_CONSENT_VERSION } from '@obolo/core-types';
import { faceConsents } from '../src/db/schema';
import { eq } from 'drizzle-orm';
import { FakeMediaBackend } from '../src/media/backend';
import { FakeFigureGenerator } from '../src/figure/fake';
import { parseMultipartPhoto } from '../src/figure/multipart';
import { sniffImage } from '../src/figure/service';
import { FigureError, type FigureGenerator, type FigureRequest, type FigureResult } from '../src/figure/types';
import { figureJobs, media, users } from '../src/db/schema';
import { makeWorld, testConfig, type World } from './setup';

const ALL_ON = { PROFILE_WRITE_ENABLED: 'true', FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true', FACE_FIGURE_ENABLED: 'true', FIGURE_TOTAL_CAP_YEN: '1000' };
const MARK = 'PHOTO-MARKER-0123456789'; // inside every test photo: it must never show up anywhere stored
const jpeg = (extra = 200) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]), Buffer.from(MARK), Buffer.alloc(extra, 7)]);
const worlds: World[] = [];
afterAll(async () => void (await Promise.all(worlds.map((x) => x.close()))));

const FACE = (o: Record<string, unknown> = {}) => ({
  displayName: 'みお', birth: { year: 2000, month: 5 }, memberColor: 'mint', robeStyle: 'whitish', avatar: { kind: 'face' },
  faceConsent: { version: '1', guardianPermissionChecked: false, photoConsent: { version: FACE_PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true } }, glassesId: 'round', glassesWear: 'eyes', earsId: 'dog', ...o,
});

async function setup(o: { cfg?: Record<string, string>; generator?: FigureGenerator | null; backend?: FakeMediaBackend } = {}) {
  const backend = o.backend ?? new FakeMediaBackend();
  const w = await makeWorld({ cfg: testConfig({ ...ALL_ON, ...(o.cfg ?? {}) }), backend, ...(o.generator !== undefined ? { generator: o.generator } : { generator: new FakeFigureGenerator() }), start: '2026-12-20T12:00:00Z' });
  worlds.push(w);
  const user = async (name: string, profile: Record<string, unknown> | null = FACE()) => {
    const id = await w.user(name);
    if (profile) expect((await w.send('PUT', '/v1/me/profile', id, profile)).statusCode).toBe(200);
    return id;
  };
  const post = (as: string, body: Buffer = jpeg(), headers: Record<string, string> = {}) =>
    w.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: body, headers: { 'x-dev-user': as, 'content-type': 'image/jpeg', ...headers } });
  return { w, backend, user, post };
}

describe('gates: nothing runs unless every flag is on and a generator is wired', () => {
  it.each([
    [{ FACE_FIGURE_ENABLED: 'false' }],
    [{ FACE_PHOTO_ENABLED: 'false' }],
    [{ LEGAL_GATE_L1_L12_PASSED: 'false' }],
  ] as [Record<string, string>][])('flags %j -> 403 FEATURE_DISABLED on POST and GET, no job, no generator call', async (f) => {
    const gen = new FakeFigureGenerator();
    const { w, user, post } = await setup({ cfg: f, generator: gen });
    const u = await user('gated', null);
    const r = await post(u);
    expect(r.statusCode).toBe(403);
    expect(r.json().code).toBe('FEATURE_DISABLED');
    expect((await w.get('/v1/me/profile/face-photo', u)).statusCode).toBe(403);
    expect(gen.calls).toBe(0);
    expect(await w.db.select().from(figureJobs)).toHaveLength(0);
  });
  it('no generator wired (e.g. the real key is missing) -> 403 even with every flag on; no login -> 401', async () => {
    const { w, user, post } = await setup({ generator: null });
    const u = await user('nogen', null);
    expect((await post(u)).statusCode).toBe(403);
    expect((await w.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: jpeg(), headers: { 'content-type': 'image/jpeg' } })).statusCode).toBe(401);
  });
  it('config: the fake generator is refused in the real environment; the real one needs its key and robe reference', async () => {
    const base = { CORE_ENV: 'real', DATABASE_URL: 'x', OLD_API_URL: 'http://old.test', FACE_FIGURE_ENABLED: 'true' };
    const { loadConfig } = await import('../src/config');
    expect(() => loadConfig({ ...base, FIGURE_GENERATOR: 'fake' })).toThrow(/only allowed when CORE_ENV=test/);
    expect(() => loadConfig({ ...base, FIGURE_GENERATOR: 'runware' })).toThrow(/RUNWARE_API_KEY/);
    const real = { ...base, FIGURE_GENERATOR: 'runware', RUNWARE_API_KEY: 'k'.repeat(12), FIGURE_ROBE_REF_PATH: '/x.webp' };
    expect(() => loadConfig(real)).toThrow(/R2_/); // generated figures are stored in the core's bucket: no storage settings, no real generator
    expect(loadConfig({ ...real, R2_ACCOUNT_ID: 'a', R2_BUCKET: 'obolo-core-test-media', R2_ACCESS_KEY_ID: 'i', R2_SECRET_ACCESS_KEY: 's', MEDIA_PUBLIC_BASE: 'https://media.example' }).FIGURE_GENERATOR).toBe('runware');
    expect(loadConfig({ CORE_ENV: 'test', DATABASE_URL: 'x' }).FACE_FIGURE_ENABLED).toBe(false); // off by default
  });
});

describe('photo consent (owner-supplied card, both boxes, current text version)', () => {
  const consent = (o: Record<string, unknown> = {}) => ({ version: FACE_PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true, ...o });
  const withConsent = (pc: unknown) => FACE({ faceConsent: { version: '1', guardianPermissionChecked: false, ...(pc ? { photoConsent: pc } : {}) } });

  it('no consent record at all -> 403 FORBIDDEN photo_consent_required, before anything is received; no job, no generator call', async () => {
    const gen = new FakeFigureGenerator();
    const { w, user, post } = await setup({ generator: gen });
    const me = await user('noconsent', withConsent(null)); // a face profile saved the old way (no photo consent)
    const r = await post(me);
    expect(r.statusCode).toBe(403);
    expect(r.json()).toMatchObject({ code: 'FORBIDDEN', details: { field: 'faceConsent', reason: 'photo_consent_required' } });
    expect(gen.calls).toBe(0);
    expect(await w.db.select().from(figureJobs)).toHaveLength(0);
  });
  it('both boxes are required: one box missing is refused when the profile is saved (400), nothing is recorded', async () => {
    const { w, user } = await setup();
    const me = await user('onebox', null);
    for (const pc of [consent({ adultConfirmed: false }), consent({ ownFaceConfirmed: false })]) {
      const r = await w.send('PUT', '/v1/me/profile', me, withConsent(pc));
      expect(r.statusCode).toBe(400);
      expect(r.json().details).toEqual({ field: 'faceConsent', reason: 'consent_incomplete' });
    }
    expect(await w.db.select().from(faceConsents)).toHaveLength(0);
  });
  it('an unknown text version is refused when saved; an old recorded version is refused by the photo route and asked again', async () => {
    const { w, user, post } = await setup();
    const me = await user('oldver', null);
    expect((await w.send('PUT', '/v1/me/profile', me, withConsent(consent({ version: 'face-2020-01-v0' })))).json().details).toEqual({ field: 'faceConsent', reason: 'consent_version_unknown' });
    // a record of an earlier text (as if the text was changed later): the route refuses, the profile DTO says "not current"
    expect((await w.send('PUT', '/v1/me/profile', me, withConsent(consent()))).statusCode).toBe(200);
    await w.db.update(faceConsents).set({ photoConsentVersion: 'face-2026-11-v0' });
    const r = await post(me);
    expect(r.statusCode).toBe(403);
    expect(r.json().details).toEqual({ field: 'faceConsent', reason: 'photo_consent_outdated' });
    expect((await w.get('/v1/me/profile', me)).json().faceConsent.photoConsent).toMatchObject({ version: 'face-2026-11-v0', current: false });
    // v1 (the earlier wording) is outdated as well
    await w.db.update(faceConsents).set({ photoConsentVersion: 'face-2026-12-v1' });
    expect((await post(me)).json().details).toEqual({ field: 'faceConsent', reason: 'photo_consent_outdated' });
    // accepting the current text again opens it
    expect((await w.send('PUT', '/v1/me/profile', me, withConsent(consent()))).json().faceConsent.photoConsent).toMatchObject({ version: FACE_PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true, current: true });
    expect((await post(me)).statusCode).toBe(202);
    await w.app.figureIdle();
  });
  it('the record is append-only, holds the version + both boxes + time and NO photo data; a later PUT without the card keeps the consent', async () => {
    const { w, user, post } = await setup();
    const me = await user('record', null);
    await w.send('PUT', '/v1/me/profile', me, withConsent(consent()));
    await w.send('PUT', '/v1/me/profile', me, withConsent(null)); // the final PUT of the screen may omit it
    const rows = await w.db.select().from(faceConsents);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ photoConsentVersion: FACE_PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true });
    expect(Object.keys(rows[0]).sort()).toEqual(['acceptedAt', 'adultConfirmed', 'consentVersion', 'createdAt', 'guardianConsent', 'guardianPermission', 'id', 'ownFaceConfirmed', 'photoConsentVersion', 'test', 'userId']);
    expect((await post(me)).statusCode).toBe(202);
    await w.app.figureIdle();
    expect(JSON.stringify(await w.db.select().from(faceConsents))).not.toContain(MARK);
  });
  it('adult only: under 18 cannot record the card (403) and so can never send a photo', async () => {
    const { w, user } = await setup();
    const teen = await user('teen2', null);
    const r = await w.send('PUT', '/v1/me/profile', teen, FACE({ birth: { year: 2009, month: 5 }, faceConsent: { version: '1', guardianPermissionChecked: true, photoConsent: consent() } }));
    expect(r.statusCode).toBe(403);
    expect(r.json().details).toEqual({ field: 'faceConsent', reason: 'adult_only' });
  });
  it('the photo route is closed to a request whose consent is missing even when the flags are open: the body is never read (a huge body is not received)', async () => {
    const { user, post } = await setup({ cfg: { FIGURE_MAX_PHOTO_BYTES: '20000' } });
    const me = await user('nobody', withConsent(null));
    const r = await post(me, jpeg(5_000_000));
    expect(r.statusCode).toBe(403); // not 413: the refusal comes before the body limit
  });
});

describe('CORS: a browser may send the idempotency key with the photo (the preflight must allow it)', () => {
  it('the preflight lists idempotency-key', async () => {
    const { w } = await setup();
    const pre = await w.app.inject({ method: 'OPTIONS', url: '/v1/me/profile/face-photo', headers: { origin: 'http://localhost:3851', 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type,idempotency-key' } });
    expect(pre.statusCode).toBe(204);
    expect(pre.headers['access-control-allow-headers']).toContain('idempotency-key');
  });
});

describe('the happy path: photo -> job -> finished figure only', () => {
  it('generates, stores ONLY the two figure files, discards the photo, and shows the figure in every DTO', async () => {
    let seen: Buffer | null = null;
    const gen = new (class extends FakeFigureGenerator { async generate(req: FigureRequest, o?: { signal?: AbortSignal }) { seen = req.photo; expect(req.earsId).toBe('dog'); expect(req.glassesId).toBe('round'); return super.generate(req, o); } })({ delayMs: 20, yen: 5.2 });
    const { w, backend, user, post } = await setup({ generator: gen });
    const me = await user('me');
    const friend = await user('friend', FACE({ displayName: 'とも' }));
    await w.friends(me, friend);
    const r = await post(me);
    expect(r.statusCode).toBe(202);
    expect(r.json()).toMatchObject({ state: 'generating', figureUrl: null, remainingToday: 2 });
    expect((await w.get('/v1/me/profile/face-photo', me)).json().state).toBe('generating');
    await w.app.figureIdle();
    const s = (await w.get('/v1/me/profile/face-photo', me)).json();
    expect(s).toMatchObject({ state: 'ready', figureVersion: 1, errorCode: null });
    expect(s.figureUrl).toMatch(/^https:\/\/media\.test\/h\/[0-9a-f]{2}\/.+\/1\/fig\.webp$/);
    expect(s.figureThumbUrl).toMatch(/\/1\/figt\.webp$/);
    // the photo: dropped (the buffer the generator got is overwritten) and nowhere in what was stored
    expect(seen).not.toBeNull();
    expect(seen!.every((b) => b === 0)).toBe(true);
    const dump = JSON.stringify([await w.db.select().from(figureJobs), await w.db.select().from(media), await w.db.select().from(users)]);
    expect(dump).not.toContain(MARK);
    expect([...backend.written.keys()].map((k) => k.split('/').pop()).sort()).toEqual(['fig.webp', 'figt.webp']);
    expect(backend.written.size).toBe(2);
    for (const { bytes, mime } of backend.written.values()) { expect(mime).toBe('image/webp'); expect(bytes.includes(Buffer.from(MARK))).toBe(false); }
    // the job row: state, cost, counters, never the photo
    const [job] = await w.db.select().from(figureJobs);
    expect(job).toMatchObject({ state: 'ready', attempts: 1, costCents: 520, route: 'fake', version: 1, earsId: 'dog' });
    // DTOs: own profile, public profile (a friend), the ring, chat members
    expect((await w.get('/v1/me/profile', me)).json()).toMatchObject({ figureUrl: s.figureUrl, figureThumbUrl: s.figureThumbUrl, figureVersion: 1 });
    expect((await w.get(`/v1/users/${me}/profile`, friend)).json()).toMatchObject({ figureUrl: s.figureUrl, figureVersion: 1 });
    const ring = (await w.get('/v1/me/moon/friends', friend)).json();
    expect(ring.items.find((i: { userId: string }) => i.userId === me)).toMatchObject({ figureUrl: s.figureUrl, figureThumbUrl: s.figureThumbUrl, figureVersion: 1 });
    expect(ring.items.find((i: { userId: string }) => i.userId === me)).toHaveProperty('earsId', 'dog'); // the look fields are still there
    const dm = await w.send('POST', '/v1/threads/dm', friend, { friendId: me });
    expect(dm.statusCode).toBe(200);
    expect(JSON.stringify(dm.json().members)).toContain(s.figureUrl); // chat members
    expect(JSON.stringify((await w.get('/v1/me/threads', friend)).json())).toContain(s.figureUrl);
    // someone without a figure has the fields as null (nullable, backward compatible)
    expect((await w.get('/v1/me/moon/friends', me)).json().items.find((i: { userId: string }) => i.userId === friend)).toMatchObject({ figureUrl: null, figureThumbUrl: null, figureVersion: null });
  });

  it('a second generation replaces the first: version 2, the old files are removed, the old media rows are deleted', async () => {
    const { w, backend, user, post } = await setup();
    const me = await user('me2');
    expect((await post(me)).statusCode).toBe(202);
    await w.app.figureIdle();
    const first = [...backend.written.keys()];
    expect((await post(me)).statusCode).toBe(202);
    await w.app.figureIdle();
    expect((await w.get('/v1/me/profile', me)).json().figureVersion).toBe(2);
    expect(backend.removed.sort()).toEqual(first.sort());
    const [row] = await w.db.select().from(users).where(eq(users.id, me));
    expect(row.figureKey).toMatch(/\/2\/fig\.webp$/);
    const states = (await w.db.select().from(media).where(eq(media.ownerId, me))).map((m) => `${m.storageKey.split('/').slice(-2).join('/')}:${m.state}`).sort();
    expect(states).toEqual(['1/fig.webp:deleted', '1/figt.webp:deleted', '2/fig.webp:ready', '2/figt.webp:ready']);
  });
});

describe('failures: one retry for a provider failure, the photo is dropped either way', () => {
  it('a provider failure is retried once; failing twice = failed with a stable code, no figure, photo zeroed', async () => {
    let seen: Buffer | null = null;
    const gen = new (class extends FakeFigureGenerator { async generate(req: FigureRequest, o?: { signal?: AbortSignal }) { seen = req.photo; return super.generate(req, o); } })({ fail: true });
    const { w, user, post } = await setup({ generator: gen });
    const me = await user('failer');
    expect((await post(me)).statusCode).toBe(202);
    await w.app.figureIdle();
    expect(gen.calls).toBe(2);
    expect((await w.get('/v1/me/profile/face-photo', me)).json()).toMatchObject({ state: 'failed', errorCode: 'upstream', figureUrl: null });
    expect(seen!.every((b) => b === 0)).toBe(true);
    expect((await w.get('/v1/me/profile', me)).json().figureUrl).toBeNull();
  });
  it('the first call fails, the retry works -> ready with 2 attempts', async () => {
    const gen = new FakeFigureGenerator({ fail: 1 });
    const { w, user, post } = await setup({ generator: gen });
    const me = await user('retry-ok');
    await post(me);
    await w.app.figureIdle();
    expect((await w.get('/v1/me/profile/face-photo', me)).json().state).toBe('ready');
    expect((await w.db.select().from(figureJobs))[0].attempts).toBe(2);
  });
  it('a quality failure is not retried by the service (the adapter already re-rolled once)', async () => {
    const gen = new FakeFigureGenerator({ fail: true, failCode: 'quality' });
    const { w, user, post } = await setup({ generator: gen });
    const me = await user('quality');
    await post(me);
    await w.app.figureIdle();
    expect(gen.calls).toBe(1);
    expect((await w.get('/v1/me/profile/face-photo', me)).json()).toMatchObject({ state: 'failed', errorCode: 'quality' });
  });
  it('an error that paid money before failing is counted; the per-person cap stops the retry', async () => {
    let calls = 0;
    const gen: FigureGenerator = { name: 't', async generate() { calls++; const e = new FigureError('upstream', 'x'); e.spentYen = 8; throw e; } };
    const { w, user, post } = await setup({ generator: gen, cfg: { FIGURE_USER_CAP_YEN: '12' } });
    const me = await user('capped');
    await post(me);
    await w.app.figureIdle();
    expect(calls).toBe(1); // 8 + 6 > 12: no retry
    expect((await w.db.select().from(figureJobs))[0].costCents).toBe(800);
  });
  it('a job that lost its worker is reported failed (timeout) once its deadline has passed', async () => {
    const { w, user } = await setup();
    const me = await user('stale');
    await w.db.insert(figureJobs).values({ id: '0192b6e0-0000-7000-8000-000000000001', userId: me, state: 'generating', earsId: 'dog', test: true, createdAt: new Date(w.clock().getTime() - 10 * 60_000) });
    expect((await w.get('/v1/me/profile/face-photo', me)).json()).toMatchObject({ state: 'failed', errorCode: 'timeout' });
  });
});

describe('who may start one, and the limits', () => {
  it('needs consent first, then a saved adult face profile with ears; under 18 is refused (out of scope)', async () => {
    const { w, user, post } = await setup();
    const none = await user('no-profile', null);
    expect((await post(none)).json().details).toEqual({ field: 'faceConsent', reason: 'photo_consent_required' });
    // consent recorded, then the member switched to an animal avatar: no face profile any more
    const animal = await user('animal-avatar');
    expect((await w.send('PUT', '/v1/me/profile', animal, { displayName: 'a', memberColor: 'mint', robeStyle: 'whitish', avatar: { kind: 'animal', id: 'fox' } })).statusCode).toBe(200);
    const r1 = await post(animal);
    expect(r1.statusCode).toBe(409);
    expect(r1.json().details).toEqual({ field: 'profile', reason: 'face_profile_required' });
    // under 18 can never record the card (the PUT refuses it), so the photo route refuses them at the consent gate
    const teen = await user('teen', FACE({ birth: { year: 2009, month: 5 }, faceConsent: { version: '1', guardianPermissionChecked: true } }));
    expect((await post(teen)).statusCode).toBe(403);
    expect(await w.db.select().from(figureJobs)).toHaveLength(0);
  });
  it('size and type: empty, not an image, too large -> 400 with a reason; bytes are judged by their first bytes, not the header', async () => {
    const { w, user, post } = await setup({ cfg: { FIGURE_MAX_PHOTO_BYTES: '20000' } });
    const me = await user('sizes');
    expect((await post(me, Buffer.alloc(0))).statusCode).toBe(400);
    const txt = await post(me, Buffer.from('hello world, this is not a picture at all'));
    expect(txt.statusCode).toBe(400);
    expect(txt.json().details).toEqual({ field: 'photo', reason: 'bad_type' });
    const big = await post(me, jpeg(30_000));
    expect(big.statusCode).toBeGreaterThanOrEqual(400);
    expect(big.statusCode).toBeLessThan(500);
    expect((await post(me, jpeg(), { 'content-type': 'application/octet-stream' })).statusCode).toBe(202); // the type header is not trusted: the bytes are
    await w.app.figureIdle();
    expect(sniffImage(jpeg())).toBe('jpeg');
    expect(sniffImage(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]))).toBe('png');
    expect(sniffImage(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(10)]))).toBe('webp');
    expect(sniffImage(Buffer.from('GIF89a...........'))).toBeNull();
  });
  it('multipart/form-data with a `photo` part works', async () => {
    const { w, user } = await setup();
    const me = await user('multi');
    const b = '----obolo';
    const body = Buffer.concat([Buffer.from(`--${b}\r\ncontent-disposition: form-data; name="x"\r\n\r\nhi\r\n--${b}\r\ncontent-disposition: form-data; name="photo"; filename="a.jpg"\r\ncontent-type: image/jpeg\r\n\r\n`), jpeg(), Buffer.from(`\r\n--${b}--\r\n`)]);
    const r = await w.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: body, headers: { 'x-dev-user': me, 'content-type': `multipart/form-data; boundary=${b}` } });
    expect(r.statusCode).toBe(202);
    await w.app.figureIdle();
    expect((await w.get('/v1/me/profile/face-photo', me)).json().state).toBe('ready');
    expect(parseMultipartPhoto(Buffer.from('nothing'), 'multipart/form-data; boundary=zz')).toBeNull();
  });
  it('3 generations a day per member (failed ones count); the 4th is 429 daily_limit; the window is rolling 24 hours', async () => {
    const gen = new FakeFigureGenerator({ fail: 2, failCode: 'quality' });
    const { w, user, post } = await setup({ generator: gen });
    const me = await user('daily');
    for (let i = 0; i < 3; i++) { expect((await post(me)).statusCode).toBe(202); await w.app.figureIdle(); }
    expect((await w.get('/v1/me/profile/face-photo', me)).json().remainingToday).toBe(0);
    const r = await post(me);
    expect(r.statusCode).toBe(429);
    expect(r.json()).toMatchObject({ code: 'RATE_LIMITED', details: { field: 'job', reason: 'daily_limit' } });
    expect(gen.calls).toBe(3);
    w.advance(24 * 3600_000 + 1000);
    expect((await post(me)).statusCode).toBe(202);
    await w.app.figureIdle();
  });
  it('one job at a time per member (409 job_running); another member is not blocked', async () => {
    const gen = new FakeFigureGenerator({ delayMs: 150 });
    const { w, user, post } = await setup({ generator: gen });
    const a = await user('busy-a');
    const b = await user('busy-b');
    expect((await post(a)).statusCode).toBe(202);
    const second = await post(a);
    expect(second.statusCode).toBe(409);
    expect(second.json().details).toEqual({ field: 'job', reason: 'job_running' });
    expect((await post(b)).statusCode).toBe(202);
    await w.app.figureIdle();
    expect(gen.calls).toBe(2);
  });
  it('idempotency: the same Idempotency-Key never starts (or pays for) a second generation', async () => {
    const gen = new FakeFigureGenerator();
    const { w, user, post } = await setup({ generator: gen });
    const me = await user('idem');
    const a = await post(me, jpeg(), { 'idempotency-key': 'key-aaaaaaaa-1' });
    expect(a.statusCode).toBe(202);
    await w.app.figureIdle();
    const b = await post(me, jpeg(), { 'idempotency-key': 'key-aaaaaaaa-1' });
    expect(b.statusCode).toBe(200);
    expect(b.json()).toMatchObject({ state: 'ready' });
    expect(gen.calls).toBe(1);
    expect(await w.db.select().from(figureJobs)).toHaveLength(1);
  });
  it('the total cost cap: 0 yen allowed = nothing runs; a small cap stops generation once the jobs have cost that much', async () => {
    const closed = await setup({ cfg: { FIGURE_TOTAL_CAP_YEN: '0' } });
    const a = await closed.user('cap0');
    const r = await closed.post(a);
    expect(r.statusCode).toBe(429);
    expect(r.json().details).toEqual({ field: 'job', reason: 'budget_exhausted' });
    const gen = new FakeFigureGenerator({ yen: 9 });
    const { w, user, post } = await setup({ cfg: { FIGURE_TOTAL_CAP_YEN: '20' }, generator: gen });
    const x = await user('cap-x');
    const y = await user('cap-y');
    expect((await post(x)).statusCode).toBe(202);
    await w.app.figureIdle();
    expect((await post(y)).statusCode).toBe(429); // 9 spent + 12 possible > 20
    expect(gen.calls).toBe(1);
  });
});

/** a generator that reads the photo only AFTER a delay, like the real one (sharp decodes later): it records the photo's head then */
class LateReader implements FigureGenerator {
  readonly name = 'late';
  seen: string[] = [];
  fail = 0;
  async generate(req: FigureRequest): Promise<FigureResult> {
    await new Promise((r) => setTimeout(r, 20));
    this.seen.push(req.photo.subarray(0, 3).toString('hex'));
    if (this.fail > 0) { this.fail--; throw new FigureError('bad_photo', 'x', false); }
    const fake = await new FakeFigureGenerator().generate(req);
    return fake;
  }
}

describe('the photo buffer stays intact until the background job has read it (production bug: zeroed 17 ms after the 202)', () => {
  it('raw image/jpeg body', async () => {
    const gen = new LateReader();
    const { w, user, post } = await setup({ generator: gen });
    const me = await user('late-raw');
    const b = jpeg();
    const r = await post(me, b);
    expect(r.statusCode).toBe(202);
    await w.app.figureIdle();
    expect(gen.seen).toEqual(['ffd8ff']);
    expect((await w.db.select().from(figureJobs))[0]?.state).toBe('ready');
  });
  it('multipart/form-data body', async () => {
    const gen = new LateReader();
    const { w, user } = await setup({ generator: gen });
    const me = await user('late-mp');
    const body = Buffer.concat([Buffer.from('--BND\r\nContent-Disposition: form-data; name="photo"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'), jpeg(), Buffer.from('\r\n--BND--\r\n')]);
    const r = await w.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: body, headers: { 'x-dev-user': me, 'content-type': 'multipart/form-data; boundary=BND' } });
    expect(r.statusCode).toBe(202);
    await w.app.figureIdle();
    expect(gen.seen).toEqual(['ffd8ff']);
    expect((await w.db.select().from(figureJobs))[0]?.state).toBe('ready');
  });
  it('a retry with the SAME Idempotency-Key after a failed job starts a new job (a failed job never answers as "the same")', async () => {
    const gen = new LateReader();
    gen.fail = 1;
    const { w, user, post } = await setup({ generator: gen });
    const me = await user('retry-failed');
    expect((await post(me, jpeg(), { 'idempotency-key': 'key-retry-0001' })).statusCode).toBe(202);
    await w.app.figureIdle();
    expect((await w.db.select().from(figureJobs))[0]?.state).toBe('failed');
    const again = await post(me, jpeg(), { 'idempotency-key': 'key-retry-0001' });
    expect(again.statusCode).toBe(202);
    await w.app.figureIdle();
    expect(await w.db.select().from(figureJobs)).toHaveLength(2);
    expect(gen.seen).toEqual(['ffd8ff', 'ffd8ff']);
  });
});
