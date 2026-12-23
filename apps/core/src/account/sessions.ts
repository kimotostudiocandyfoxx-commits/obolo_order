import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { sessionHash } from '../auth/native';
import type { Db } from '../db/db';
import { sessions } from '../db/schema';

/** the short public id of a session (the first 16 characters of its token hash): enough to name it in a revoke call, useless as a credential */
export const sessionPublicId = (tokenHash: string): string => tokenHash.slice(0, 16);

export interface SessionItem { id: string; device: string | null; createdAt: string; lastUsedAt: string | null; current: boolean }

/** the member's live sessions, newest first */
export async function listSessions(db: Db, userId: string, now: Date, currentToken: string | null): Promise<SessionItem[]> {
  const cur = currentToken ? sessionHash(currentToken) : null;
  const rs = await db.select().from(sessions).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), gt(sessions.expiresAt, now))).orderBy(desc(sessions.createdAt)).limit(50);
  return rs.map((s) => ({ id: sessionPublicId(s.tokenHash), device: s.device, createdAt: s.createdAt.toISOString(), lastUsedAt: s.lastUsedAt?.toISOString() ?? null, current: s.tokenHash === cur }));
}

/** revokes one of the member's own sessions by its public id; false when there is none (someone else's id is the same answer) */
export async function revokeSessionById(db: Db, userId: string, id: string, now: Date): Promise<boolean> {
  const r = await db.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), sql`left(${sessions.tokenHash}, 16) = ${id}`)).returning({ h: sessions.tokenHash });
  return r.length > 0;
}

/** revokes every live session of the member, except the one named (when `exceptToken` is given). Returns how many. */
export async function revokeAllSessions(db: Db, userId: string, now: Date, exceptToken?: string | null): Promise<number> {
  const keep = exceptToken ? sessionHash(exceptToken) : null;
  const r = await db.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), keep ? sql`${sessions.tokenHash} <> ${keep}` : undefined)).returning({ h: sessions.tokenHash });
  return r.length;
}
