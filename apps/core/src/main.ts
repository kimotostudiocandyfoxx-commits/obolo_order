import { loadConfig } from './config';
import { buildApp } from './app';
import { connect, guardEnvironment, migrate } from './db/db';

async function main() {
  const cfg = loadConfig();
  const h = connect(cfg.DATABASE_URL);
  // Cloud Run starts several instances; the migration runner is idempotent, but real environments migrate by hand (db:migrate)
  if (cfg.CORE_ENV === 'test') await migrate(h.sql);
  await guardEnvironment(h, cfg.CORE_ENV);
  const app = buildApp({ cfg, db: h.db, ping: h.ping });
  const stop = async () => {
    await app.close();
    await h.close();
    process.exit(0);
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  await app.listen({ port: cfg.PORT, host: cfg.HOST });
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
