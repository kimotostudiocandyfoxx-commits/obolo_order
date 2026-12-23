/**
 * The REAL core on this machine for the profile e2e (test environment only, fake figure generator, console mail, PGlite). Like apps/core/scripts/dev-local.ts, plus a tiny control surface
 * on the same port (never exists outside this script):  POST /dev-ctl/fail?n=K  (the next K generator CALLS fail; the core retries a provider failure once, so n=2 = one whole failed job with `upstream`)  GET /dev-ctl/photos  (what each job's generator received:
 * length, first bytes, all-zero?  never the bytes themselves)  GET /dev-ctl/jobs.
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
import { Head3dError } from '../../apps/core/src/head3d/types';
import { FakeHead3dModeller, FakeHead3dDeriver } from '../../apps/core/src/head3d/fake';
import { FigureError, type FigureGenerator, type FigureRequest, type FigureResult } from '../../apps/core/src/figure/types';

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

async function main() {
  const { PGlite } = await import(req.resolve('@electric-sql/pglite'));
  const { drizzle } = await import(req.resolve('drizzle-orm/pglite'));
  const PORT = process.env.PORT ?? '8091';
  const delay = Number(process.env.FIGURE_FAKE_DELAY_MS ?? '3000');
  const cfg = loadConfig({
    CORE_ENV: 'test', CORE_DEV_AUTH: 'on', DATABASE_URL: 'pglite://local', PORT, HOST: '127.0.0.1',
    PROFILE_WRITE_ENABLED: 'true', COLLECT_CORE_ENABLED: 'true', PLACE_CORE_ENABLED: 'true',
    FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true', FACE_FIGURE_ENABLED: 'true', FIGURE_GENERATOR: 'fake', FIGURE_TOTAL_CAP_YEN: '1000',
    FIGURE_FAKE_DELAY_MS: String(delay), FIGURE_FAKE_FAIL: 'false', FIGURE_DAILY_LIMIT: '20',
    AUTH_NATIVE_ENABLED: 'true', AUTH_SIGNUP_ENABLED: 'true', AUTH_PEPPER: 'dev-local-pepper-not-a-secret-0123456789', AUTH_RESEND_SECONDS: '10',
    HEAD3D_ENABLED: process.env.HEAD3D === '1' ? 'true' : 'false', HEAD3D_GENERATOR: 'fake', HEAD3D_TOTAL_CAP_YEN: '1000', HEAD3D_FAKE_DELAY_MS: process.env.HEAD3D_MS ?? '2000',
    LOG_LEVEL: 'warn', CORS_ORIGINS: '', MEDIA_PUBLIC_BASE: `http://127.0.0.1:${PORT}/dev-media`,
  } as Record<string, string>);
  const pg = new PGlite();
  const sql = { exec: (t: string) => pg.exec(t), query: async (t: string, p?: unknown[]) => ({ rows: (await pg.query(t, p)).rows }) };
  await migrate(sql as never);
  const db = drizzle(pg, { schema: await import('../../apps/core/src/db/schema') }) as unknown as Db;
  const r = await seedTest(db, { publicDir: null });
  await seedChatTest(db);
  const invs = await mintInvites(db, { pepper: cfg.AUTH_PEPPER!, count: 12, now: new Date(), note: 'e2e', test: true });
  class DevBackend extends FakeMediaBackend { async presignPut(key: string): Promise<string> { return `http://127.0.0.1:${cfg.PORT}/dev-upload/${key}`; } }
  const backend = new DevBackend();
  const figDir = resolve(ROOT, 'apps/web/public/lab/chibi2d');
  const figure = existsSync(`${figDir}/e01.webp`) && existsSync(`${figDir}/e01-t.webp`) ? { full: readFileSync(`${figDir}/e01.webp`), thumb: readFileSync(`${figDir}/e01-t.webp`) } : undefined;
  const gen = new CtlGenerator(new FakeFigureGenerator({ delayMs: delay, figure }), delay);
  // HEAD3D=1: the fake 3D head job, but with REAL head files (the e10 test head: r / m / s tiers) so the web can load and draw a head. Test environment only.
  const headModeller = new FakeHead3dModeller({ delayMs: Number(process.env.HEAD3D_MS ?? '2000'), fit: { s: 1, dy: 0, dx: 0, yaw: 0, roll: 0 } });
  let headFailNext = 0;
  const realModel = headModeller.model.bind(headModeller);
  headModeller.model = async (rq, o) => { if (headFailNext > 0) { headFailNext--; throw new Head3dError('quality', 'fake head failure (e2e)', false); } return realModel(rq, o); };
  const headDir = resolve(ROOT, 'apps/web/public/lab/head3d/e10');
  const head3dDeps = process.env.HEAD3D === '1' && existsSync(`${headDir}/r.glb`)
    ? { head3dModeller: headModeller,
        head3dDeriver: new FakeHead3dDeriver({ tiers: { r: readFileSync(`${headDir}/r.glb`), m: readFileSync(`${headDir}/m.glb`), s: readFileSync(`${headDir}/s.glb`) } }) }
    : {};
  const app = buildApp({ cfg, db, ping: async () => void (await pg.query('SELECT 1')), bridge: null, mailSender: new ConsoleMailSender(), mediaBackend: backend, figureGenerator: gen, ...head3dDeps });
  app.get('/dev-media/*', async (rq, reply) => {
    const o = backend.written.get((rq.params as { '*': string })['*']);
    if (!o) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Not found' });
    return reply.header('content-type', o.mime).header('cache-control', 'no-store').header('vary', 'Origin').send(o.bytes);
  });
  app.post('/dev-ctl/fail', async (rq) => { gen.failNext = Number((rq.query as { n?: string }).n ?? '1'); return { failNext: gen.failNext }; });
  app.post('/dev-ctl/head-fail', async (rq) => { headFailNext = Number((rq.query as { n?: string }).n ?? '1'); return { headFailNext }; });
  app.get('/dev-ctl/photos', async () => ({ seen: gen.seen }));
  await app.listen({ port: cfg.PORT, host: cfg.HOST });
  console.log(JSON.stringify({ msg: 'core dev:local ready', url: `http://127.0.0.1:${cfg.PORT}`, seededUsers: r.users, viewerId: seedId('user:viewer'), inviteCodes: invs }));
}
main().catch((e) => { console.error(e); process.exit(1); });
