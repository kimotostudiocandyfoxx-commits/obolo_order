import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../config';
import { Database } from '../db/db';
import { runMigrations } from '../db/migrate';
import { AccountService } from './account.service';

/**
 * client 2026-12-09 (アカウントをけす / データをうけとる) on a real Postgres with every migration: the deletion runs
 * through the foreign keys, keeps the other member's own rows and the money records, and empties the member's row.
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/obolo npx vitest run src/users/account.pg.test.ts
 */
const URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!URL)('account export and deletion (Postgres)', () => {
  let db: Database;
  let s: AccountService;
  let me = '';
  let friend = '';
  const kv = new Map<string, string>();
  const q = async <T = Record<string, unknown>>(x: ReturnType<typeof sql>) => ((await db.write.execute(x)) as unknown as { rows: T[] }).rows;
  const count = async (t: string, where: ReturnType<typeof sql>) => Number((await q<{ n: string }>(sql`SELECT count(*)::text AS n FROM ${sql.raw(t)} WHERE ${where}`))[0].n);
  const user = async (name: string) =>
    (await q<{ id: string }>(sql`INSERT INTO users (email, handle, display_name, onboarding_json) VALUES (${`${name}@acct.test`}, ${`acct_${name}`}, ${name}, '{"birthYear":2008,"dj_booth":"{}"}'::jsonb) RETURNING id`))[0].id;
  const wipe = async () => {
    const mine = sql`(SELECT id FROM users WHERE email LIKE '%@acct.test' OR email LIKE 'deleted-%@deleted.obolo.invalid')`;
    await db.write.execute(sql`DELETE FROM follows WHERE follower_id IN ${mine} OR followee_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM bati_talk_messages WHERE user_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM bati_rooms WHERE user_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM dachi_messages WHERE sender_id IN ${mine} OR recipient_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM mana_ledger WHERE user_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM wallets WHERE user_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM users WHERE id IN ${mine}`);
  };

  beforeAll(async () => {
    db = new Database({ DATABASE_URL: URL!, DB_POOL_MAX: 3 } as AppConfig);
    await runMigrations(db.primaryPool);
    await wipe();
    me = await user('me');
    friend = await user('friend');
    await db.write.execute(sql`INSERT INTO follows (follower_id, followee_id) VALUES (${me}, ${friend}), (${friend}, ${me})`);
    await db.write.execute(sql`INSERT INTO bati_rooms (id, user_id, kind, title) VALUES ('room-1', ${me}, 'song', '曲の部屋')`);
    await db.write.execute(sql`INSERT INTO bati_talk_messages (user_id, talk_id, id, talk_at, pos, who, body) VALUES (${me}, 'room-1', 'm1', now(), 0, 'me', '{"text":"夜っぽい曲"}'::jsonb)`);
    const kvStore = { get: async (k: string) => kv.get(k) ?? null, set: async (k: string, v: string) => void kv.set(k, v), incr: async () => 1, del: async () => undefined };
    s = new AccountService(db, kvStore as never, { SESSION_TTL_DAYS: 30 } as AppConfig);
  });
  afterAll(async () => {
    await wipe();
    await db.close();
  });

  it('the export holds their own rooms and talks', async () => {
    const e = await s.exportData(me);
    expect(e.format).toBe('obolo-export-1');
    expect(e.batiRooms).toHaveLength(1);
    expect(e.batiTalks).toHaveLength(1);
    expect(JSON.stringify(e.profile)).not.toContain('stripe');
  });

  it('deletion goes through the foreign keys and keeps the friend', async () => {
    const r = await s.deleteAccount(me);
    expect(r.deleted).toBe(true);
    expect(await count('bati_rooms', sql`user_id = ${me}`)).toBe(0);
    expect(await count('bati_talk_messages', sql`user_id = ${me}`)).toBe(0);
    expect(await count('follows', sql`follower_id = ${me} OR followee_id = ${me}`)).toBe(0);
    const [row] = await q<{ email: string; display_name: string; deleted_at: string | null }>(sql`SELECT email, display_name, deleted_at FROM users WHERE id = ${me}`);
    expect(row.email).toMatch(/@deleted\.obolo\.invalid$/);
    expect(row.display_name).toBe('（退会したメンバー）');
    expect(row.deleted_at).not.toBeNull();
    expect(await count('users', sql`id = ${friend} AND deleted_at IS NULL`)).toBe(1);
    expect(kv.get(`deleted:${me}`)).toBe('1');
    await expect(s.deleteAccount(me)).rejects.toBeTruthy();
  });
});
