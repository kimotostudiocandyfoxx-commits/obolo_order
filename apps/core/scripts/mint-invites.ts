import { mintMain } from '../src/auth/mintCli';

/** ADMIN ONLY: pnpm --filter @obolo/core mint-invites -- --count 10 [--days 30] [--note "first 300"]  (see src/auth/mintCli.ts) */
mintMain().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
