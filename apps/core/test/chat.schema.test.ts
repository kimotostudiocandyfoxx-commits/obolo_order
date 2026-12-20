import { getTableColumns, getTableName } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chatTables } from '../src/db/schema-chat';
import { DELETED_USER_CHAT_COLUMNS } from '../src/chat/maintenance';
import { idOf, makeDb } from './setup';

let h: Awaited<ReturnType<typeof makeDb>>;
beforeAll(async () => void (h = await makeDb()));
afterAll(async () => void (await h.pg.close()));

describe('chat schema (migration 0002)', () => {
  it('the Drizzle schema and the migrated chat tables have the same columns', async () => {
    for (const t of Object.values(chatTables)) {
      const name = getTableName(t);
      const cols = Object.values(getTableColumns(t)).map((c) => c.name).sort();
      const r = await h.sql.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = $1`, [name]);
      expect(r.rows.map((x) => x.column_name).sort(), name).toEqual(cols);
    }
  });
  it('every chat table has a test boolean column (NOT NULL, default false)', async () => {
    for (const t of Object.values(chatTables)) {
      const r = await h.sql.query<{ is_nullable: string; column_default: string; data_type: string }>(
        `SELECT is_nullable, column_default, data_type FROM information_schema.columns WHERE table_name = $1 AND column_name = 'test'`, [getTableName(t)]);
      expect(r.rows[0], getTableName(t)).toMatchObject({ is_nullable: 'NO', column_default: 'false', data_type: 'boolean' });
    }
  });
  it('the account-deletion list covers every column of every chat table that points at a user', async () => {
    const r = await h.sql.query<{ t: string; c: string }>(
      `SELECT tc.table_name AS t, kcu.column_name AS c FROM information_schema.table_constraints tc
         JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name
         JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY' AND ccu.table_name = 'users' AND tc.table_name IN ('threads', 'thread_members', 'messages', 'reports', 'blocks')`);
    const found = r.rows.map((x) => `${x.t}.${x.c}`).sort();
    expect(found).toEqual([...DELETED_USER_CHAT_COLUMNS].sort());
  });
  it('constraints: type / pair key shape, kinds, tombstone, report reasons', async () => {
    const q = (s: string, p: unknown[] = []) => h.sql.query(s, p);
    const u = idOf('cs-u');
    await q(`INSERT INTO users (id, display_name, kind, test) VALUES ($1, 'x', 'test', true)`, [u]);
    await expect(q(`INSERT INTO threads (id, type) VALUES ($1, 'dm')`, [idOf('cs-t1')])).rejects.toThrow(); // dm needs pair_key
    await expect(q(`INSERT INTO threads (id, type, pair_key) VALUES ($1, 'group', 'a:b')`, [idOf('cs-t2')])).rejects.toThrow();
    await expect(q(`INSERT INTO threads (id, type, name) VALUES ($1, 'group', NULL)`, [idOf('cs-t3')])).rejects.toThrow(); // group needs a name
    await q(`INSERT INTO threads (id, type, name, test) VALUES ($1, 'group', 'g', true)`, [idOf('cs-t4')]);
    await expect(q(`INSERT INTO messages (id, thread_id, kind, test) VALUES ($1, $2, 'sticker', true)`, [idOf('cs-m1'), idOf('cs-t4')])).rejects.toThrow();
    await expect(q(`INSERT INTO messages (id, thread_id, kind, text, test) VALUES ($1, $2, 'text', $3, true)`, [idOf('cs-m2'), idOf('cs-t4'), 'x'.repeat(2001)])).rejects.toThrow();
    await expect(q(`INSERT INTO messages (id, thread_id, kind, text, deleted_at, test) VALUES ($1, $2, 'text', 'still here', now(), true)`, [idOf('cs-m3'), idOf('cs-t4')])).rejects.toThrow(); // a tombstone holds no content
    await expect(q(`INSERT INTO reports (id, reason, test) VALUES ($1, 'rude', true)`, [idOf('cs-r1')])).rejects.toThrow();
  });
});
