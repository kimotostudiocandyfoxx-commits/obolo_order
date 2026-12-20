import { eq } from 'drizzle-orm';
import { loadConfig } from '../src/config';
import { connect, guardEnvironment } from '../src/db/db';
import { friendships, users } from '../src/db/schema';
import { seedId } from '../src/seed/seed';

/**
 * pnpm --filter @obolo/core link-old-user -- <old user uuid> [display name]
 * Test environment only. Makes the core row for ONE real old test account (same id) and makes it a dachi of the seeded ミオ and ソラ,
 * so that signing in with that account shows real friends. The core makes the row by itself on the first sign-in anyway; this adds the links.
 */
async function main() {
  if (process.env.CORE_ENV !== 'test') throw new Error('link-old-user runs only with CORE_ENV=test');
  const id = (process.argv[2] ?? '').toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw new Error('usage: link-old-user <old user uuid> [display name]');
  const name = process.argv[3] ?? 'テストユーザー';
  const cfg = loadConfig();
  const h = connect(cfg.DATABASE_URL);
  try {
    await guardEnvironment(h, 'test');
    await h.db.insert(users).values({ id, displayName: name, kind: 'member', test: false }).onConflictDoNothing();
    const [row] = await h.db.select({ id: users.id }).from(users).where(eq(users.id, id));
    if (!row) throw new Error('could not create the user');
    for (const key of ['mio', 'sola']) {
      const f = seedId(`user:${key}`);
      for (const [a, b] of [[id, f], [f, id]]) {
        await h.db.insert(friendships).values({ userId: a, friendId: b, status: 'mutual', test: true }).onConflictDoNothing();
      }
    }
    console.log(JSON.stringify({ msg: 'linked', user: id.slice(0, 8) }));
  } finally {
    await h.close();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
