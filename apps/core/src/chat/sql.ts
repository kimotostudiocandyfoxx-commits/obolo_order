import { sql, type SQL } from 'drizzle-orm';
import { CHAT_RETENTION_DAYS } from '@obolo/core-types';
import type { Db } from '../db/db';

/** the chat service's shared context: the database, the server clock (tests move it) and the media base for file URLs */
export interface ChatCtx {
  db: Db;
  clock: () => Date;
  mediaBase: string;
}

/** runs one raw SQL statement and returns its rows (node-postgres and PGlite both answer `{ rows }`) */
export async function rows<T = Record<string, unknown>>(db: Db, q: SQL): Promise<T[]> {
  const r = (await (db as unknown as { execute(q: SQL): Promise<unknown> }).execute(q)) as { rows?: T[] } | T[];
  return Array.isArray(r) ? r : (r.rows ?? []);
}

export const iso = (v: unknown): string => new Date(v as string | Date).toISOString();
export const isoOrNull = (v: unknown): string | null => (v == null ? null : iso(v));
export const str = (v: unknown): string => String(v);

/** the retention window (days) of the thread aliased `a`, as a SQL number (the numbers are constants of core-types: never user input) */
const retentionDays = (a: string): SQL =>
  sql.raw(`(CASE ${a}.type WHEN 'bati' THEN ${CHAT_RETENTION_DAYS.bati} WHEN 'group' THEN ${CHAT_RETENTION_DAYS.group} ELSE ${CHAT_RETENTION_DAYS.dm} END)`);
/** messages at or before this time are expired for the thread aliased `a` */
export const cutoffSql = (a: string, now: Date): SQL => sql`(${now.toISOString()}::timestamptz - ${retentionDays(a)} * interval '1 day')`;

/** a uuid parameter */
export const uid = (id: string): SQL => sql`${id}::uuid`;

/** a block in either direction between two uuid expressions */
export const blockedBetween = (x: SQL, y: SQL): SQL =>
  sql`EXISTS (SELECT 1 FROM blocks bk WHERE (bk.blocker_id = ${x} AND bk.blocked_id = ${y}) OR (bk.blocker_id = ${y} AND bk.blocked_id = ${x}))`;

/**
 * "this viewer may see message m": aliases m = messages, t = its thread, tm = the viewer's thread_members row.
 * Not expired (by time, no cron), sent after the viewer joined, not deleted-as-a-whole, and not from somebody the viewer is blocked with.
 */
export const visibleSql = (viewer: SQL, now: Date): SQL =>
  sql`(m.created_at > ${cutoffSql('t', now)} AND m.created_at >= tm.joined_at AND (m.sender_id IS NULL OR NOT ${blockedBetween(viewer, sql`m.sender_id`)}))`;

export const pairKeyOf = (a: string, b: string): string => {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? `${x}:${y}` : `${y}:${x}`;
};
export const otherOfPair = (key: string, me: string): string => key.split(':').find((x) => x !== me.toLowerCase()) ?? me;

/** stable JSON (sorted keys): the fingerprint of a request body for idempotency */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}
