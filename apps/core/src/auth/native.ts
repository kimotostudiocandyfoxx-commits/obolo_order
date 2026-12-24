import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, gt, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { authIdentities, blocks, friendships, invites, loginCodes, sessions, users } from '../db/schema';
import { recordEvent } from '../obs/events';
import { CoreError } from '../errors';
import { inviteHash, inviteIsOpen, normalizeInvite } from './invites';
import { grantMana } from '../money/mana';
import { emailHint } from '../account/emailHint';
import { loginMail, type MailSender } from './mail';

export interface NativeAuthDeps {
  cfg: Pick<
    CoreConfig,
    | 'CORE_ENV' | 'AUTH_NATIVE_ENABLED' | 'AUTH_SIGNUP_ENABLED' | 'AUTH_PEPPER' | 'AUTH_CODE_TTL_SECONDS' | 'AUTH_RESEND_SECONDS'
    | 'AUTH_MAX_CODES_PER_HOUR' | 'AUTH_MAX_IP_CODES_PER_HOUR' | 'AUTH_MAX_ATTEMPTS' | 'AUTH_SESSION_DAYS'
    | 'INVITE_PREVIEW_PER_MINUTE' | 'EXPIRY_MONTHS'
  >;
  db: Db;
  clock: () => Date;
  mail: MailSender;
  /** where a failed background mail send is reported (never the address or the code) */
  onMailError?: (e: unknown) => void;
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/;
export function normalizeEmail(raw: string): string | null {
  const e = raw.normalize('NFKC').trim().toLowerCase();
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

export const hmac = (d: Pick<NativeAuthDeps, 'cfg'>, scope: string, v: string): string => createHmac('sha256', d.cfg.AUTH_PEPPER ?? '').update(`${scope}:${v}`).digest('hex');
export const sessionHash = (token: string): string => createHash('sha256').update(token).digest('hex');
const sameHex = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

const HOUR = 3600_000;
class NoInvite extends Error {}
const invalid = () => new CoreError('UNAUTHENTICATED', 'Invalid or expired code', undefined, { field: 'code', reason: 'invalid_code' });
const lock = (tx: Db, key: string) => tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
const isTest = (d: NativeAuthDeps) => d.cfg.CORE_ENV === 'test';

/**
 * Step 1. ALWAYS answers the same ({ok, resendAfterSeconds}) for a known address, an unknown one and (signup off) one that may not sign
 * up: no account enumeration. Limits are per address and per client and are counted the same for every address. The mail is sent in the
 * background so the answer's timing does not tell either.
 */
export async function requestCode(d: NativeAuthDeps, input: { email: string; ip: string | null; inviteCode?: string | null }): Promise<{ ok: true; resendAfterSeconds: number }> {
  const email = normalizeEmail(input.email);
  if (!email) throw new CoreError('BAD_REQUEST', 'Invalid e-mail address', undefined, { field: 'email', reason: 'invalid' });
  const now = d.clock();
  const eh = hmac(d, 'email', email);
  const ih = input.ip ? hmac(d, 'ip', input.ip) : null;
  // the invite is only REMEMBERED here (as an HMAC), never judged: the answer is the same for every address and every invite
  const invCode = input.inviteCode ? normalizeInvite(input.inviteCode) : null;
  const ivh = invCode ? inviteHash(d.cfg.AUTH_PEPPER ?? '', invCode) : null;
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');

  const send = await d.db.transaction(async (tx) => {
    await lock(tx as unknown as Db, `login:${eh}`);
    const [last] = await tx.select().from(loginCodes).where(eq(loginCodes.emailHash, eh)).orderBy(desc(loginCodes.createdAt)).limit(1);
    if (last && now.getTime() - last.createdAt.getTime() < d.cfg.AUTH_RESEND_SECONDS * 1000)
      throw new CoreError('RATE_LIMITED', 'Please wait before asking for another code', undefined, { field: 'email', reason: 'resend_too_soon' });
    const since = new Date(now.getTime() - HOUR);
    const [mine] = await tx.select({ n: sql<number>`count(*)::int` }).from(loginCodes).where(and(eq(loginCodes.emailHash, eh), gt(loginCodes.createdAt, since)));
    if (mine.n >= d.cfg.AUTH_MAX_CODES_PER_HOUR) throw new CoreError('RATE_LIMITED', 'Too many codes requested', undefined, { field: 'email', reason: 'too_many_codes' });
    if (ih) {
      const [ip] = await tx.select({ n: sql<number>`count(*)::int` }).from(loginCodes).where(and(eq(loginCodes.ipHash, ih), gt(loginCodes.createdAt, since)));
      if (ip.n >= d.cfg.AUTH_MAX_IP_CODES_PER_HOUR) throw new CoreError('RATE_LIMITED', 'Too many requests', undefined, { field: 'email', reason: 'too_many_requests' });
    }
    const [known] = await tx.select({ id: authIdentities.id }).from(authIdentities).where(and(eq(authIdentities.kind, 'email'), eq(authIdentities.identifierHash, eh))).limit(1);
    // a new code replaces the old ones (only the newest works)
    await tx.update(loginCodes).set({ consumedAt: now }).where(and(eq(loginCodes.emailHash, eh), isNull(loginCodes.consumedAt)));
    await tx.insert(loginCodes).values({
      id: randomUUID(), emailHash: eh, codeHash: hmac(d, 'code', `${eh}:${code}`), ipHash: ih, inviteHash: ivh, createdAt: now,
      expiresAt: new Date(now.getTime() + d.cfg.AUTH_CODE_TTL_SECONDS * 1000), test: isTest(d),
    });
    await tx.delete(loginCodes).where(lt(loginCodes.createdAt, new Date(now.getTime() - 24 * HOUR)));
    // mail goes to people who may use it: an existing account, or (sign-up open) an address presenting an open invite
    return !!known || (d.cfg.AUTH_SIGNUP_ENABLED && !!ivh && (await inviteIsOpen(tx as unknown as Db, ivh, now)));
  });
  if (send) void d.mail.send(loginMail(email, code, Math.round(d.cfg.AUTH_CODE_TTL_SECONDS / 60))).catch((e) => d.onMailError?.(e));
  return { ok: true, resendAfterSeconds: d.cfg.AUTH_RESEND_SECONDS };
}

export interface LoginResult {
  token: string;
  expiresAt: string;
  userId: string;
  /** true when this verification created the account (the client then shows the profile step; `GET /v1/me/profile` says complete:false) */
  isNewAccount: boolean;
}

/** Step 2. Every failure (wrong, expired, used, unknown address, signup closed) is the same 401 invalid_code. */
export async function verifyCode(d: NativeAuthDeps, input: { email: string; code: string; /** a coarse label of the device, for the member's session list (stage 5C) */ device?: string | null }): Promise<LoginResult> {
  const email = normalizeEmail(input.email);
  if (!email || !/^\d{6}$/.test(input.code)) throw invalid();
  const now = d.clock();
  const eh = hmac(d, 'email', email);

  const r = await d.db.transaction(async (tx): Promise<LoginResult | null> => {
    await lock(tx as unknown as Db, `login:${eh}`);
    const [c] = await tx.select().from(loginCodes).where(and(eq(loginCodes.emailHash, eh), isNull(loginCodes.consumedAt), gt(loginCodes.expiresAt, now))).orderBy(desc(loginCodes.createdAt)).limit(1);
    if (!c || c.attempts >= d.cfg.AUTH_MAX_ATTEMPTS) return null;
    if (!sameHex(c.codeHash, hmac(d, 'code', `${eh}:${input.code}`))) {
      const attempts = c.attempts + 1;
      await tx.update(loginCodes).set({ attempts, consumedAt: attempts >= d.cfg.AUTH_MAX_ATTEMPTS ? now : null }).where(eq(loginCodes.id, c.id));
      return null; // committed: the failed attempt counts
    }
    let [ident] = await tx.select().from(authIdentities).where(and(eq(authIdentities.kind, 'email'), eq(authIdentities.identifierHash, eh))).limit(1);
    let userId = ident?.userId;
    let isNew = false;
    if (!ident) {
      if (!d.cfg.AUTH_SIGNUP_ENABLED || !c.inviteHash) return null;
      userId = randomUUID();
      const kind = isTest(d) ? 'test' : 'member'; // the real environment never holds a test-kind user
      await tx.insert(users).values({ id: userId, displayName: 'メンバー', kind, test: isTest(d), createdAt: now, updatedAt: now });
      // claim the invite (single use). Two requests racing for one invite: the second finds it used and the whole account creation rolls back.
      const claimed = await tx.update(invites).set({ usedAt: now, usedBy: userId }).where(and(eq(invites.codeHash, c.inviteHash), isNull(invites.usedAt), isNotNull(invites.fundedAt), or(isNull(invites.expiresAt), gt(invites.expiresAt, now)))).returning({ id: invites.id, manaTenths: invites.manaTenths, funding: invites.funding, inviterId: invites.inviterId });
      if (claimed.length === 0) throw new NoInvite();
      // the gift: credited in the SAME transaction that claims the invite (a failure here rolls the whole sign-up back; the key makes a replay a no-op)
      const gift = claimed[0];
      if (gift.manaTenths > 0) {
        await grantMana(tx as unknown as Db, { test: isTest(d), now, monthlyBuysWorks: true, expiryMonths: d.cfg.EXPIRY_MONTHS }, { userId, bucket: 'gift', tenths: gift.manaTenths, reason: 'invite_gift', key: `invite-gift:${gift.id}`, refType: 'invite', refId: gift.id, meta: { funding: gift.funding, ...(gift.inviterId ? { inviter: gift.inviterId } : {}) } });
      }
      // an invite made by a member also makes the two of them ダチ (same transaction, idempotent; a block either way or a gone inviter = no friendship, the sign-up still works)
      if (gift.inviterId) await befriendInviter(tx as unknown as Db, { userId, inviterId: gift.inviterId, now, test: isTest(d) });
      [ident] = await tx.insert(authIdentities).values({ id: randomUUID(), userId, kind: 'email', identifierHash: eh, emailHint: emailHint(email), test: isTest(d), createdAt: now }).returning();
      isNew = true;
    } else {
      const [u] = await tx.select({ status: users.status }).from(users).where(eq(users.id, ident.userId)).limit(1);
      if (!u || u.status !== 'active') return null;
      if (!ident.emailHint) await tx.update(authIdentities).set({ emailHint: emailHint(email) }).where(eq(authIdentities.id, ident.id)); // accounts made before stage 5C get their masked hint at the next login
    }
    await tx.update(loginCodes).set({ consumedAt: now }).where(eq(loginCodes.id, c.id));
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + d.cfg.AUTH_SESSION_DAYS * 24 * HOUR);
    await tx.insert(sessions).values({ tokenHash: sessionHash(token), userId: userId!, method: 'email_code', createdAt: now, expiresAt, device: input.device ?? null, test: isTest(d) });
    return { token, expiresAt: expiresAt.toISOString(), userId: userId!, isNewAccount: isNew };
  }).catch((e) => {
    if (e instanceof NoInvite) return null; // lost the race for the invite: nothing was created
    throw e;
  });
  if (!r) throw invalid();
  return r;
}

/** exported for tests: makes the new member and their inviter mutual ダチ unless the inviter is gone or either blocked the other */
export async function befriendInviter(tx: Db, o: { userId: string; inviterId: string; now: Date; test: boolean }): Promise<void> {
  const [inv] = await tx.select({ id: users.id }).from(users).where(and(eq(users.id, o.inviterId), eq(users.status, 'active'))).limit(1);
  if (!inv) return;
  const [b] = await tx.select({ x: blocks.blockerId }).from(blocks).where(or(and(eq(blocks.blockerId, o.userId), eq(blocks.blockedId, o.inviterId)), and(eq(blocks.blockerId, o.inviterId), eq(blocks.blockedId, o.userId)))).limit(1);
  if (b) return;
  await tx.insert(friendships).values([
    { userId: o.userId, friendId: o.inviterId, status: 'mutual', test: o.test, createdAt: o.now },
    { userId: o.inviterId, friendId: o.userId, status: 'mutual', test: o.test, createdAt: o.now },
  ]).onConflictDoUpdate({ target: [friendships.userId, friendships.friendId], set: { status: 'mutual' } });
  await recordEvent(tx, { actorId: o.userId, type: 'friend.made', ref: o.inviterId, data: { via: 'invite' }, test: o.test });
}

/** the user behind a session token, or null (unknown, expired, revoked) */
export async function sessionUser(d: Pick<NativeAuthDeps, 'db' | 'clock'>, token: string) {
  const now = d.clock();
  const h = sessionHash(token);
  const [row] = await d.db
    .select({ user: users, lastUsedAt: sessions.lastUsedAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, h), isNull(sessions.revokedAt), gt(sessions.expiresAt, now)))
    .limit(1);
  if (!row) return null;
  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() > 60_000) await d.db.update(sessions).set({ lastUsedAt: now }).where(eq(sessions.tokenHash, h));
  return row.user;
}

export async function revokeSession(d: Pick<NativeAuthDeps, 'db' | 'clock'>, token: string): Promise<void> {
  await d.db.update(sessions).set({ revokedAt: d.clock() }).where(and(eq(sessions.tokenHash, sessionHash(token)), isNull(sessions.revokedAt)));
}
