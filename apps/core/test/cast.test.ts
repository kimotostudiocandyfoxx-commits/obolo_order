import { afterAll, describe, expect, it } from 'vitest';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { authIdentities, friendships, media, users } from '../src/db/schema';
import { hmac } from '../src/auth/native';
import { FakeMediaBackend } from '../src/media/backend';
import { FakeFigureGenerator } from '../src/figure/fake';
import { FakeHead3dDeriver, FakeHead3dModeller } from '../src/head3d/fake';
import { CAST, EST, castIdOf, portraitPrompt, profileBodyOf, rosterProblems } from '../src/cast/roster';
import { FakePortraitMaker, PortraitError, RunwarePortraitMaker, type PortraitMaker } from '../src/cast/portrait';
import { runCast, freeChecks, type RunOpts } from '../src/cast/run';
import { userPrefix } from '../src/obs/log';
import { allCastIds, castStatus, currentGen, findHero, findHeroByPrefix, handleOldAccounts, type CastDeps } from '../src/cast/seed';
import { makeWorld, testConfig, type World } from './setup';

const PEPPER = 'c'.repeat(40);
const OWNER_EMAIL = 'owner.secret@example.com';
const sharp = createRequire(__filename)('sharp') as never;
const worlds: World[] = [];
afterAll(async () => void (await Promise.all(worlds.map((x) => x.close()))));

const CFG = { PROFILE_WRITE_ENABLED: 'true', FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true', FACE_FIGURE_ENABLED: 'true', FIGURE_GENERATOR: 'fake', FIGURE_TOTAL_CAP_YEN: '100000', HEAD3D_ENABLED: 'true', HEAD3D_GENERATOR: 'fake', HEAD3D_TOTAL_CAP_YEN: '100000', HEAD3D_DAILY_LIMIT: '9', FIGURE_DAILY_LIMIT: '9', AUTH_PEPPER: PEPPER };

async function setup(o: { portrait?: PortraitMaker } = {}) {
  const backend = new FakeMediaBackend();
  const w = await makeWorld({ cfg: testConfig(CFG), backend, start: '2026-12-24T09:00:00Z' });
  worlds.push(w);
  // the hero: the owner's real account (found by the e-mail's login hash, like a login)
  const hero = await w.user('hero', { kind: 'member', test: false });
  await w.db.insert(authIdentities).values({ id: crypto.randomUUID(), userId: hero, kind: 'email', identifierHash: hmac({ cfg: { AUTH_PEPPER: PEPPER } } as never, 'email', OWNER_EMAIL), emailHint: 'o***@e***.com', test: false });
  const fig = new FakeFigureGenerator({ yen: EST.figure });
  const mod = new FakeHead3dModeller({ yen: EST.head });
  const logs: string[] = [];
  const cfg = testConfig(CFG);
  const log = (l: Record<string, unknown>) => void logs.push(JSON.stringify(l));
  const portrait = o.portrait ?? new FakePortraitMaker(sharp, EST.photo);
  const d: CastDeps = {
    db: w.db, clock: w.clock, cfg, backend, portrait, sharp, log, waitLiveMs: 50,
    figure: { db: w.db, cfg, clock: w.clock, backend, generator: fig, log },
    head: { db: w.db, cfg, clock: w.clock, backend, modeller: mod, deriver: new FakeHead3dDeriver(), ops: null, log },
  };
  const opts = (x: Partial<RunOpts> = {}): RunOpts => ({ stage: 'all', ownerEmail: OWNER_EMAIL, pepper: PEPPER, maxYen: 900, only: [], reset: false, deleteOld: [], par: 2, ...x });
  const count = async (t: string, where = 'true') => Number((await w.sql.query<{ n: string }>(`SELECT count(*)::text n FROM ${t} WHERE ${where}`)).rows[0].n);
  return { w, d, hero, fig, mod, logs, backend, opts, count };
}

describe('cast roster (free checks)', () => {
  it('is 8 distinct fictional adults: 4 women, 4 men, 8 colours, 8 animals, 8 countries, 4 whitish + 4 full robes', () => {
    expect(rosterProblems()).toEqual([]);
    expect(freeChecks()).toEqual([]);
    expect(new Set(CAST.map((m) => m.earsId))).toEqual(new Set(['dog', 'cat', 'bear', 'rabbit', 'sheep', 'wolf', 'panda', 'tiger']));
    expect(new Set(CAST.map((m) => m.memberColor)).size).toBe(8);
    expect(CAST.filter((m) => m.robeStyle === 'full')).toHaveLength(4);
    expect(CAST.filter((m) => m.gender === 'man')).toHaveLength(4);
    expect(CAST.some((m) => /hijab/.test(m.photo))).toBe(true);
    expect(CAST.some((m) => /beard/.test(m.photo))).toBe(true);
  });
  it('every portrait prompt says fictional, no real name, no ears / sunglasses (the figure job paints those)', () => {
    for (const m of CAST) {
      const p = portraitPrompt(m);
      expect(p).toMatch(/fictional person, not a real person/);
      expect(p).not.toMatch(/sunglasses|ears|celebrity|famous|looks like/i);
    }
  });
  it('is different from every lab fixture person (people.json e01-e16 and d / p series): no shared description, no shared id', () => {
    const dir = resolve(__dirname, '../../../design/style-ac/planetmini/e2e/people.json');
    if (!existsSync(dir)) return; // sparse checkout without the fixtures
    const people = (JSON.parse(readFileSync(dir, 'utf8')) as { people: Array<{ id: string; photo?: string }> }).people;
    for (const m of CAST) for (const p of people) {
      expect(p.id).not.toBe(m.slug);
      if (p.photo) expect(p.photo).not.toBe(m.photo);
    }
  });
  it('every profile body passes the real profile schema and rules (adult, face, round sunglasses on the eyes, ears)', () => {
    for (const m of CAST) expect(profileBodyOf(m)).toMatchObject({ avatar: { kind: 'face' }, glassesId: 'round', glassesWear: 'eyes', earsId: m.earsId, memberColor: m.memberColor, robeStyle: m.robeStyle });
  });
});

describe('hero by user-id prefix', () => {
  it('exactly one of e-mail / prefix; the prefix must match ONE active non-cast member', async () => {
    const t = await setup();
    const ok = await runCast(t.d, t.opts({ stage: 'dry', ownerEmail: undefined, heroPrefix: t.hero.slice(0, 8) }));
    expect(ok.ok).toBe(true);
    expect(ok.hero8).toBe(t.hero.slice(0, 8));
    const both = await runCast(t.d, t.opts({ stage: 'dry', heroPrefix: t.hero.slice(0, 8) }));
    expect(both.ok).toBe(false);
    expect(both.problems.join(' ')).toMatch(/exactly one/);
    expect((await runCast(t.d, t.opts({ stage: 'dry', ownerEmail: undefined }))).problems.join(' ')).toMatch(/exactly one/);
    expect(await findHeroByPrefix(t.w.db, 'zzzzzzzz')).toBeNull();
    expect(await findHeroByPrefix(t.w.db, '12345678')).toBeNull();
    await runCast(t.d, t.opts({ only: ['hina'] }));
    expect(await findHeroByPrefix(t.w.db, castIdOf('hina', 0).slice(0, 8))).toBeNull(); // a cast member is never the hero
  });
});

describe('prefix = the `user=` value of the logs (sha256 of the id)', () => {
  it('hero and delete_old candidates match by log hash; facts are shown; ambiguity and the hero refuse', async () => {
    const t = await setup();
    const half = await t.w.user('half', { kind: 'member', test: false });
    const hashHero = userPrefix(t.hero), hashHalf = userPrefix(half);
    const r = await runCast(t.d, t.opts({ stage: 'dry', ownerEmail: undefined, heroPrefix: hashHero, deleteOld: [hashHalf, hashHero] }));
    expect(r.ok).toBe(true);
    expect(r.hero8).toBe(t.hero.slice(0, 8));
    expect(r.heroVia).toBe('log hash');
    expect(r.heroFacts).toMatchObject({ figure: 'none', friends: 0, head3d: false });
    expect(r.old[0]).toMatchObject({ action: 'listed', via: 'log hash', facts: { id8: half.slice(0, 8), figure: 'none' } });
    expect(r.old[1]).toMatchObject({ action: 'refused' }); // the hero itself
    expect(JSON.stringify(r)).not.toContain(t.hero); // never a full id
    const real = await runCast(t.d, t.opts({ stage: 'pilot', only: ['hina'], ownerEmail: undefined, heroPrefix: hashHero, deleteOld: [hashHalf] }));
    expect(real.old[0].action).toBe('deleted');
    expect((await t.w.db.select().from(users).where(eq(users.id, half)))[0].status).toBe('deleted');
    expect(await t.count('friendships', `user_id = '${t.hero}'`)).toBe(1);
    // an id-start match and a log-hash match of two DIFFERENT accounts = ambiguous = refused
    const other = await t.w.user('other', { kind: 'member', test: false });
    expect((await findHeroByPrefix(t.w.db, userPrefix(other)))?.id).toBe(other);
    expect(await findHeroByPrefix(t.w.db, 'zzzzzzzz')).toBeNull();
  });
});

describe('RunwarePortraitMaker (fake fetch, no network)', () => {
  it('sends the fixture photo model with the fictional-person prompt and the bearer key, returns the picture bytes and the cost in yen; an error carries only the provider code, never the key or the prompt', async () => {
    const sent: Array<{ url: string; init?: RequestInit }> = [];
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 9, 9, 9, 9]);
    const fetchOk = (async (url: string, init?: RequestInit) => {
      sent.push({ url: String(url), init });
      if (String(url).includes('runware')) return new Response(JSON.stringify({ data: [{ taskUUID: JSON.parse(String(init!.body))[0].taskUUID, imageURL: 'https://img.example/x.jpg', cost: 0.03 }] }), { status: 200 });
      return new Response(jpg, { status: 200 });
    }) as unknown as typeof fetch;
    const r = await new RunwarePortraitMaker({ apiKey: 'sk-test-key-123456', fetch: fetchOk }).make(CAST[0]);
    expect(r.photo.equals(jpg)).toBe(true);
    expect(r.yen).toBeCloseTo(0.03 * 160, 5);
    const body = JSON.parse(String(sent[0].init!.body))[0];
    expect(body).toMatchObject({ taskType: 'imageInference', model: 'runware:400@6', outputFormat: 'JPG', width: 1024, height: 1024 });
    expect(body.positivePrompt).toContain('fictional');
    expect((sent[0].init!.headers as Record<string, string>).authorization).toBe('Bearer sk-test-key-123456');
    const fetchBad = (async () => new Response(JSON.stringify({ errors: [{ code: 'contentModeration', message: 'prompt: a fictional 27-year-old' }] }), { status: 400 })) as unknown as typeof fetch;
    const err = await new RunwarePortraitMaker({ apiKey: 'sk-test-key-123456', fetch: fetchBad }).make(CAST[0]).catch((e) => e as Error);
    expect(err).toBeInstanceOf(PortraitError);
    expect(String((err as Error).message)).toBe('provider error contentModeration');
  });
});

describe('the cast job against the real services (fake generators, in-process database)', () => {
  it('dry: free, writes nothing, finds the hero by the e-mail hash, lists the plan and the estimate', async () => {
    const t = await setup();
    const before = await t.count('users');
    const r = await runCast(t.d, t.opts({ stage: 'dry' }));
    expect(r.ok).toBe(true);
    expect(r.hero8).toBe(t.hero.slice(0, 8));
    expect(r.estimateYen).toBeCloseTo(8 * 70.2, 1);
    expect(r.planned).toHaveLength(8);
    expect(await t.count('users')).toBe(before);
    expect(t.fig.calls).toBe(0);
    expect((t.d.portrait as FakePortraitMaker).calls).toBe(0);
    expect(r.status.every((s) => !s.exists)).toBe(true);
    // an unknown e-mail is refused, not guessed
    const bad = await runCast(t.d, t.opts({ stage: 'dry', ownerEmail: 'nobody@example.com' }));
    expect(bad.ok).toBe(false);
    expect(bad.problems.join(' ')).toMatch(/no active account/);
  });

  it('pilot makes 2, all makes 8: every member complete, friends of the hero, 2D + 3D, colours / ears / robe as specified, extras present, nothing flagged test', async () => {
    const t = await setup();
    const p = await runCast(t.d, t.opts({ stage: 'pilot' }));
    expect(p.members.map((m) => m.slug)).toEqual(['hina', 'jide']);
    expect(p.ok).toBe(true);
    expect(await t.count('users', `kind = 'member' AND id <> '${t.hero}'`)).toBe(2);
    const r = await runCast(t.d, t.opts({ stage: 'all' }));
    expect(r.ok).toBe(true);
    expect(r.members.map((m) => m.status)).toEqual(Array(8).fill('done'));
    expect(r.members.find((m) => m.slug === 'hina')?.steps).toEqual([]); // the pilot's two did nothing again
    const ids = CAST.map((m) => castIdOf(m.slug, 0));
    const rows = await t.w.db.select().from(users).where(inArray(users.id, ids));
    expect(rows).toHaveLength(8);
    for (const m of CAST) {
      const u = rows.find((x) => x.id === castIdOf(m.slug, 0))!;
      expect(u).toMatchObject({ displayName: m.name, memberColor: m.memberColor, robeStyle: m.robeStyle, avatarKind: 'face', earsId: m.earsId, glassesId: 'round', glassesWear: 'eyes', kind: 'member', test: false, status: 'active' });
      expect(u.figureVersion).toBe(1);
      expect(u.figureKey).toBeTruthy();
      expect(u.head3dVersion).toBe(1);
      expect(u.head3d?.keys.r).toBeTruthy();
      expect(u.profileCompletedAt).toBeTruthy();
    }
    // friends of the hero both ways (mutual), nobody else
    expect(await t.count('friendships', `status = 'mutual'`)).toBe(16);
    expect(await t.count('friendships', `user_id = '${t.hero}'`)).toBe(8);
    // the hero sees them through the real routes
    const plaza = await t.w.get('/v1/plazas?planet=jupiter&near=me', t.hero);
    expect(plaza.statusCode).toBe(200);
    const items = (plaza.json() as { items?: Array<{ displayName: string; relation: string; memberColor: string }> }).items ?? (plaza.json() as Array<{ displayName: string; relation: string; memberColor: string }>);
    expect(items.filter((x) => x.relation === 'dachi').map((x) => x.displayName).sort()).toEqual(CAST.map((m) => m.name).sort());
    const threads = (await t.w.get('/v1/me/threads', t.hero)).json() as { items: Array<{ unread: number }> };
    expect(threads.items).toHaveLength(8);
    expect(threads.items.every((x) => x.unread === 4)).toBe(true);
    // and the hero can READ them (the chat starts before its first line): 3 text lines then the work card, oldest first, from the friend
    const tid = (threads.items[0] as unknown as { id: string }).id;
    const page = (await t.w.get(`/v1/threads/${tid}/messages`, t.hero)).json() as { items: Array<{ kind: string; senderId: string; workId: string | null }> };
    expect(page.items.map((m) => m.kind)).toEqual(['text', 'text', 'text', 'work']);
    expect(page.items.every((m) => m.senderId !== t.hero)).toBe(true);
    expect(page.items[3].workId).toBeTruthy();
    // 4 lines per chat (3 text + the work card), unread for the hero
    expect(await t.count('threads', `type = 'dm'`)).toBe(8);
    expect(await t.count('messages')).toBe(32);
    expect(await t.count('messages', `kind = 'text'`)).toBe(24);
    expect(await t.count('messages', `kind = 'work'`)).toBe(8);
    expect(await t.count('works', 'posted_at IS NOT NULL')).toBe(8);
    expect(await t.count('works', 'posted_at IS NULL')).toBe(8);
    expect(await t.count('placements')).toBe(8);
    // consent records say adult + own (synthetic) face with the current text version; the photo is nowhere stored
    expect(await t.count('face_consents', 'adult_confirmed AND own_face_confirmed')).toBe(8);
    expect(await t.count('figure_jobs', `state = 'ready'`)).toBe(8);
    expect(await t.count('head3d_jobs', `state = 'ready'`)).toBe(8);
    for (const m of (t.d.figure.generator as FakeFigureGenerator).photoSizes) expect(m).toBeGreaterThan(100);
    // NO test rows (the real service refuses to start with any), no login route (no identity), no address anywhere
    for (const tbl of ['users', 'friendships', 'media', 'works', 'messages', 'threads', 'figure_jobs', 'head3d_jobs', 'face_consents', 'events']) expect(await t.count(tbl, 'test'), tbl).toBe(0);
    expect(await t.count('auth_identities', `user_id IN (${ids.map((i) => `'${i}'`).join(',')})`)).toBe(0);
    expect(await t.count('sessions', `user_id IN (${ids.map((i) => `'${i}'`).join(',')})`)).toBe(0);
    const dump = JSON.stringify((await t.w.sql.query(`SELECT * FROM events`)).rows) + t.logs.join('\n') + JSON.stringify(r);
    expect(dump).not.toContain('owner.secret');
    expect(dump).not.toContain('example.com');
  });

  it('is idempotent: a second run changes no row and calls no provider', async () => {
    const t = await setup();
    await runCast(t.d, t.opts());
    const tables = ['users', 'friendships', 'media', 'works', 'work_versions', 'messages', 'threads', 'placements', 'figure_jobs', 'head3d_jobs', 'face_consents', 'events'];
    const before = await Promise.all(tables.map((x) => t.count(x)));
    const calls = [t.fig.calls, t.mod.calls, (t.d.portrait as FakePortraitMaker).calls];
    const again = await runCast(t.d, t.opts());
    expect(again.ok).toBe(true);
    expect(again.members.every((m) => m.steps.length === 0 && m.yen === 0)).toBe(true);
    expect(await Promise.all(tables.map((x) => t.count(x)))).toEqual(before);
    expect([t.fig.calls, t.mod.calls, (t.d.portrait as FakePortraitMaker).calls]).toEqual(calls);
  });

  it('stops at max_yen: nothing is paid beyond the cap, nobody half-made is shown (no friendship for an unfinished member)', async () => {
    const t = await setup();
    const r = await runCast(t.d, t.opts({ maxYen: 100, par: 1 })); // 70.2 for the first, the second does not fit
    expect(r.members.map((m) => m.status).slice(0, 2)).toEqual(['done', 'cap']);
    expect(r.members.filter((m) => m.status === 'done')).toHaveLength(1);
    expect(r.ok).toBe(false);
    expect(await t.count('friendships')).toBe(2); // only the finished member and the hero
    expect(r.members.reduce((s, m) => s + m.yen, 0)).toBeLessThanOrEqual(100);
    // a later run with more room resumes: the finished one is skipped, the rest are made
    const more = await runCast(t.d, t.opts({ maxYen: 900 }));
    expect(more.ok).toBe(true);
    expect(t.fig.calls).toBe(8);
  });

  it('a failed portrait or figure leaves nothing visible and the next run resumes at that step (no double payment for what exists)', async () => {
    let n = 0;
    const flaky: PortraitMaker = { name: 'flaky', async make(m) { if (++n === 1) { const e = new PortraitError('upstream', 'x'); e.spentYen = 1; throw e; } return new FakePortraitMaker(sharp, EST.photo).make(m); } };
    const t = await setup({ portrait: flaky });
    const r = await runCast(t.d, t.opts({ only: ['hina'] }));
    expect(r.members[0].status).toBe('portrait_failed');
    expect(await t.count('friendships')).toBe(0);
    const s = (await castStatus(t.d, null)).find((x) => x.slug === 'hina')!;
    expect(s).toMatchObject({ exists: true, profile: true, figure: false, head: false, friend: false });
    const r2 = await runCast(t.d, t.opts({ only: ['hina'] }));
    expect(r2.members[0].status).toBe('done');
    expect(r2.members[0].steps).toContain('portrait');
    expect(r2.members[0].steps).not.toContain('profile');
  });

  it('reset deletes the cast through the account-deletion path (files, media rows, friends, chats) and re-seeding makes a NEW generation', async () => {
    const t = await setup();
    await runCast(t.d, t.opts());
    const ids = CAST.map((m) => castIdOf(m.slug, 0));
    const keysBefore = (await t.w.db.select().from(media).where(and(inArray(media.ownerId, ids), sql`state <> 'deleted'`))).map((m) => m.storageKey);
    expect(keysBefore.length).toBeGreaterThan(8 * 4); // figure x2, head x3 (+card none), work pictures
    const r = await runCast(t.d, t.opts({ stage: 'all', reset: true, only: [] }));
    expect(r.reset).toEqual({ purged: 8, waiting: 0 });
    expect(r.ok).toBe(true);
    // the old generation is anonymous tombstones with no files, no friends, no chat
    const old = await t.w.db.select().from(users).where(inArray(users.id, ids));
    expect(old.every((u) => u.status === 'deleted' && u.displayName === '退会したメンバー' && !u.figureKey && !u.head3d && !u.memberColor && u.purgedAt)).toBe(true);
    expect(await t.count('media', `owner_id IN (${ids.map((i) => `'${i}'`).join(',')}) AND state <> 'deleted'`)).toBe(0);
    expect(keysBefore.every((k) => t.backend.removed.includes(k))).toBe(true);
    expect(await t.count('friendships', `user_id IN (${ids.map((i) => `'${i}'`).join(',')}) OR friend_id IN (${ids.map((i) => `'${i}'`).join(',')})`)).toBe(0);
    // the new generation is complete again (ids differ)
    expect(await currentGen(t.w.db, 'hina')).toBe(1);
    const fresh = CAST.map((m) => castIdOf(m.slug, 1));
    expect(await t.count('users', `id IN (${fresh.map((i) => `'${i}'`).join(',')}) AND status = 'active' AND head3d_version = 1`)).toBe(8);
    expect(await t.count('threads', `type = 'dm'`)).toBe(8);
    // reset alone on an already-clean cast is a no-op for the old ones
    const r3 = await runCast(t.d, t.opts({ reset: true, only: ['hina'] }));
    expect(r3.reset?.purged).toBe(1);
  });

  it('a hero who never logged in is refused; the cast never becomes visible to a stranger (not in their friends, not in plaza fillers)', async () => {
    const t = await setup();
    await runCast(t.d, t.opts({ only: ['hina'] }));
    const stranger = await t.w.user('stranger', { kind: 'member', test: false });
    const list = await t.w.get('/v1/plazas?planet=jupiter&near=me', stranger);
    expect(JSON.stringify(list.json())).not.toContain('ヒナ');
    expect(await findHero(t.w.db, PEPPER, 'who@example.com')).toBeNull();
    expect(await findHero(t.w.db, PEPPER, OWNER_EMAIL)).toMatchObject({ id: t.hero });
  });

  it('old accounts: lists in dry, deletes only half-made ones, never the hero, never one with a finished head, never a cast member', async () => {
    const t = await setup();
    const half = await t.w.user('half', { kind: 'member', test: false });
    const full = await t.w.user('full', { kind: 'member', test: false });
    await t.w.db.update(users).set({ head3dVersion: 1, head3d: { keys: {}, fit: null, colours: null } }).where(eq(users.id, full));
    const heroRow = (await findHero(t.w.db, PEPPER, OWNER_EMAIL))!;
    const p = (id: string) => id.slice(0, 8);
    const dry = await handleOldAccounts(t.d, heroRow, [p(half), p(full), p(t.hero), 'zzzz', '12345678'], false);
    expect(dry.map((x) => x.action)).toEqual(['listed', 'refused', 'refused', 'refused', 'refused']);
    expect((await t.w.db.select().from(users).where(eq(users.id, half)))[0].status).toBe('active');
    const real = await handleOldAccounts(t.d, heroRow, [p(half), p(full), p(t.hero)], true);
    expect(real.map((x) => x.action)).toEqual(['deleted', 'refused', 'refused']);
    expect((await t.w.db.select().from(users).where(eq(users.id, half)))[0].status).toBe('deleted');
    expect((await t.w.db.select().from(users).where(eq(users.id, full)))[0].status).toBe('active');
    expect((await t.w.db.select().from(users).where(eq(users.id, t.hero)))[0].status).toBe('active');
    expect(allCastIds()).toHaveLength(8 * 20);
    expect((await t.w.db.select().from(friendships).where(eq(friendships.userId, t.hero))).length).toBe(0);
    expect((await t.w.db.select().from(authIdentities).where(eq(authIdentities.userId, t.hero))).length).toBe(1);
  });
});
