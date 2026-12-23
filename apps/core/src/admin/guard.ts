import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { adminAudit } from '../db/schema-account';
import { CoreError, notFound } from '../errors';

export interface AdminDeps { cfg: CoreConfig; db: Db; clock: () => Date }

const WINDOW_MS = 10 * 60_000;
const MAX_FAILS = 10;
const digest = (s: string) => createHash('sha256').update(s).digest();
const ipHashOf = (d: AdminDeps, ip: string) => createHmac('sha256', d.cfg.AUTH_PEPPER ?? 'admin').update(`adminip:${ip}`).digest('hex').slice(0, 32);

/**
 * The admin credential: header `x-admin-token`, compared in constant time with ADMIN_TOKEN. Without ADMIN_TOKEN the admin routes do not exist (404).
 * Ten wrong tries from one address in ten minutes lock THAT address out for the rest of the window (the token is long and random, so this is
 * only noise control); the lock is read from the audit table, so it holds across instances. Every wrong try and every admin action is a row there.
 */
export async function adminGate(d: AdminDeps, req: FastifyRequest): Promise<{ ipHash: string }> {
  const want = d.cfg.ADMIN_TOKEN;
  if (!want) throw notFound('Not found');
  const now = d.clock();
  const ih = ipHashOf(d, req.ip || 'unknown');
  const [r] = await d.db.select({ n: sql<number>`count(*)::int` }).from(adminAudit).where(and(eq(adminAudit.action, 'auth_failed'), eq(adminAudit.ipHash, ih), gt(adminAudit.at, new Date(now.getTime() - WINDOW_MS))));
  if ((r?.n ?? 0) >= MAX_FAILS) throw new CoreError('RATE_LIMITED', 'Too many wrong tries', undefined, { field: 'admin', reason: 'locked' });
  const got = req.headers['x-admin-token'];
  if (typeof got !== 'string' || !timingSafeEqual(digest(got), digest(want))) {
    await d.db.insert(adminAudit).values({ id: randomUUID(), at: now, action: 'auth_failed', ipHash: ih, test: d.cfg.CORE_ENV === 'test' });
    throw new CoreError('UNAUTHENTICATED', 'Admin login required');
  }
  return { ipHash: ih };
}

/** one row for what an admin did. `detail` holds ids, counts and short notes: never an e-mail address, a code or message text. */
export async function audit(d: AdminDeps, ipHash: string, action: string, target?: { type: string; id: string }, detail: Record<string, unknown> = {}): Promise<void> {
  await d.db.insert(adminAudit).values({ id: randomUUID(), at: d.clock(), action, targetType: target?.type ?? null, targetId: target?.id ?? null, detail, ipHash, test: d.cfg.CORE_ENV === 'test' });
}
