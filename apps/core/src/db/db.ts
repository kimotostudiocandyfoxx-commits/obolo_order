import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import * as schema from './schema';
import { assertNoTestRows, ensureEnv, migrate, type SqlRunner } from './migrate';

/** both node-postgres (real) and PGlite (tests) fit this type: the app code only ever sees `Db` */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export { schema };

export interface DbHandle {
  db: Db;
  sql: SqlRunner;
  ping(): Promise<void>;
  close(): Promise<void>;
}

/** node-postgres pool as a DbHandle. Cloud SQL over the unix socket works through DATABASE_URL (?host=/cloudsql/...). */
export function connect(databaseUrl: string, poolMax = 10): DbHandle {
  const pool = new Pool({ connectionString: databaseUrl, max: poolMax, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5000 });
  const sql: SqlRunner = {
    exec: (text) => pool.query(text),
    query: async (text, params) => ({ rows: (await pool.query(text, params as unknown[])).rows }),
  };
  return {
    db: drizzle(pool, { schema }) as unknown as Db,
    sql,
    ping: async () => void (await pool.query('SELECT 1')),
    close: () => pool.end(),
  };
}

/** startup guard for a database: tables exist, it belongs to this CORE_ENV, and the real one holds no test rows */
export async function guardEnvironment(h: DbHandle, env: 'test' | 'real'): Promise<void> {
  await ensureEnv(h.sql, env);
  if (env === 'real') await assertNoTestRows(h.sql);
}

export { migrate };
