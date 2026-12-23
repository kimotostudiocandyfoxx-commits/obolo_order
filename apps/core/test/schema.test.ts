import { getTableColumns, getTableName } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertNoTestRows, ensureEnv, migrate } from '../src/db/migrate';
import { allTables } from '../src/db/schema';
import { moneyTables } from '../src/db/schema-money';
import { idOf, makeDb } from './setup';

let h: Awaited<ReturnType<typeof makeDb>>;
beforeAll(async () => void (h = await makeDb()));
afterAll(async () => void (await h.pg.close()));

describe('migrations', () => {
  it('apply on an empty database and are repeatable', async () => {
    const again = await migrate(h.sql);
    expect(again.applied).toEqual([]);
    const r = await h.sql.query<{ name: string }>('SELECT name FROM _migrations ORDER BY name');
    const names = r.rows.map((x) => x.name);
    expect(names.slice(0, 3)).toEqual(['0000_init.sql', '0001_friends_only.sql', '0002_chat.sql']);
    expect(names).toContain('0003_money.sql');
  });
  it('the Drizzle schema and the migrated tables have the same columns', async () => {
    for (const t of [...Object.values(allTables), ...Object.values(moneyTables)]) {
      const name = getTableName(t);
      const cols = Object.values(getTableColumns(t)).map((c) => c.name).sort();
      const r = await h.sql.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = $1`, [name]);
      expect(r.rows.map((x) => x.column_name).sort(), name).toEqual(cols);
    }
  });
  it('the M1 tables exist, M2 (0003) adds the money tables, and 0012 adds Bluena, and nothing from buying exists yet (chat tables: chat.schema.test.ts)', async () => {
    const r = await h.sql.query<{ table_name: string }>(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`);
    const have = r.rows.map((x) => x.table_name);
    for (const t of ['_migrations', 'blocks', 'core_meta', 'events', 'friendships', 'head_assets', 'media', 'plazas', 'users', 'work_versions', 'works']) expect(have, t).toContain(t);
    for (const t of ['accounts', 'cost_events', 'ledger_entries', 'ledger_txs', 'making_jobs', 'renewals', 'storage_bills', 'storage_days']) expect(have, t).toContain(t);
    // stage 3A (migration 0012) adds Bluena's own tables; nothing else with those words may appear
    expect(have.filter((t) => /collect|folder/.test(t)).sort()).toEqual(['collect_folder_items', 'collect_folders', 'collect_lists', 'collects']);
    for (const gone of ['purchases', 'payouts', 'charges', 'subscriptions']) expect(have, gone).not.toContain(gone);
  });
  it('a work has no planet column (derived from kind) and a posted_at', async () => {
    const r = await h.sql.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'works'`);
    const names = r.rows.map((x) => x.column_name);
    expect(names).not.toContain('planet');
    expect(names).toContain('posted_at');
  });
});

describe('constraints', () => {
  const bad = (sql: string, params: unknown[] = []) => h.sql.query(sql, params);
  it('a test-kind user must be a test row, and only those', async () => {
    await expect(bad(`INSERT INTO users (id, display_name, kind, test) VALUES ($1, 'a', 'test', false)`, [idOf('t1')])).rejects.toThrow();
    await expect(bad(`INSERT INTO users (id, display_name, kind, test) VALUES ($1, 'a', 'member', true)`, [idOf('t2')])).rejects.toThrow();
    await bad(`INSERT INTO users (id, display_name, kind, test) VALUES ($1, 'ok', 'test', true)`, [idOf('t3')]);
  });
  it('handle rule, price 0 or 8, kind list, oshi at most 8', async () => {
    const u = idOf('t3');
    await expect(bad(`INSERT INTO users (id, display_name, handle) VALUES ($1, 'x', 'AB')`, [idOf('t4')])).rejects.toThrow();
    await expect(bad(`INSERT INTO works (id, owner_id, kind, title, price_yen, test) VALUES ($1, $2, 'art', 't', 9, true)`, [idOf('w1'), u])).rejects.toThrow();
    await expect(bad(`INSERT INTO works (id, owner_id, kind, title, test) VALUES ($1, $2, 'planet', 't', true)`, [idOf('w2'), u])).rejects.toThrow();
    const nine = JSON.stringify(Array.from({ length: 9 }, (_, i) => ({ categoryId: 'c', word: String(i) })));
    await expect(bad(`INSERT INTO plazas (user_id, planet, oshi, test) VALUES ($1, 'jupiter', $2::jsonb, true)`, [u, nine])).rejects.toThrow();
  });
  it('the environment mark: a database belongs to one CORE_ENV; the real one holds no test rows', async () => {
    await ensureEnv(h.sql, 'test');
    await expect(ensureEnv(h.sql, 'real')).rejects.toThrow(/belongs to CORE_ENV=test/);
    await expect(assertNoTestRows(h.sql)).rejects.toThrow(/test rows in users/);
  });
});
