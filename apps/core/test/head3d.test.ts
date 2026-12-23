import { afterAll, describe, expect, it } from 'vitest';
import { ChatMember, FACE_PHOTO_CONSENT_VERSION, RingDto } from '@obolo/core-types';
import { chatKit } from './chatKit';
import { eq } from 'drizzle-orm';
import { FakeMediaBackend } from '../src/media/backend';
import { FakeFigureGenerator } from '../src/figure/fake';
import { FakeHead3dDeriver, FakeHead3dModeller } from '../src/head3d/fake';
import { Head3dError } from '../src/head3d/types';
import { head3dJobs, headAssets, media, users } from '../src/db/schema';
import { makeWorld, testConfig, type World } from './setup';
import { loadConfig } from '../src/config';

const ALL_ON = { PROFILE_WRITE_ENABLED: 'true', FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true', FACE_FIGURE_ENABLED: 'true', FIGURE_TOTAL_CAP_YEN: '1000', HEAD3D_ENABLED: 'true', HEAD3D_TOTAL_CAP_YEN: '2000' };
const MARK = 'PHOTO-MARKER-0123456789'; // inside every test photo: it must never show up anywhere stored
const jpeg = (extra = 200) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]), Buffer.from(MARK), Buffer.alloc(extra, 7)]);
const worlds: World[] = [];
afterAll(async () => void (await Promise.all(worlds.map((x) => x.close()))));

const FACE = (o: Record<string, unknown> = {}) => ({
  displayName: 'みお', birth: { year: 2000, month: 5 }, memberColor: 'mint', robeStyle: 'whitish', avatar: { kind: 'face' },
  faceConsent: { version: '1', guardianPermissionChecked: false, photoConsent: { version: FACE_PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true } }, glassesId: 'round', glassesWear: 'eyes', earsId: 'dog', ...o,
});

async function setup(o: { cfg?: Record<string, string>; modeller?: FakeHead3dModeller | null; deriver?: FakeHead3dDeriver | null; backend?: FakeMediaBackend; ops?: unknown } = {}) {
  const backend = o.backend ?? new FakeMediaBackend();
  const modeller = o.modeller === undefined ? new FakeHead3dModeller() : o.modeller;
  const deriver = o.deriver === undefined ? new FakeHead3dDeriver() : o.deriver;
  const cfg = testConfig({ ...ALL_ON, ...(o.cfg ?? {}) });
  const w = await makeWorld({ cfg, backend, generator: new FakeFigureGenerator(), head3d: { head3dModeller: modeller, head3dDeriver: deriver, ...(o.ops ? { head3dOps: o.ops as never } : {}) }, start: '2026-12-22T12:00:00Z' });
  worlds.push(w);
  const user = async (name: string, profile: Record<string, unknown> | null = FACE()) => {
    const id = await w.user(name);
    if (profile) expect((await w.send('PUT', '/v1/me/profile', id, profile)).statusCode).toBe(200);
    return id;
  };
  const photo = (as: string, headers: Record<string, string> = {}) => w.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: jpeg(), headers: { 'x-dev-user': as, 'content-type': 'image/jpeg', ...headers } });
  const idle = async () => { await w.app.figureIdle(); await w.app.head3dIdle(); };
  /** photo -> figure -> (the figure job starts the head by itself) -> everything settled */
  const make = async (as: string) => { expect((await photo(as)).statusCode).toBe(202); await idle(); };
  const head = (as: string) => w.get('/v1/me/profile/head3d', as);
  const start = (as: string, headers: Record<string, string> = {}) => w.app.inject({ method: 'POST', url: '/v1/me/profile/head3d', headers: { 'x-dev-user': as, ...headers } });
  return { w, cfg, backend, modeller, deriver, user, photo, make, head, start, idle };
}

describe('gates: nothing runs unless the figure flags AND the head flag are on and both adapters are wired', () => {
  it.each([
    [{ HEAD3D_ENABLED: 'false' }],
    [{ FACE_FIGURE_ENABLED: 'false' }],
    [{ FACE_PHOTO_ENABLED: 'false' }],
    [{ LEGAL_GATE_L1_L12_PASSED: 'false' }],
  ] as [Record<string, string>][])('flags %j -> 403 FEATURE_DISABLED on GET and POST, no job, no model call', async (f) => {
    const { w, user, head, start, modeller } = await setup({ cfg: f });
    const u = await user('gated', null);
    expect((await head(u)).statusCode).toBe(403);
    const r = await start(u);
    expect(r.statusCode).toBe(403);
    expect(r.json().code).toBe('FEATURE_DISABLED');
    expect(modeller!.calls).toBe(0);
    expect(await w.db.select().from(head3dJobs)).toHaveLength(0);
  });
  it('no modeller / no deriver wired -> 403 even with every flag on; no login -> 401', async () => {
    for (const x of [{ modeller: null }, { deriver: null }] as const) {
      const { w, user, head } = await setup(x);
      expect((await head(await user('nowire', null))).statusCode).toBe(403);
      expect((await w.app.inject({ method: 'GET', url: '/v1/me/profile/head3d' })).statusCode).toBe(401);
    }
  });
  it('the figure job still works with the head closed (the head never blocks the figure)', async () => {
    const { w, user, make, modeller } = await setup({ cfg: { HEAD3D_ENABLED: 'false' } });
    const u = await user('figonly');
    await make(u);
    expect((await w.get('/v1/me/profile', u)).json().figureUrl).toContain('/fig.webp');
    expect(modeller!.calls).toBe(0);
  });
  it('config: the fake adapters are refused in the real environment; the real one needs its key and storage; off by default', () => {
    const base = { CORE_ENV: 'real', DATABASE_URL: 'x', OLD_API_URL: 'http://old.test', HEAD3D_ENABLED: 'true' };
    expect(() => loadConfig({ ...base, HEAD3D_GENERATOR: 'fake' })).toThrow(/only allowed when CORE_ENV=test/);
    expect(() => loadConfig({ ...base, HEAD3D_GENERATOR: 'runware' })).toThrow(/RUNWARE_API_KEY/);
    expect(() => loadConfig({ ...base, HEAD3D_GENERATOR: 'runware', RUNWARE_API_KEY: 'k'.repeat(12) })).toThrow(/R2_/);
    expect(loadConfig({ ...base, HEAD3D_GENERATOR: 'runware', RUNWARE_API_KEY: 'k'.repeat(12), R2_ACCOUNT_ID: 'a', R2_BUCKET: 'bkt-test', R2_ACCESS_KEY_ID: 'i', R2_SECRET_ACCESS_KEY: 's', MEDIA_PUBLIC_BASE: 'https://media.example' }).HEAD3D_TOTAL_CAP_YEN).toBe(0);
    expect(loadConfig({ CORE_ENV: 'test', DATABASE_URL: 'x' }).HEAD3D_ENABLED).toBe(false);
    expect(() => loadConfig({ CORE_ENV: 'real', DATABASE_URL: 'x', OLD_API_URL: 'http://old.test', HEAD3D_FAKE_FAIL: 'true' })).toThrow(/fake-head switches/);
  });
});

describe('the whole path: photo -> figure -> head, finished files only', () => {
  it('the figure job starts the head by itself; ready: tiers stored, media + head_assets rows, user pointed at them', async () => {
    const { w, backend, user, make, head, modeller, deriver } = await setup();
    const u = await user('mio');
    await make(u);
    const st = (await head(u)).json();
    expect(st).toMatchObject({ state: 'ready', errorCode: null });
    expect(st.head3d).toMatchObject({ state: 'ready', version: 1, fit: { s: 1.1, dy: -0.03, dx: 0, yaw: 0 }, colours: { skin: '#c68a62', hair: '#2a1d16' } });
    expect(Object.keys(st.head3d.urls).sort()).toEqual(['m', 'r', 's']); // no image library in this world: no card
    expect(st.head3d.urls.m).toBe(`https://media.test/h3/${u.slice(0, 2)}/${u}/1/m.glb`);
    expect(modeller!.calls).toBe(1);
    expect(deriver!.calls).toBe(1);
    const keys = [...backend.written.keys()].filter((k) => k.startsWith('h3/')).sort();
    expect(keys.map((k) => k.split('/').pop())).toEqual(['m.glb', 'r.glb', 's.glb']);
    expect(backend.written.get(keys[0])!.mime).toBe('model/gltf-binary');
    const ha = await w.db.select().from(headAssets).where(eq(headAssets.userId, u));
    expect(ha.filter((r) => ['R', 'M', 'S'].includes(r.tier)).map((r) => r.tier).sort()).toEqual(['M', 'R', 'S']);
    expect(ha.find((r) => r.tier === 'M')!.fit).toMatchObject({ s: 1.1, dy: -0.03, dx: 0, yaw: 0 });
    const [row] = await w.db.select().from(users).where(eq(users.id, u));
    expect(row).toMatchObject({ head3dVersion: 1, currentHeadVersion: 1 });
    const [job] = await w.db.select().from(head3dJobs);
    expect(job).toMatchObject({ state: 'ready', attempts: 1, version: 1, route: 'fake', figureVersion: 1 });
    // the older GET /v1/users/:id/head serves the same files
    const old = (await w.get(`/v1/users/${u}/head`, u)).json();
    expect(old.status).toBe('ready');
    expect(old.tiers.M.url).toBe(st.head3d.urls.m);
  });

  it('DTOs: own profile, a friend\'s public profile, the friend ring and chat members all carry head3d (nullable, backward compatible)', async () => {
    const { w, user, make } = await setup();
    const a = await user('ann'), b = await user('ben');
    await w.friends(a, b);
    await make(a);
    const mine = (await w.get('/v1/me/profile', a)).json();
    expect(mine.head3d).toMatchObject({ state: 'ready', version: 1 });
    expect((await w.get(`/v1/users/${a}/profile`, b)).json().head3d).toMatchObject({ state: 'ready', version: 1, fit: { s: 1.1 } });
    // ben has no head: the field is null, never missing in a way that breaks a client
    expect((await w.get('/v1/me/profile', b)).json().head3d ?? null).toBeNull();
    const ring = RingDto.parse((await w.get('/v1/me/moon/friends', b)).json());
    expect(ring.items.find((x) => x.userId === a)!.head3d).toMatchObject({ state: 'ready', version: 1, fit: { s: 1.1, dy: -0.03, dx: 0, yaw: 0 } });
    const t = await chatKit(w).dm(b, a);
    const th = (await w.get(`/v1/threads/${t}`, b)).json();
    expect(ChatMember.parse(th.members.find((x: { userId: string }) => x.userId === a)).head3d).toMatchObject({ state: 'ready', version: 1 });
    expect(th.members.find((x: { userId: string }) => x.userId === b).head3d ?? null).toBeNull();
  });

  it('no photo is ever stored: not in any object, any row, any log; the head job only ever saw the finished figure', async () => {
    const { w, backend, user, make, modeller } = await setup();
    const u = await user('priv');
    await make(u);
    for (const [k, v] of backend.written) expect(v.bytes.includes(Buffer.from(MARK)), `object ${k}`).toBe(false);
    for (const t of Object.values((await import('../src/db/schema')).allTables)) {
      const rows = await w.db.select().from(t as never);
      expect(JSON.stringify(rows)).not.toContain(MARK);
    }
    // what the modeller got is the figure picture (fake figure = tiny webp), never the 200+ byte photo
    expect(modeller!.figureSizes).toHaveLength(1);
    expect(modeller!.figureSizes[0]).toBeLessThan(100);
  });

  it('a new figure makes a new head: version 2, the old files are removed and marked deleted', async () => {
    const { w, backend, user, make, head } = await setup();
    const u = await user('again');
    await make(u);
    const v1 = (await head(u)).json().head3d.urls;
    w.advance(60_000);
    await make(u);
    const st = (await head(u)).json();
    expect(st.head3d.version).toBe(2);
    expect(st.head3d.urls.m).not.toBe(v1.m);
    const key1 = v1.m.replace('https://media.test/', '');
    expect(backend.removed).toContain(key1);
    const gone = await w.db.select().from(media).where(eq(media.storageKey, key1));
    expect(gone[0].state).toBe('deleted');
  });
});

describe('the job: one running per member, idempotency, limits, retry, caps, kill switch', () => {
  it('state machine: queued -> running -> ready; a second start while one runs is refused (409), also by the database', async () => {
    const { w, user, photo, head, start, idle } = await setup({ cfg: { HEAD3D_FAKE_DELAY_MS: '0' }, modeller: new FakeHead3dModeller({ delayMs: 80 }) });
    const u = await user('one');
    expect((await photo(u)).statusCode).toBe(202);
    await w.app.figureIdle();
    const mid = (await head(u)).json();
    expect(['queued', 'running']).toContain(mid.state);
    const r = await start(u);
    expect(r.statusCode).toBe(409);
    expect(r.json().details).toEqual({ field: 'job', reason: 'job_running' });
    await expect(w.db.insert(head3dJobs).values({ id: '00000000-0000-4000-8000-000000000001', userId: u, state: 'queued', earsId: 'dog', test: true })).rejects.toThrow();
    await idle();
    expect((await head(u)).json().state).toBe('ready');
  });

  it('idempotency: the same key does not start (or pay for) a second job', async () => {
    const { w, user, make, start, idle, modeller } = await setup();
    const u = await user('idem');
    await make(u);
    w.advance(1000);
    const a = await start(u, { 'idempotency-key': 'key-aaaaaaaa' });
    expect(a.statusCode).toBe(202);
    const b = await start(u, { 'idempotency-key': 'key-aaaaaaaa' });
    expect(b.statusCode).toBe(200);
    await idle();
    expect(modeller!.calls).toBe(2); // the chained one + one explicit start
    expect(await w.db.select().from(head3dJobs)).toHaveLength(2);
  });

  it('daily limit per member (failed jobs count); the explicit start needs a figure and a saved adult face profile', async () => {
    const { w, user, make, start, idle } = await setup({ cfg: { HEAD3D_DAILY_LIMIT: '2' } });
    const u = await user('daily');
    await make(u); // job 1 (chained)
    w.advance(1000);
    expect((await start(u)).statusCode).toBe(202); // job 2
    await idle();
    w.advance(1000);
    const r = await start(u);
    expect(r.statusCode).toBe(429);
    expect(r.json().details).toEqual({ field: 'job', reason: 'daily_limit' });
    w.advance(25 * 3600 * 1000);
    expect((await start(u)).statusCode).toBe(202);
    await idle();
    const nofig = await user('nofig');
    const r2 = await start(nofig);
    expect(r2.statusCode).toBe(409);
    expect(r2.json().details.reason).toBe('figure_required');
    const noprofile = await user('noprofile', null);
    expect((await start(noprofile)).json().details.reason).toBe('face_profile_required');
  });

  it('retry once for a provider failure; the second failure fails the job with a stable code and the cost is kept', async () => {
    const m1 = new FakeHead3dModeller({ fail: 1, yen: 7 });
    const a = await setup({ modeller: m1 });
    const u = await a.user('retry');
    await a.make(u);
    expect(m1.calls).toBe(2);
    expect((await a.head(u)).json().state).toBe('ready');
    expect((await a.w.db.select().from(head3dJobs))[0]).toMatchObject({ attempts: 2, state: 'ready', costCents: 1400 }); // 7 yen for the failed try (its spentYen) + 7 for the good one
  });

  it('two provider failures -> failed(upstream), nothing stored, the member keeps what they had', async () => {
    const m = new FakeHead3dModeller({ fail: true });
    const { w, backend, user, make, head } = await setup({ modeller: m });
    const u = await user('fails');
    await make(u);
    const st = (await head(u)).json();
    expect(st).toMatchObject({ state: 'failed', errorCode: 'upstream' });
    expect(m.calls).toBe(2);
    expect([...backend.written.keys()].filter((k) => k.startsWith('h3/'))).toHaveLength(0);
    expect((await w.get('/v1/me/profile', u)).json().head3d ?? null).toBeNull();
    expect((await w.get('/v1/me/profile', u)).json().figureUrl).toBeTruthy(); // the figure is untouched
  });

  it('a quality failure is not retried (it would be paid again for the same picture); a deriver failure fails with its code', async () => {
    const m = new FakeHead3dModeller({ fail: true, failCode: 'quality' });
    const a = await setup({ modeller: m });
    const u = await a.user('quality');
    await a.make(u);
    expect(m.calls).toBe(1);
    expect((await a.head(u)).json()).toMatchObject({ state: 'failed', errorCode: 'quality' });
    const b = await setup({ deriver: new FakeHead3dDeriver({ fail: true }) });
    const u2 = await b.user('derivefail');
    await b.make(u2);
    expect((await b.head(u2)).json()).toMatchObject({ state: 'failed', errorCode: 'internal' });
  });

  it('per-person cap: a failure that already cost the cap is not retried', async () => {
    const m = new FakeHead3dModeller({ fail: true, yen: 100 });
    const { user, make, head } = await setup({ modeller: m, cfg: { HEAD3D_USER_CAP_YEN: '120' } });
    const u = await user('capped');
    await make(u);
    expect(m.calls).toBe(1); // 100 + the 60 a retry could still cost > 120
    expect((await head(u)).json().state).toBe('failed');
  });

  it('total cap: closed at 0 (default), and a job that could push the total past the cap is refused', async () => {
    const a = await setup({ cfg: { HEAD3D_TOTAL_CAP_YEN: '0' } });
    const u = await a.user('cap0');
    await a.make(u);
    expect(a.modeller!.calls).toBe(0); // the chained start was refused quietly, the figure is there
    const r = await a.start(u);
    expect(r.statusCode).toBe(429);
    expect(r.json().details.reason).toBe('budget_exhausted');
    const b = await setup({ cfg: { HEAD3D_TOTAL_CAP_YEN: '150', HEAD3D_USER_CAP_YEN: '100' }, modeller: new FakeHead3dModeller({ yen: 90 }) });
    const x = await b.user('x1'), y = await b.user('x2');
    await b.make(x); // 100 may be spent -> allowed (100 <= 150); it costs 90
    expect((await b.head(x)).json().state).toBe('ready');
    await b.make(y); // 90 spent + 100 > 150 -> refused
    expect(b.modeller!.calls).toBe(1);
  });

  it('kill switch: a job still queued when the gate is closed does not run (failed: unavailable); the running one finishes', async () => {
    const m = new FakeHead3dModeller({ delayMs: 120 });
    const { w, cfg, user, photo, head, idle } = await setup({ cfg: { HEAD3D_MAX_CONCURRENT: '1' }, modeller: m });
    const a = await user('ka'), b = await user('kb');
    await photo(a);
    await photo(b);
    await w.app.figureIdle();
    const sa = (await head(a)).json().state, sb = (await head(b)).json().state;
    expect([sa, sb].sort()).toEqual(['queued', 'running']);
    (cfg as { HEAD3D_ENABLED: boolean }).HEAD3D_ENABLED = false; // the kill switch (the figure flags work the same way)
    await w.app.head3dIdle();
    const [qa, qb] = [a, b].map((u) => w.db.select().from(head3dJobs).where(eq(head3dJobs.userId, u)));
    const rows = [...(await qa), ...(await qb)].map((r) => [r.state, r.errorCode]).sort();
    expect(rows).toEqual([['failed', 'unavailable'], ['ready', null]]);
    expect(m.calls).toBe(1); // the queued one never reached the paid provider
    void idle;
  });

  it('a job whose worker died is reported failed(timeout) after its deadline', async () => {
    const { w, user, make, head } = await setup();
    const u = await user('stale');
    await make(u);
    await w.db.insert(head3dJobs).values({ id: '00000000-0000-4000-8000-000000000002', userId: u, state: 'running', earsId: 'dog', test: true, createdAt: new Date(w.clock().getTime() + 1000) });
    w.advance(3600 * 1000);
    expect((await head(u)).json()).toMatchObject({ state: 'failed', errorCode: 'timeout' });
  });
});

describe('the real adapters are not wired by accident', () => {
  it('a Head3dError carries a stable code and no payload', () => {
    const e = new Head3dError('upstream', 'provider error 500');
    expect(e.code).toBe('upstream');
    expect(e.spentYen).toBe(0);
  });
});

describe('runtime quality check and the fallback ladder (stage 3B round 4)', () => {
  const BLANK = { data: new Uint8Array(16), width: 2, height: 2 };
  const ops = { rgba: async () => BLANK, card: async () => Buffer.from('card'), headCrop: async (b: Buffer) => b, alphaGate: async () => ({ ok: true, why: '' }), cleanViews: async () => ({}), webp: async (b: Buffer) => b };
  it('a head whose sunglasses cannot be found in the pictures is never stored: one re-roll (within the cap), then failed(qa), the member keeps the 2D figure', async () => {
    const modeller = new FakeHead3dModeller({ fit: null, yen: 5 });
    const { w, user, make, head } = await setup({ modeller, ops });
    const u = await user('qa1');
    await make(u);
    const j = (await w.db.select().from(head3dJobs))[0];
    expect(j).toMatchObject({ state: 'failed', errorCode: 'qa', attempts: 2 });
    expect(modeller.calls).toBe(2);
    expect((await head(u)).json()).toMatchObject({ state: 'failed', errorCode: 'qa' });
    expect((await w.db.select().from(headAssets)).filter((a) => ['r', 'm', 's'].includes(String(a.tier)))).toHaveLength(0);
  });
  it('the re-roll stops at the per-person cap: one paid try only', async () => {
    const modeller = new FakeHead3dModeller({ fit: null, yen: 20 });
    const { w, user, make } = await setup({ modeller, ops }); // 20 spent + 62 for a re-roll is over the shared 74 yen avatar cap
    await make(await user('qa2'));
    expect((await w.db.select().from(head3dJobs))[0]).toMatchObject({ state: 'failed', errorCode: 'qa' });
    expect(modeller.calls).toBe(1);
  });
  it('a head that hands over its own fit (the fake) is not second-guessed', async () => {
    const { w, user, make } = await setup({ ops });
    await make(await user('qa3'));
    expect((await w.db.select().from(head3dJobs))[0]).toMatchObject({ state: 'ready' });
  });
});

describe('avatar cost and the shared per-person cap (production wiring)', () => {
  it('avatarCost sums figure + head + robe jobs, failures and re-rolls included; chargeable = what successful jobs cost', async () => {
    const { avatarCost } = await import('../src/avatar/cost');
    const { figureJobs } = await import('../src/db/schema');
    const { w, user, make } = await setup({ modeller: new FakeHead3dModeller({ yen: 7 }) });
    const u = await user('cost1');
    await make(u);
    const c0 = await avatarCost(w.db, u);
    expect(c0.head3dYen).toBe(7); expect(c0.jobs.map((j) => j.kind).sort()).toEqual(['figure', 'head3d']);
    expect(c0.totalYen).toBe(+(c0.figureYen + c0.head3dYen + c0.robeYen).toFixed(2));
    expect(c0.chargeableYen).toBe(c0.totalYen); // both jobs ended ready
    await w.db.insert(figureJobs).values({ id: '00000000-0000-7000-8000-000000000001', userId: u, state: 'failed', earsId: 'dog', costCents: 500, attempts: 1, test: false, createdAt: new Date('2026-12-22T11:00:00Z') } as never);
    const c1 = await avatarCost(w.db, u);
    expect(c1.totalYen).toBe(+(c0.totalYen + 5).toFixed(2)); expect(c1.chargeableYen).toBe(c0.chargeableYen); // a failed job's money is spent but not chargeable
  });
  it('a member whose avatar budget is used up gets the figure but no head: no model call, no job', async () => {
    const { figureJobs } = await import('../src/db/schema');
    const modeller = new FakeHead3dModeller();
    const { w, user, make } = await setup({ modeller, cfg: { AVATAR_USER_CAP_YEN: '65' } });
    const u = await user('cap1');
    await w.db.insert(figureJobs).values({ id: '00000000-0000-7000-8000-000000000002', userId: u, state: 'ready', earsId: 'dog', costCents: 1000, attempts: 1, test: false, createdAt: new Date('2026-12-22T11:00:00Z') } as never);
    await make(u); // 65 - 10 = 55 < 61: the figure (about 0 here) is made, the head is refused
    expect(modeller.calls).toBe(0);
    expect(await w.db.select().from(head3dJobs)).toHaveLength(0);
    expect((await w.get('/v1/me/profile', u)).json().figureUrl).toContain('/fig.webp');
  });
});

describe('deleting the whole avatar (the account / photo deletion hook)', () => {
  it('removeAvatar removes the figure, the 3D head and their files; calling it twice is harmless; the cost history stays', async () => {
    const { removeAvatar } = await import('../src/avatar/remove');
    const { avatarCost } = await import('../src/avatar/cost');
    const { w, user, make, backend } = await setup({ modeller: new FakeHead3dModeller({ yen: 7 }) });
    const u = await user('del1');
    await make(u);
    expect((await w.get('/v1/me/profile', u)).json().figureUrl).toContain('/fig.webp');
    const before = await avatarCost(w.db, u);
    const deps = { db: w.db, backend, clock: () => new Date('2026-12-22T13:00:00Z') };
    await removeAvatar(deps, u); await removeAvatar(deps, u);
    const p = (await w.get('/v1/me/profile', u)).json();
    expect(p.figureUrl ?? null).toBeNull(); expect(p.head3d ?? null).toBeNull();
    expect((await avatarCost(w.db, u)).totalYen).toBe(before.totalYen);
  });
});
