import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { migrate } from '../src/db/migrate';
import type { Db } from '../src/db/db';
import * as schema from '../src/db/schema';
import { seedTest, seedId } from '../src/seed/seed';
import { seedChatTest } from '../src/seed/seedChat';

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
    FACE_PHOTO_ENABLED: process.env.FACE_PHOTO_ENABLED ?? 'false',
    LEGAL_GATE_L1_L12_PASSED: process.env.LEGAL_GATE_L1_L12_PASSED ?? 'false',
    LOG_LEVEL: process.env.LOG_LEVEL ?? 'info',
    CORS_ORIGINS: process.env.CORS_ORIGINS ?? '',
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
  const app = buildApp({ cfg, db, ping: async () => void (await pg.query('SELECT 1')), bridge: null });
  await app.listen({ port: cfg.PORT, host: cfg.HOST });
  console.log(JSON.stringify({ msg: 'core dev:local ready', url: `http://127.0.0.1:${cfg.PORT}`, seededUsers: r.users, viewerId: seedId('user:viewer'), hint: 'send header x-dev-user: <viewerId>' }));
  const stop = async () => { await app.close(); await pg.close(); process.exit(0); };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
