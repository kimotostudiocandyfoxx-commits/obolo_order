import { inArray, isNull, notInArray, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import type { Database } from '../db/db';
import { users } from '../db/schema';
import { loadConfig } from '../config';
import type { TesterConfig } from '../users/tester';

/**
 * Client 2026-12-04: the testers' makings are left out of the daily mana check and the price refinement — a tester redoes
 * the first look and the days on purpose, so their costs are not what a member's making costs. The testers are the
 * server's allowlist (TESTER_EMAILS / TESTER_ACCOUNT_IDS, users/tester.ts), looked up as account ids.
 */
const split = (v: string | undefined) =>
  (v ?? '')
    .split(/[,;\s]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

export async function testerUserIds(db: Database, cfg?: TesterConfig): Promise<string[]> {
  let c: TesterConfig = cfg ?? {};
  if (!cfg) {
    try {
      c = loadConfig();
    } catch {
      c = {};
    }
  }
  const emails = split(c.TESTER_EMAILS);
  const ids = split(c.TESTER_ACCOUNT_IDS).filter((x) => /^[0-9a-f-]{36}$/.test(x));
  if (!emails.length && !ids.length) return [];
  const conds: SQL[] = [];
  if (emails.length) conds.push(inArray(sql`lower(${users.email})`, emails));
  if (ids.length) conds.push(inArray(users.id, ids));
  const rows = await db.read.select({ id: users.id }).from(users).where(or(...conds));
  return rows.map((r) => r.id);
}

/** a row not made by a tester (a row with no member counts) */
export const notTester = (col: AnyColumn, ids: readonly string[]): SQL | undefined => (ids.length ? or(isNull(col), notInArray(col, [...ids])) : undefined);
