import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { MONEY_TEST_TABLES } from './schema-money';

/** the smallest thing both node-postgres and PGlite give us: run one SQL string (several statements allowed) */
export interface SqlRunner {
  exec(sql: string): Promise<unknown>;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export const MIGRATIONS_DIR = join(__dirname, '..', '..', 'migrations');

/**
 * Applies every `NNNN_name.sql` once, in name order, each in its own transaction. Repeatable: a second run changes nothing. A file that was
 * already applied but whose text changed is an error (migrations are never edited after applying).
 */
export async function migrate(db: SqlRunner, dir: string = MIGRATIONS_DIR): Promise<{ applied: string[] }> {
  await db.exec(`CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, sha256 text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Map((await db.query<{ name: string; sha256: string }>('SELECT name, sha256 FROM _migrations')).rows.map((r) => [r.name, r.sha256]));
  const files = readdirSync(dir).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  const applied: string[] = [];
  for (const f of files) {
    const text = readFileSync(join(dir, f), 'utf8');
    const sha = createHash('sha256').update(text).digest('hex');
    if (done.has(f)) {
      if (done.get(f) !== sha) throw new Error(`Migration ${f} was changed after it was applied`);
      continue;
    }
    await db.exec(`BEGIN;\n${text}\nINSERT INTO _migrations (name, sha256) VALUES ('${f}', '${sha}');\nCOMMIT;`);
    applied.push(f);
  }
  return { applied };
}

/** records which world this database belongs to; a mismatch later is a startup error */
export async function ensureEnv(db: SqlRunner, env: 'test' | 'real'): Promise<void> {
  const r = await db.query<{ value: string }>(`SELECT value FROM core_meta WHERE key = 'env'`);
  if (r.rows.length === 0) {
    await db.query(`INSERT INTO core_meta (key, value) VALUES ('env', $1)`, [env]);
    return;
  }
  if (r.rows[0].value !== env) throw new Error(`This database belongs to CORE_ENV=${r.rows[0].value}, not ${env}`);
}

/** the real environment must never hold test rows (checked at startup) */
export async function assertNoTestRows(db: SqlRunner): Promise<void> {
  for (const t of ['users', 'works', 'collects', 'collect_folders', 'saturn_seen', 'saturn_oshi_genres', 'member_oshi', 'placements', 'media', 'plazas', 'friendships', 'threads', 'thread_members', 'messages', 'reports', 'face_consents', 'figure_jobs', 'head3d_jobs', 'auth_identities', 'login_codes', 'invites', 'friend_codes', 'sessions', 'account_codes', 'email_recoveries', 'admin_audit', ...MONEY_TEST_TABLES]) {
    const r = await db.query<{ n: string }>(`SELECT count(*)::text AS n FROM ${t} WHERE test`);
    if (Number(r.rows[0].n) > 0) throw new Error(`The real environment holds test rows in ${t}`);
  }
}
