import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadConfig } from '../src/config';
import { connect, guardEnvironment, migrate } from '../src/db/db';
import { assertSeedAllowed, seedTest } from '../src/seed/seed';
import { seedChatTest } from '../src/seed/seedChat';

/**
 * pnpm --filter @obolo/core seed
 * Fills the TEST database with fictional users and works. Refuses unless CORE_ENV=test, and unless the database itself is marked test.
 * Writes seed-media-manifest.json (which public file belongs under which bucket key) next to the repo's tmp output, never any secret.
 */
async function main() {
  assertSeedAllowed(process.env.CORE_ENV);
  const cfg = loadConfig();
  const h = connect(cfg.DATABASE_URL);
  try {
    await migrate(h.sql);
    await guardEnvironment(h, 'test'); // throws when the database belongs to CORE_ENV=real
    const publicDir = resolve(__dirname, '../../web/public');
    const r = await seedTest(h.db, { publicDir });
    const chat = await seedChatTest(h.db);
    const out = process.env.SEED_MANIFEST ?? join(process.cwd(), 'seed-media-manifest.json');
    writeFileSync(out, JSON.stringify(r.manifest, null, 2));
    console.log(JSON.stringify({ msg: 'seeded', users: r.users, works: r.works, media: r.media, friendships: r.friendships, chatThreads: chat.threads, chatMessages: chat.messages, manifest: out }));
  } finally {
    await h.close();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
