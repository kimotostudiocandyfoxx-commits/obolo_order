import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { migrate } from '../src/db/migrate';
import type { Db } from '../src/db/db';
import * as schema from '../src/db/schema';
import { ConsoleMailSender } from '../src/auth/mail';
import { mintInvites } from '../src/auth/invites';
import { seedTest, seedId } from '../src/seed/seed';
import { seedChatTest } from '../src/seed/seedChat';
import { eq } from 'drizzle-orm';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FakeMediaBackend } from '../src/media/backend';
import { FakeFigureGenerator } from '../src/figure/fake';

/**
 * pnpm --filter @obolo/core dev:local
 * The whole core on this machine with NO Postgres install and NO Docker: an in-process Postgres (PGlite), all migrations, the fictional test
 * seed, dev auth (`x-dev-user: <uuid>`). Data is in memory and gone when the process stops, unless PGLITE_DIR names a folder to keep it.
 * Always CORE_ENV=test with fictional people; it listens on 127.0.0.1 only. Profile writing is switched ON here (the lab needs it); the
 * face flags stay OFF unless you set them yourself. Never a production path.
 */
async function main() {
  const cfg = loadConfig({
    CORE_ENV: 'test',
    CORE_DEV_AUTH: 'on',
    DATABASE_URL: 'pglite://local',
    PORT: process.env.PORT ?? '8081',
    HOST: '127.0.0.1',
    PROFILE_WRITE_ENABLED: process.env.PROFILE_WRITE_ENABLED ?? 'true',
    // stage 3A: Bluena collect + folders and placed items are ON here (the local lab and its e2e need them); both stay OFF by default everywhere else
    COLLECT_CORE_ENABLED: process.env.COLLECT_CORE_ENABLED ?? 'true',
    PLACE_CORE_ENABLED: process.env.PLACE_CORE_ENABLED ?? 'true',
    FACE_PHOTO_ENABLED: process.env.FACE_PHOTO_ENABLED ?? 'false',
    LEGAL_GATE_L1_L12_PASSED: process.env.LEGAL_GATE_L1_L12_PASSED ?? 'false',
    // e-mail login for the lab: the code is PRINTED in this terminal (console mail sender); never a real mail
    AUTH_NATIVE_ENABLED: process.env.AUTH_NATIVE_ENABLED ?? 'true',
    AUTH_SIGNUP_ENABLED: process.env.AUTH_SIGNUP_ENABLED ?? 'true',
    AUTH_PEPPER: process.env.AUTH_PEPPER ?? 'dev-local-pepper-not-a-secret-0123456789',
    AUTH_RESEND_SECONDS: process.env.AUTH_RESEND_SECONDS ?? '10',
    LOG_LEVEL: process.env.LOG_LEVEL ?? 'info',
    CORS_ORIGINS: process.env.CORS_ORIGINS ?? '',
    // the face figure job (stage 2B): ON here with the FAKE generator (no network, no key); it still needs the two face flags above. Finished files are served from memory at /dev-media/.
    FACE_FIGURE_ENABLED: process.env.FACE_FIGURE_ENABLED ?? 'true',
    FIGURE_GENERATOR: 'fake',
    FIGURE_TOTAL_CAP_YEN: process.env.FIGURE_TOTAL_CAP_YEN ?? '1000',
    FIGURE_FAKE_DELAY_MS: process.env.FIGURE_FAKE_DELAY_MS ?? '4000',
    FIGURE_FAKE_FAIL: process.env.FIGURE_FAKE_FAIL ?? 'false',
    MEDIA_PUBLIC_BASE: `http://127.0.0.1:${process.env.PORT ?? '8081'}/dev-media`,
  });
  const pg = new PGlite(process.env.PGLITE_DIR || undefined);
  const sql = {
    exec: (t: string) => pg.exec(t),
    query: async <T = Record<string, unknown>>(t: string, p?: unknown[]) => ({ rows: (await pg.query<T>(t, p)).rows }),
  };
  await migrate(sql);
  const db = drizzle(pg, { schema }) as unknown as Db;
  const r = await seedTest(db, { publicDir: null });
  await seedChatTest(db);
  // the fictional friends get a look (adult face + round sunglasses + animal ears) so the Moon chat can show friends' profiles; the viewer stays without a profile
  const EARS = ['dog', 'cat', 'bear', 'rabbit', 'sheep', 'wolf', 'panda', 'tiger'];
  const seeded = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.test, true));
  let n = 0;
  for (const u of seeded.sort((a, b) => a.id.localeCompare(b.id))) {
    if (u.id === seedId('user:viewer')) continue;
    await db.update(schema.users).set({ robeStyle: n % 2 ? 'full' : 'whitish', avatarKind: 'face', avatarId: null, glassesId: 'round', glassesWear: 'eyes', earsId: EARS[n % EARS.length], profileCompletedAt: new Date() }).where(eq(schema.users.id, u.id));
    n++;
  }
  const invs = await mintInvites(db, { pepper: cfg.AUTH_PEPPER!, count: 3, now: new Date(), note: 'dev:local', test: true });
  // uploads in the local lab: the presigned URL points at this process (PUT /dev-upload/<key>), the object is kept in memory and served from /dev-media/ (no R2, no network)
  class DevBackend extends FakeMediaBackend {
    async presignPut(key: string): Promise<string> { return `http://127.0.0.1:${cfg.PORT}/dev-upload/${key}`; }
  }
  const backend = new DevBackend();
  // the fixed synthetic figure the fake generator "makes": one of the lab's drawn chibis (fictional)
  const figDir = resolve(__dirname, '../../web/public/lab/chibi2d');
  const figure = existsSync(`${figDir}/e01.webp`) && existsSync(`${figDir}/e01-t.webp`) ? { full: readFileSync(`${figDir}/e01.webp`), thumb: readFileSync(`${figDir}/e01-t.webp`) } : undefined;
  const app = buildApp({ cfg, db, ping: async () => void (await pg.query('SELECT 1')), bridge: null, mailSender: new ConsoleMailSender(), mediaBackend: backend, figureGenerator: new FakeFigureGenerator({ delayMs: cfg.FIGURE_FAKE_DELAY_MS, fail: cfg.FIGURE_FAKE_FAIL, figure }) });
  // a synthetic picture / song put by the lab or its e2e: the probe result is what a real store would report for the app's export preset (512x512 webp, 20 s audio)
  // (image/webp and image/jpeg are already Buffer parsers of the figure routes; the app's body limit is 64 KB, enough for the lab's small synthetic pictures; songs need their own parser)
  app.addContentTypeParser(['audio/mp4'], { parseAs: 'buffer', bodyLimit: 4_000_000 }, (_req, body, done) => done(null, body));
  app.put('/dev-upload/*', async (req, reply) => {
    const key = (req.params as { '*': string })['*'];
    const mime = String(req.headers['content-type'] ?? '').split(';')[0];
    const bytes = req.body as Buffer;
    if (!Buffer.isBuffer(bytes)) return reply.status(400).send({ code: 'BAD_REQUEST', message: 'A file body is needed' });
    backend.put(key, { bytes: bytes.length, meta: mime.startsWith('audio/') ? { mime, seconds: 20, audioBitrate: 96_000 } : { mime, width: 512, height: 512, hasExif: false } });
    backend.written.set(key, { bytes, mime });
    return reply.status(200).send({ ok: true });
  });
  app.get('/dev-media/*', async (req, reply) => {
    const o = backend.written.get((req.params as { '*': string })['*']);
    if (!o) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Not found' });
    // Vary: Origin always, so a copy cached from a plain <img> (no Origin) is never reused for the recolour's CORS request (R2 / the CDN needs the same rule)
    return reply.header('content-type', o.mime).header('cache-control', 'public, max-age=60').header('vary', 'Origin').send(o.bytes);
  });
  await app.listen({ port: cfg.PORT, host: cfg.HOST });
  console.log(JSON.stringify({ msg: 'core dev:local ready', url: `http://127.0.0.1:${cfg.PORT}`, seededUsers: r.users, viewerId: seedId('user:viewer'), inviteCodes: invs, hint: 'send header x-dev-user: <viewerId>, or log in with POST /v1/auth/code/request + /verify (the code is printed here)' }));
  const stop = async () => { await app.close(); await pg.close(); process.exit(0); };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
