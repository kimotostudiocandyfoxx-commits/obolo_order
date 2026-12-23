import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { emailHint } from '../account/emailHint';
import { revokeAllSessions } from '../account/sessions';
import { emailChangeMail } from '../auth/mail';
import { hmac, normalizeEmail } from '../auth/native';
import type { AccountDeps } from '../account/codes';
import { authIdentities, users } from '../db/schema';
import { emailRecoveries } from '../db/schema-account';
import { CoreError, notFound } from '../errors';
import type { Db } from '../db/db';
import { recordEvent } from '../obs/events';
import { rows } from '../chat/sql';

/**
 * LOST E-MAIL RECOVERY (the member can no longer read the address they signed up with). Three people-steps, no new personal data kept:
 *  1. the member (not logged in) gives the OLD address and a NEW one; a code goes to the NEW address (proves they own it)  -> request
 *  2. they type the code                                                                                                   -> verify (state 'verified')
 *  3. an admin looks at the list (masked old address, masked new one, display name, time) and checks it is really that person by another
 *     channel (the owner knows the testers), then approves: the login address is swapped, every session ends, they log in with the new address.
 * Both public answers are the same whether or not the old address exists; a code is only mailed when everything fits. The address typed is never stored (hash + mask).
 */
const WAIT_FOR_ADMIN_MS = 7 * 86_400_000;
const MAX_ATTEMPTS = 5;
const ReqBody = z.object({ oldEmail: z.string().max(320), newEmail: z.string().max(320) }).strict();
const VerBody = ReqBody.extend({ code: z.string().max(12) }).strict();
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function registerRecoveryRoutes(app: FastifyInstance, d: AccountDeps): void {
  const on = () => {
    if (!d.cfg.AUTH_NATIVE_ENABLED) throw new CoreError('FEATURE_DISABLED', 'Sign-in is not open yet');
  };
  const codeHash = (id: string, code: string) => hmac(d, 'rcode', `${id}:${code}`);

  app.post('/v1/auth/recovery/request', async (req) => {
    on();
    const b = ReqBody.safeParse(req.body);
    const oldE = b.success ? normalizeEmail(b.data.oldEmail) : null;
    const newE = b.success ? normalizeEmail(b.data.newEmail) : null;
    if (!oldE || !newE || oldE === newE) throw new CoreError('BAD_REQUEST', 'Invalid e-mail address', undefined, { field: 'email', reason: 'invalid' });
    const now = d.clock();
    const ih = req.ip ? hmac(d, 'ip', req.ip) : null;
    if (ih) {
      // every request counts, known address or not, so the limit says nothing about who is a member
      const [n] = await rows<{ n: number }>(d.db, sql`SELECT count(*)::int AS n FROM events WHERE type = 'recovery.req' AND ref = ${ih} AND (data->>'t')::bigint > ${now.getTime() - 3_600_000}`);
      if ((n?.n ?? 0) >= 5) throw new CoreError('RATE_LIMITED', 'Too many requests', undefined, { field: 'email', reason: 'too_many_requests' });
      await recordEvent(d.db, { actorId: null, type: 'recovery.req', ref: ih, data: { t: now.getTime() }, test: d.cfg.CORE_ENV === 'test' });
    }
    const [own] = await d.db.select({ userId: authIdentities.userId, hint: authIdentities.emailHint }).from(authIdentities).innerJoin(users, eq(users.id, authIdentities.userId)).where(and(eq(authIdentities.kind, 'email'), eq(authIdentities.identifierHash, hmac(d, 'email', oldE)), eq(users.status, 'active'))).limit(1);
    const nh = hmac(d, 'email', newE);
    const [taken] = await d.db.select({ id: authIdentities.id }).from(authIdentities).where(and(eq(authIdentities.kind, 'email'), eq(authIdentities.identifierHash, nh))).limit(1);
    // every request counts for the per-address limit (also unknown ones), so the limit says nothing about who exists
    const id = randomUUID();
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    if (own && !taken) {
      const [recent] = await d.db.select({ n: sql<number>`count(*)::int` }).from(emailRecoveries).where(and(eq(emailRecoveries.userId, own.userId), gt(emailRecoveries.createdAt, new Date(now.getTime() - 86_400_000))));
      if ((recent?.n ?? 0) < 3) {
        await d.db.transaction(async (tx) => {
          const t = tx as unknown as Db;
          await t.update(emailRecoveries).set({ state: 'rejected', decidedAt: now }).where(and(eq(emailRecoveries.userId, own.userId), eq(emailRecoveries.state, 'pending')));
          await t.insert(emailRecoveries).values({ id, userId: own.userId, oldHint: own.hint ?? emailHint(oldE), newHash: nh, newHint: emailHint(newE), codeHash: codeHash(id, code), ipHash: ih, createdAt: now, expiresAt: new Date(now.getTime() + d.cfg.AUTH_CODE_TTL_SECONDS * 1000), test: d.cfg.CORE_ENV === 'test' });
        });
        void d.mail.send(emailChangeMail(newE, code, Math.round(d.cfg.AUTH_CODE_TTL_SECONDS / 60))).catch((e) => d.onMailError?.(e));
      }
    }
    return { ok: true };
  });

  app.post('/v1/auth/recovery/verify', async (req) => {
    on();
    const bad = () => new CoreError('BAD_REQUEST', 'Invalid or expired code', undefined, { field: 'code', reason: 'invalid_code' });
    const b = VerBody.safeParse(req.body);
    const oldE = b.success ? normalizeEmail(b.data.oldEmail) : null;
    const newE = b.success ? normalizeEmail(b.data.newEmail) : null;
    if (!b.success || !oldE || !newE || !/^\d{6}$/.test(b.data.code)) throw bad();
    const now = d.clock();
    const [own] = await d.db.select({ userId: authIdentities.userId }).from(authIdentities).where(and(eq(authIdentities.kind, 'email'), eq(authIdentities.identifierHash, hmac(d, 'email', oldE)))).limit(1);
    if (!own) throw bad();
    const ok = await d.db.transaction(async (tx) => {
      const t = tx as unknown as Db;
      await t.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`recovery:${own.userId}`}, 0))`);
      const [r] = await t.select().from(emailRecoveries).where(and(eq(emailRecoveries.userId, own.userId), eq(emailRecoveries.state, 'pending'), gt(emailRecoveries.expiresAt, now))).orderBy(desc(emailRecoveries.createdAt)).limit(1);
      if (!r || r.attempts >= MAX_ATTEMPTS) return false;
      if (!same(r.newHash, hmac(d, 'email', newE)) || !same(r.codeHash, codeHash(r.id, b.data.code))) {
        const attempts = r.attempts + 1;
        await t.update(emailRecoveries).set({ attempts, ...(attempts >= MAX_ATTEMPTS ? { state: 'rejected', decidedAt: now } : {}) }).where(eq(emailRecoveries.id, r.id));
        return false;
      }
      await t.update(emailRecoveries).set({ state: 'verified', verifiedAt: now }).where(eq(emailRecoveries.id, r.id));
      return true;
    });
    if (!ok) throw bad();
    return { ok: true, next: 'wait_for_admin' };
  });
}

// --- admin side --------------------------------------------------------------------------------------------------------------------
export async function listRecoveries(db: Db, state: 'verified' | 'all') {
  const rs = await db.select({ r: emailRecoveries, name: users.displayName, status: users.status }).from(emailRecoveries).innerJoin(users, eq(users.id, emailRecoveries.userId)).where(state === 'all' ? undefined : eq(emailRecoveries.state, 'verified')).orderBy(desc(emailRecoveries.createdAt)).limit(100);
  return rs.map(({ r, name, status }) => ({ id: r.id, state: r.state, userId: r.userId, displayName: name, accountStatus: status, oldHint: r.oldHint, newHint: r.newHint, requestedAt: r.createdAt.toISOString(), verifiedAt: r.verifiedAt?.toISOString() ?? null }));
}

export async function decideRecovery(db: Db, id: string, approve: boolean, now: Date): Promise<{ userId: string }> {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const [r] = await t.select().from(emailRecoveries).where(eq(emailRecoveries.id, id)).for('update').limit(1);
    if (!r) throw notFound('Request not found');
    if (r.state !== 'verified') throw new CoreError('STATE_CONFLICT', 'That request is not waiting for a decision');
    if (!approve) {
      await t.update(emailRecoveries).set({ state: 'rejected', decidedAt: now }).where(eq(emailRecoveries.id, id));
      return { userId: r.userId };
    }
    if (!r.verifiedAt || now.getTime() - r.verifiedAt.getTime() > WAIT_FOR_ADMIN_MS) throw new CoreError('STATE_CONFLICT', 'That request is too old: ask the member to start again');
    const [u] = await t.select({ status: users.status }).from(users).where(eq(users.id, r.userId)).limit(1);
    if (!u || u.status === 'deleted') throw new CoreError('STATE_CONFLICT', 'That account no longer exists');
    const [taken] = await t.select({ id: authIdentities.id }).from(authIdentities).where(and(eq(authIdentities.kind, 'email'), eq(authIdentities.identifierHash, r.newHash))).limit(1);
    if (taken) throw new CoreError('STATE_CONFLICT', 'The new address is already in use');
    const sw = await t.update(authIdentities).set({ identifierHash: r.newHash, emailHint: r.newHint }).where(and(eq(authIdentities.userId, r.userId), eq(authIdentities.kind, 'email'))).returning({ id: authIdentities.id });
    if (!sw.length) throw new CoreError('STATE_CONFLICT', 'No e-mail login on that account');
    await t.update(emailRecoveries).set({ state: 'approved', decidedAt: now }).where(eq(emailRecoveries.id, id));
    await revokeAllSessions(t, r.userId, now); // anyone holding the old address (or a stolen session) is out
    return { userId: r.userId };
  });
}

