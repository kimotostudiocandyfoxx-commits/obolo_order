import { getTableColumns, getTableName } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { collectTables } from '../src/db/schema-collect';
import { makeDb } from './setup';

let h: Awaited<ReturnType<typeof makeDb>>;
beforeAll(async () => void (h = await makeDb()));
afterAll(async () => void (await h.pg.close()));

describe('Bluena schema (migration 0012)', () => {
  it('the Drizzle schema and the migrated tables have the same columns, and every table has a test column', async () => {
    for (const t of Object.values(collectTables)) {
      const name = getTableName(t);
      const cols = Object.values(getTableColumns(t)).map((c) => c.name).sort();
      const r = await h.sql.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = $1`, [name]);
      expect(r.rows.map((x) => x.column_name).sort(), name).toEqual(cols);
      expect(cols, name).toContain('test');
    }
  });
});
