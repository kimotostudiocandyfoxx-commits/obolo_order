import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../config';
import { Database } from '../db/db';
import { DachiGroupService } from './dachi-group.service';

/**
 * Group talks' own SQL (membership, lines since joining, unread counts, blocks) on a real Postgres with every migration
 * applied (0072_dachi_groups). Skipped without one:
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/obolo npx vitest run src/dachi/dachi-group.pg.test.ts
 */
const URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!URL)('group talks on Postgres (client 2026-12-08)', () => {
  let db: Database;
  let s: DachiGroupService;
  const pushes: string[] = [];
  const user = async (name: string) => {
    const r = (await db.write.execute(sql`INSERT INTO users (email, handle, display_name) VALUES (${`${name}@group.test`}, ${`gr_${name}`}, ${name}) RETURNING id`)) as unknown as { rows: { id: string }[] };
    return r.rows[0].id;
  };
  const clean = async () => {
    const mine = sql`(SELECT id FROM users WHERE email LIKE '%@group.test')`;
    await db.write.execute(sql`DELETE FROM dachi_messages WHERE sender_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM dachi_group_members WHERE user_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM dachi_groups WHERE created_by IN ${mine}`);
    await db.write.execute(sql`DELETE FROM user_blocks WHERE blocker_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@group.test'`);
  };

  beforeAll(async () => {
    db = new Database({ DATABASE_URL: URL!, DB_POOL_MAX: 2 } as AppConfig);
    await clean();
    const voice = {
      isDachi: async () => true,
      makeRow: async (_u: string, base: Record<string, unknown>, body: { text: string }) => ({ row: { ...base, kind: 'text', workJson: { text: body.text } } }),
      toView: (userId: string, r: { id: string; senderId: string; workJson: { text: string }; createdAt: Date }) => ({ id: r.id, fromMe: r.senderId === userId, text: r.workJson.text, read: true, createdAt: r.createdAt.toISOString() }),
    };
    s = new DachiGroupService(db, voice as never, { notify: async (to: string) => void pushes.push(to) } as never);
  });
  afterAll(async () => {
    await clean();
    await db.close();
  });

  it('makes, talks, counts, leaves', async () => {
    const [a, b, c] = [await user('a'), await user('b'), await user('c')];
    const g = await s.create(a, { name: '月見部', memberIds: [b] });
    expect(g.members).toHaveLength(2);
    await s.send(a, g.id, { text: 'まえ' } as never);
    await s.invite(b, g.id, { userIds: [c] });
    await s.send(b, g.id, { text: 'こんばんは' } as never);
    // c came in after the first line: sees only the second
    expect((await s.messages(c, g.id)).map((m) => m.text)).toEqual(['こんばんは']);
    expect((await s.get(c, g.id)).unread).toBe(1);
    expect((await s.get(a, g.id)).unread).toBe(1);
    await s.markRead(a, g.id);
    expect((await s.get(a, g.id)).unread).toBe(0);
    // a block hides b's lines from c, and c's count with them
    await db.write.execute(sql`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (${c}, ${b})`);
    expect((await s.messages(c, g.id)).length).toBe(0);
    expect((await s.get(c, g.id)).unread).toBe(0);
    expect((await s.list(a)).map((x) => x.id)).toContain(g.id);
    // the 管理者 leaves: b (in first after a) takes over
    await s.remove(a, g.id, a);
    expect((await s.get(b, g.id)).admin).toBe(true);
    expect((await s.list(a)).map((x) => x.id)).not.toContain(g.id);
    // asked in again: back, from now on
    await s.invite(b, g.id, { userIds: [a] });
    expect((await s.messages(a, g.id)).length).toBe(0);
  });
});
