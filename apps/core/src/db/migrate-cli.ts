import { loadAdminConfig } from '../config';
import { connect, guardEnvironment, migrate } from './db';

/** `pnpm --filter @obolo/core db:migrate`: applies the migrations to DATABASE_URL (never anything else) */
async function main() {
  const cfg = loadAdminConfig();
  const h = connect(cfg.DATABASE_URL);
  try {
    const r = await migrate(h.sql);
    await guardEnvironment(h, cfg.CORE_ENV);
    console.log(JSON.stringify({ msg: 'migrations', env: cfg.CORE_ENV, applied: r.applied }));
  } finally {
    await h.close();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
