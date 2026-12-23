import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { hmac, sessionHash } from '../auth/native';
import type { MailSender } from '../auth/mail';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { sessions } from '../db/schema';
import { accountCodes } from '../db/schema-account';
import { CoreError } from '../errors';
import { recordEvent } from '../obs/events';
import { rows, uid } from '../chat/sql';

/** what the account routes need (the same shape as the login deps, so `hmac` is the one login uses) */
export interface AccountDeps {
  cfg: CoreConfig;
  db: Db;
  clock: () => Date;
  mail: MailSender;
  onMailError?: (e: unknown) => void;
}

export const FRESH_MS = 10 * 60_000; // a login or a re-confirmation this recent counts as "just now"
const HOUR = 3_600_000;
const MAX_ATTEMPTS = 5;
const sameHex = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** at most `max` events of `type` by this actor in the window; the event is recorded when allowed. Counted from `events` (data.t = server clock ms). */
export async function allow(d: Pick<AccountDeps, 'db' | 'clock'>, type: string, actorId: string, test: boolean, max: number, windowMs = HOUR): Promise<void> {
  const now = d.clock().getTime();
  const [r] = await rows<{ n: string }>(d.db, sql`SELECT count(*)::text AS n FROM events WHERE type = ${type} AND actor_id = ${uid(actorId)} AND (data->>'t')::bigint > ${now - windowMs}`);
  if (Number(r?.n ?? 0) >= max) throw new CoreError('RATE_LIMITED', 'Too many tries. Please wait a while', undefined, { field: 'rate', reason: 'too_many' });
  await recordEvent(d.db, { actorId, type, data: { t: now }, test });
}

export const bearerOf = (req: FastifyRequest): string | null => {
  const h = req.headers.authorization ?? '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
};

/** has the member logged in, or proved their address again, in the last 10 minutes? (the test environment's dev login has no session: always true there) */
export async function isFresh(d: Pick<AccountDeps, 'cfg' | 'db' | 'clock'>, req: FastifyRequest, userId: string): Promise<boolean> {
  const token = bearerOf(req);
  if (!token) return d.cfg.devAuth;
  const [s] = await d.db.select({ createdAt: sessions.createdAt, reauthAt: sessions.reauthAt }).from(sessions).where(and(eq(sessions.tokenHash, sessionHash(token)), eq(sessions.userId, userId), isNull(sessions.revokedAt))).limit(1);
  if (!s) return false;
  const last = Math.max(s.createdAt.getTime(), s.reauthAt?.getTime() ?? 0);
  return d.clock().getTime() - last <= FRESH_MS;
}
export async function requireFresh(d: Pick<AccountDeps, 'cfg' | 'db' | 'clock'>, req: FastifyRequest, userId: string): Promise<void> {
  if (!(await isFresh(d, req, userId))) throw new CoreError('FORBIDDEN', 'Please confirm your e-mail address first', undefined, { field: 'auth', reason: 'reauth_required' });
}

/** a new code for (member, purpose); older unused ones stop working. Returns the plain code (to be mailed, never stored). */
export async function issueCode(d: AccountDeps, o: { userId: string; purpose: 'reauth' | 'email_change'; targetHash: string; targetHint: string | null; test: boolean }): Promise<string> {
  const now = d.clock();
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await d.db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await t.update(accountCodes).set({ consumedAt: now }).where(and(eq(accountCodes.userId, o.userId), eq(accountCodes.purpose, o.purpose), isNull(accountCodes.consumedAt)));
    await t.insert(accountCodes).values({
      id: randomUUID(), userId: o.userId, purpose: o.purpose, targetHash: o.targetHash, targetHint: o.targetHint, codeHash: hmac(d, 'acode', `${o.userId}:${o.purpose}:${o.targetHash}:${code}`),
      createdAt: now, expiresAt: new Date(now.getTime() + d.cfg.AUTH_CODE_TTL_SECONDS * 1000), test: o.test,
    });
  });
  return code;
}

/** checks a typed code against the newest live one for (member, purpose, target); a wrong try counts, five wrong tries kill the code */
export async function consumeCode(d: AccountDeps, o: { userId: string; purpose: 'reauth' | 'email_change'; targetHash: string; code: string }): Promise<boolean> {
  const now = d.clock();
  if (!/^\d{6}$/.test(o.code)) return false;
  return d.db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await t.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`acode:${o.userId}`}, 0))`);
    const [c] = await t.select().from(accountCodes).where(and(eq(accountCodes.userId, o.userId), eq(accountCodes.purpose, o.purpose), isNull(accountCodes.consumedAt), gt(accountCodes.expiresAt, now))).orderBy(desc(accountCodes.createdAt)).limit(1);
    if (!c || c.attempts >= MAX_ATTEMPTS) return false;
    const ok = c.targetHash === o.targetHash && sameHex(c.codeHash, hmac(d, 'acode', `${o.userId}:${o.purpose}:${o.targetHash}:${o.code}`));
    if (!ok) {
      const attempts = c.attempts + 1;
      await t.update(accountCodes).set({ attempts, consumedAt: attempts >= MAX_ATTEMPTS ? now : null }).where(eq(accountCodes.id, c.id));
      return false; // committed: the failed try counts
    }
    await t.update(accountCodes).set({ consumedAt: now }).where(eq(accountCodes.id, c.id));
    return true;
  });
}

export const badCode = () => new CoreError('BAD_REQUEST', 'Invalid or expired code', undefined, { field: 'code', reason: 'invalid_code' });
