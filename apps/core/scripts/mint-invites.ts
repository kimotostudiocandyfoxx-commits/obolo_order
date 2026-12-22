import { loadConfig } from '../src/config';
import { connect } from '../src/db/db';
import { mintInvites } from '../src/auth/invites';

/**
 * ADMIN ONLY (no public endpoint exists): pnpm --filter @obolo/core mint-invites -- --count 10 [--days 30] [--note "first 300"]
 * Needs the same environment as the server (DATABASE_URL, CORE_ENV, AUTH_PEPPER). Prints the codes ONCE; only their HMAC is stored, so a
 * lost code cannot be shown again (mint another). Hand each code to ONE person over a channel you trust.
 */
function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
async function main() {
  const cfg = loadConfig();
  if (!cfg.AUTH_PEPPER) throw new Error('AUTH_PEPPER is required (the invites are stored as HMAC with it)');
  const h = connect(cfg.DATABASE_URL);
  try {
    const codes = await mintInvites(h.db, {
      pepper: cfg.AUTH_PEPPER, count: Number(arg('count') ?? 1), now: new Date(), expiresInDays: arg('days') ? Number(arg('days')) : undefined,
      note: arg('note'), test: cfg.CORE_ENV === 'test',
    });
    for (const c of codes) console.log(c);
  } finally {
    await h.close();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
