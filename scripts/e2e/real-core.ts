/**
 * The REAL core on this machine for the profile e2e (test environment only, fake figure generator, console mail, PGlite). Like apps/core/scripts/dev-local.ts, plus a tiny control surface
 * on the same port (never exists outside this script):  POST /dev-ctl/fail?n=K  (the next K generator CALLS fail; the core retries a provider failure once, so n=2 = one whole failed job with `upstream`)  GET /dev-ctl/photos  (what each job's generator received:
 * length, first bytes, all-zero?  never the bytes themselves)  GET /dev-ctl/jobs.
 * HEAD3D=1 (no billing) turns the fake 3D head job on with real head files (look tour: scripts/e2e/look-tour-setup.mjs); HEAD3D_MS = its delay.
 * BILLING=1 turns the stage-6A avatar billing on (AVATAR_BILLING_ENABLED + the fake 3D head): the invites carry mana (INVITE_MANA, default 880 tenths = 88), the fake figure costs FIGURE_FAKE_YEN (5.2) and the fake head HEAD_FAKE_YEN (60.4) yen.
 *   More controls then:  POST /dev-ctl/invite?mana=TENTHS&n=K (mint K invites; mana=0 = a plain one)  POST /dev-ctl/fail-head?n=K  GET /dev-ctl/holds (open holds)  POST /dev-ctl/age-lots?days=N (the expiry clock: every lot's dates move N days earlier)
 * CAST=1 (stage "demo cast", LOCAL ONLY): no seeded test people; one real-like hero account (a login identity for CAST_EMAIL, default hero@local.test, plus a session token written to CAST_OUT)
 *   and the REAL cast job (apps/core/src/cast/run.ts, stage all) runs in-process against this database with fake generators: the 8 cast members get their 2D figure (stand-in pictures from the lab fixtures: layout check only)
 *   and the e10 test 3D head, become friends of the hero, chat lines, works, placements. CAST_STAGE=dry|pilot|all (default all), CAST_RESET=1 first deletes the cast.
 * INVITE_MEMBER=1 turns on member-issued invite links (INVITE_MEMBER_ENABLED, cap INVITE_MEMBER_MAX=3) and ADMIN=1 the admin API (token e2e-local-admin-token-0123456789abcdef);
 * INVITE_LINK_BASE (default http://localhost:3880) is the web address the printed links use.
 * NOFACE=1 switches the face photo + figure flags off (the profile flow then offers the animal / mask path only: accounts for tests that are not about the face).
 * Run from apps/core:  pnpm exec tsx ../../scripts/e2e/real-core.ts      Env: PORT (8091), FIGURE_FAKE_DELAY_MS (3000)
 */
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildApp } from '../../apps/core/src/app';
import { loadConfig } from '../../apps/core/src/config';
import { migrate } from '../../apps/core/src/db/migrate';
import type { Db } from '../../apps/core/src/db/db';
import { ConsoleMailSender } from '../../apps/core/src/auth/mail';
import { mintInvites } from '../../apps/core/src/auth/invites';
import { seedTest, seedId } from '../../apps/core/src/seed/seed';
import { seedChatTest } from '../../apps/core/src/seed/seedChat';
import { FakeMediaBackend } from '../../apps/core/src/media/backend';
import { FakeFigureGenerator } from '../../apps/core/src/figure/fake';
import { FakeHead3dDeriver, FakeHead3dModeller } from '../../apps/core/src/head3d/fake';
import { Head3dError } from '../../apps/core/src/head3d/types';
import { manaHolds } from '../../apps/core/src/db/schema-money';
import { FigureError, type FigureGenerator, type FigureRequest, type FigureResult } from '../../apps/core/src/figure/types';
import { runCast } from '../../apps/core/src/cast/run';
import { FakePortraitMaker } from '../../apps/core/src/cast/portrait';
import { hmac, sessionHash } from '../../apps/core/src/auth/native';
import { authIdentities, sessions, users as usersTable } from '../../apps/core/src/db/schema';
import { randomBytes, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const req = createRequire(resolve(__dirname, '../../apps/core/package.json'));
const ROOT = resolve(__dirname, '../..');

class CtlGenerator implements FigureGenerator {
  readonly name = 'fake';
  failNext = 0;
  readonly seen: { len: number; head: string; allZero: boolean; earsId: string }[] = [];
  constructor(private readonly inner: FakeFigureGenerator, private readonly delayMs: number) {}
  async generate(r: FigureRequest, opts: { signal?: AbortSignal } = {}): Promise<FigureResult> {
    this.seen.push({ len: r.photo.length, head: r.photo.subarray(0, 4).toString('hex'), allZero: r.photo.length > 0 && r.photo.every((b) => b === 0), earsId: r.earsId });
    if (this.failNext > 0) {
      this.failNext--;
      await new Promise((ok) => setTimeout(ok, Math.min(this.delayMs, 1500)));
      throw new FigureError('upstream', 'fake failure (e2e)');
    }
    return this.inner.generate(r, opts);
  }
}

const BILLING = process.env.BILLING === '1';
const CAST = process.env.CAST === '1';
const INVITE_MANA = Number(process.env.INVITE_MANA ?? '880');

class CtlHeadModeller extends FakeHead3dModeller {
  failNext = 0;
  constructor(private readonly inner: FakeHead3dModeller) { super(); }
  override async model(r: Parameters<FakeHead3dModeller['model']>[0], o?: Parameters<FakeHead3dModeller['model']>[1]) {
    if (this.failNext > 0) { this.failNext--; throw new Head3dError('upstream', 'fake head failure (e2e)'); }
    return this.inner.model(r, o);
  }
}

async function main() {
  const { PGlite } = await import(req.resolve('@electric-sql/pglite'));
  const { drizzle } = await import(req.resolve('drizzle-orm/pglite'));
  const PORT = process.env.PORT ?? '8091';
  const delay = Number(process.env.FIGURE_FAKE_DELAY_MS ?? '3000');
  const cfg = loadConfig({
    CORE_ENV: 'test', CORE_DEV_AUTH: 'on', DATABASE_URL: 'pglite://local', PORT, HOST: '127.0.0.1',
    PROFILE_WRITE_ENABLED: 'true', COLLECT_CORE_ENABLED: 'true', PLACE_CORE_ENABLED: 'true',
    FACE_PHOTO_ENABLED: process.env.NOFACE === '1' ? 'false' : 'true', LEGAL_GATE_L1_L12_PASSED: 'true', FACE_FIGURE_ENABLED: process.env.NOFACE === '1' ? 'false' : 'true', FIGURE_GENERATOR: 'fake', FIGURE_TOTAL_CAP_YEN: '1000',
    FIGURE_FAKE_DELAY_MS: String(delay), FIGURE_FAKE_FAIL: 'false', FIGURE_DAILY_LIMIT: '20',
    AUTH_NATIVE_ENABLED: 'true', AUTH_SIGNUP_ENABLED: 'true', AUTH_PEPPER: 'dev-local-pepper-not-a-secret-0123456789', AUTH_RESEND_SECONDS: '10',
    ...(BILLING ? { ADMIN_TOKEN: 'e2e-local-admin-token-0123456789abcdef', AVATAR_BILLING_ENABLED: 'true', HEAD3D_ENABLED: 'true', HEAD3D_GENERATOR: 'fake', HEAD3D_TOTAL_CAP_YEN: '2000', HEAD3D_DAILY_LIMIT: '9', FIGURE_DAILY_LIMIT: '20' } : {}),
    ...(process.env.ADMIN === '1' && !BILLING ? { ADMIN_TOKEN: 'e2e-local-admin-token-0123456789abcdef' } : {}),
    ...(process.env.INVITE_MEMBER === '1' ? { INVITE_MEMBER_ENABLED: 'true', INVITE_MEMBER_MAX: '3' } : {}),
    INVITE_LINK_BASE: process.env.INVITE_LINK_BASE ?? 'http://localhost:3880', INVITE_PREVIEW_PER_MINUTE: process.env.INVITE_PREVIEW_PER_MINUTE ?? '600',
    ...((process.env.HEAD3D === '1' || CAST) && !BILLING ? { HEAD3D_ENABLED: 'true', HEAD3D_GENERATOR: 'fake', HEAD3D_TOTAL_CAP_YEN: '1000', HEAD3D_DAILY_LIMIT: '9' } : {}),
    LOG_LEVEL: 'warn', CORS_ORIGINS: '', MEDIA_PUBLIC_BASE: `http://127.0.0.1:${PORT}/dev-media`,
  } as Record<string, string>);
  const pg = new PGlite();
  const sql = { exec: (t: string) => pg.exec(t), query: async (t: string, p?: unknown[]) => ({ rows: (await pg.query(t, p)).rows }) };
  await migrate(sql as never);
  const db = drizzle(pg, { schema: await import('../../apps/core/src/db/schema') }) as unknown as Db;
  const r = CAST ? { users: 0 } : await seedTest(db, { publicDir: null });
  if (!CAST) await seedChatTest(db);
  const invs = await mintInvites(db, { pepper: cfg.AUTH_PEPPER!, count: 12, now: new Date(), note: 'e2e', test: true, ...(BILLING ? { manaTenths: INVITE_MANA } : {}) });
  class DevBackend extends FakeMediaBackend { async presignPut(key: string): Promise<string> { return `http://127.0.0.1:${cfg.PORT}/dev-upload/${key}`; } }
  const backend = new DevBackend();
  const figDir = resolve(ROOT, 'apps/web/public/lab/chibi2d');
  const figure = existsSync(`${figDir}/e01.webp`) && existsSync(`${figDir}/e01-t.webp`) ? { full: readFileSync(`${figDir}/e01.webp`), thumb: readFileSync(`${figDir}/e01-t.webp`) } : undefined;
  const gen = new CtlGenerator(new FakeFigureGenerator({ delayMs: delay, figure, yen: BILLING ? Number(process.env.FIGURE_FAKE_YEN ?? '5.2') : 0 }), delay);
  // HEAD3D=1 (no billing): the fake 3D head job, but with REAL head files (the e10 test head: r / m / s tiers) so the web can load and draw a head (look tour). Test environment only.
  const headDir = resolve(ROOT, 'apps/web/public/lab/head3d/e10');
  const HEAD_REAL = (process.env.HEAD3D === '1' || CAST) && existsSync(`${headDir}/r.glb`);
  const headTiers = HEAD_REAL ? { r: readFileSync(`${headDir}/r.glb`), m: readFileSync(`${headDir}/m.glb`), s: readFileSync(`${headDir}/s.glb`) } : undefined;
  const headMod = new CtlHeadModeller(new FakeHead3dModeller({ delayMs: Math.min(delay, Number(process.env.HEAD3D_MS ?? '2000')), yen: Number(process.env.HEAD_FAKE_YEN ?? '60.4') }));
  let castOut: unknown = null;
  if (CAST) {
    // the hero: a real-like account found by the e-mail's login hash (as the job does it) with a session the screenshot script can use
    const email = process.env.CAST_EMAIL ?? 'hero@local.test';
    const heroId = randomUUID();
    const now = new Date();
    await db.insert(usersTable).values({ id: heroId, displayName: 'ミツキ', kind: 'member', test: false, memberColor: 'sky', robeStyle: 'whitish', avatarKind: 'animal', avatarId: 'cat', profileCompletedAt: now, birthYear: 1996, birthMonth: 5, createdAt: now, updatedAt: now });
    await db.insert(authIdentities).values({ id: randomUUID(), userId: heroId, kind: 'email', identifierHash: hmac({ cfg } as never, 'email', email), emailHint: 'h***@l***.test', test: false, createdAt: now });
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + 30 * 86400_000);
    await db.insert(sessions).values({ tokenHash: sessionHash(token), userId: heroId, method: 'email_code', createdAt: now, expiresAt, test: false });
    const fx = { dog: 'e01', tiger: 'e02', panda: 'e04', rabbit: 'e07', sheep: 'e10', wolf: 'e05', bear: 'e03', cat: 'e09' } as Record<string, string>;
    class CastFigureGen implements FigureGenerator {
      readonly name = 'fake-cast';
      async generate(rq: FigureRequest): Promise<FigureResult> {
        const f = fx[rq.earsId] ?? 'e01';
        const full = readFileSync(`${figDir}/${f}.webp`), thumb = readFileSync(`${figDir}/${f}-t.webp`);
        return { full, thumb, yen: 5.2, seconds: 0.1, route: 'fake', attempts: 1 };
      }
    }
    const sharpMod = req('sharp');
    const logCast = (l: Record<string, unknown>) => { if (process.env.CAST_VERBOSE) console.log(JSON.stringify(l)); };
    const modeller = new FakeHead3dModeller({ delayMs: 100, yen: 60.4 });
    const stage = (process.env.CAST_STAGE ?? 'all') as 'dry' | 'pilot' | 'all';
    const res = await runCast(
      {
        db, clock: () => new Date(), cfg, backend, portrait: new FakePortraitMaker(sharpMod, 5), sharp: sharpMod, log: logCast, waitLiveMs: 100,
        figure: { db, cfg, clock: () => new Date(), backend, generator: new CastFigureGen(), log: logCast },
        head: { db, cfg, clock: () => new Date(), backend, modeller, deriver: new FakeHead3dDeriver({ tiers: headTiers! }), ops: null, log: logCast },
      },
      { stage, ownerEmail: email, pepper: cfg.AUTH_PEPPER!, maxYen: 900, only: [], reset: process.env.CAST_RESET === '1', deleteOld: [], par: 2 },
    );
    castOut = { ok: res.ok, members: res.members.map((m) => ({ slug: m.slug, id: m.id, status: m.status, steps: m.steps.length, yen: +m.yen.toFixed(2) })), status: res.status };
    if (process.env.CAST_OUT) writeFileSync(process.env.CAST_OUT, JSON.stringify({ token, expiresAt: expiresAt.toISOString(), userId: heroId, name: 'ミツキ', result: res }, null, 1));
  }
  const app = buildApp({ cfg, db, ping: async () => void (await pg.query('SELECT 1')), bridge: null, mailSender: new ConsoleMailSender(), mediaBackend: backend, figureGenerator: gen, ...(BILLING || HEAD_REAL ? { head3dModeller: headMod, head3dDeriver: HEAD_REAL ? new FakeHead3dDeriver({ tiers: headTiers! }) : new FakeHead3dDeriver() } : {}) });
  app.get('/dev-media/*', async (rq, reply) => {
    const o = backend.written.get((rq.params as { '*': string })['*']);
    if (!o) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Not found' });
    return reply.header('content-type', o.mime).header('cache-control', 'no-store').header('vary', 'Origin').send(o.bytes);
  });
  app.post('/dev-ctl/fail', async (rq) => { gen.failNext = Number((rq.query as { n?: string }).n ?? '1'); return { failNext: gen.failNext }; });
  app.post('/dev-ctl/fail-head', async (rq) => { headMod.failNext = Number((rq.query as { n?: string }).n ?? '1'); return { failNext: headMod.failNext }; });
  app.post('/dev-ctl/invite', async (rq) => {
    const q = rq.query as { mana?: string; n?: string };
    const mana = Number(q.mana ?? '0');
    return { codes: await mintInvites(db, { pepper: cfg.AUTH_PEPPER!, count: Number(q.n ?? '1'), now: new Date(), note: 'e2e-ctl', test: true, ...(mana > 0 ? { manaTenths: mana } : {}) }) };
  });
  // friend links (stage 5E e2e): end every open friend link / code NOW (stands in for 24 hours passing; test environment only)
  app.post('/dev-ctl/expire-friend-links', async () => { const r = await pg.query(`UPDATE friend_codes SET expires_at = now() - interval '1 hour' WHERE used_at IS NULL AND expires_at > now() RETURNING id`); return { expired: r.rows.length }; });
  // a controllable clock for the six-month expiry: moves every lot's dates `days` earlier (as if that much time had passed since it was issued). Test environment only (this script never exists elsewhere).
  app.post('/dev-ctl/age-lots', async (rq) => {
    const days = Number((rq.query as { days?: string }).days ?? '0');
    if (!Number.isFinite(days) || days < 0 || days > 400) return { error: 'days' };
    await pg.exec(`UPDATE mana_lots SET issued_at = issued_at - interval '${Math.round(days)} days', expires_at = expires_at - interval '${Math.round(days)} days'`);
    return { aged: days };
  });
  app.get('/dev-ctl/holds', async () => ({ open: (await db.select().from(manaHolds)).filter((h) => h.state === 'held').length }));
  app.get('/dev-ctl/photos', async () => ({ seen: gen.seen }));
  await app.listen({ port: cfg.PORT, host: cfg.HOST });
  console.log(JSON.stringify({ msg: 'core dev:local ready', url: `http://127.0.0.1:${cfg.PORT}`, seededUsers: r.users, viewerId: CAST ? null : seedId('user:viewer'), cast: castOut, inviteCodes: invs }));
}
main().catch((e) => { console.error(e); process.exit(1); });
