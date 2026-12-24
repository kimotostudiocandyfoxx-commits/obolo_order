import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/db';
import { blocks, friendships, users } from '../db/schema';
import { friendCodes } from '../db/schema-friends';
import { CoreError, notFound } from '../errors';
import { recordEvent } from '../obs/events';
import { rows, uid } from '../chat/sql';
import { lookOfRow, type Look } from '../chat/look';

/** the friend-code rules (FRIENDS.md). Numbers are constants, the server enforces every one. */
export const FRIEND_CODE = { ttlHours: 24, makePerHour: 10, wrongPerHour: 10, length: 8, linkLength: 12 } as const;
/** Crockford base32 without I L O U (the same alphabet as invites): easy to read aloud and type */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const HOUR = 3_600_000;

/** upper case, no spaces or hyphens; null when it cannot be a code (8 characters = the typed code, 12 = the code inside a friend LINK) */
export function normalizeFriendCode(raw: string): string | null {
  const c = raw.normalize('NFKC').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{8}$|^[0-9A-HJKMNP-TV-Z]{12}$/.test(c) ? c : null;
}
/** the 12-character token of a friend LINK: derived from the row id and the pepper, so the owner can see the link again after a reload while only its HMAC is stored */
export function deriveFriendLinkCode(pepper: string, id: string): string {
  const b = createHmac('sha256', pepper).update(`friend-link:${id}`).digest();
  let s = '';
  for (let i = 0; i < FRIEND_CODE.linkLength; i++) s += ALPHABET[b[i] & 31];
  return s;
}
export const friendLinkOf = (base: string, token: string): string => `${base.replace(/\/+$/, '')}/f/${token}`;
export const friendCodeHash = (pepper: string, code: string): string => createHmac('sha256', pepper).update(`friend:${code}`).digest('hex');
export function newFriendCode(): string {
  const b = randomBytes(FRIEND_CODE.length);
  let s = '';
  for (let i = 0; i < FRIEND_CODE.length; i++) s += ALPHABET[b[i] & 31];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

export interface FriendCtx {
  db: Db;
  clock: () => Date;
  pepper: string;
}
type Viewer = { id: string; test: boolean };

/** at most 10 codes / links per hour (both kinds count); an unused one of mine stops working when a new one is made */
async function issue(ctx: FriendCtx, me: Viewer, make: (id: string) => string): Promise<{ code: string; expiresAt: Date }> {
  const now = ctx.clock();
  const [recent] = await rows<{ n: string }>(ctx.db, sql`SELECT count(*)::text AS n FROM friend_codes WHERE owner_id = ${uid(me.id)} AND created_at > ${new Date(now.getTime() - HOUR).toISOString()}::timestamptz`);
  if (Number(recent?.n ?? 0) >= FRIEND_CODE.makePerHour) throw new CoreError('RATE_LIMITED', `At most ${FRIEND_CODE.makePerHour} codes per hour`, undefined, { field: 'code', reason: 'too_many_codes' });
  const expiresAt = new Date(now.getTime() + FRIEND_CODE.ttlHours * HOUR);
  const id = randomUUID();
  const code = make(id);
  await ctx.db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await t.update(friendCodes).set({ expiresAt: now }).where(and(eq(friendCodes.ownerId, me.id), isNull(friendCodes.usedAt), gt(friendCodes.expiresAt, now)));
    await t.insert(friendCodes).values({ id, ownerId: me.id, codeHash: friendCodeHash(ctx.pepper, normalizeFriendCode(code)!), createdAt: now, expiresAt, test: me.test });
  });
  return { code, expiresAt };
}

/** POST /v1/me/friend-code: a fresh typed code for me (the quiet fallback); my earlier unused codes stop working. At most 10 per hour. */
export async function makeFriendCode(ctx: FriendCtx, me: Viewer): Promise<{ code: string; expiresAt: string }> {
  const r = await issue(ctx, me, () => newFriendCode());
  return { code: r.code, expiresAt: r.expiresAt.toISOString() };
}

/** POST /v1/me/friend-link: a fresh friend LINK for me (the default way); the older unused code / link stops working. Same 10 per hour. */
export async function makeFriendLink(ctx: FriendCtx, me: Viewer, base: string): Promise<{ link: string; expiresAt: string }> {
  const r = await issue(ctx, me, (id) => deriveFriendLinkCode(ctx.pepper, id));
  return { link: friendLinkOf(base, r.code), expiresAt: r.expiresAt.toISOString() };
}

/** GET /v1/me/friend-link: my open link again (after a reload), or null. Only rows made as links can be shown (their token is the derived one); a typed code never comes back. */
export async function liveFriendLink(ctx: FriendCtx, me: Viewer, base: string): Promise<{ link: string; expiresAt: string } | null> {
  const now = ctx.clock();
  const [r] = await ctx.db.select({ id: friendCodes.id, h: friendCodes.codeHash, e: friendCodes.expiresAt }).from(friendCodes).where(and(eq(friendCodes.ownerId, me.id), isNull(friendCodes.usedAt), gt(friendCodes.expiresAt, now))).orderBy(desc(friendCodes.createdAt)).limit(1);
  if (!r) return null;
  const code = deriveFriendLinkCode(ctx.pepper, r.id);
  if (friendCodeHash(ctx.pepper, code) !== r.h) return null;
  return { link: friendLinkOf(base, code), expiresAt: r.e.toISOString() };
}

export type LinkOwner = { userId: string; displayName: string; memberColor: string | null } & Look;
export type LinkPreview = { valid: boolean; self: boolean; alreadyFriends: boolean; owner: LinkOwner | null };
const NO_PREVIEW: LinkPreview = { valid: false, self: false, alreadyFriends: false, owner: null };

/**
 * POST /v1/friends/preview { code }: a READ ONLY look at a friend link for a signed-in member (never spends it, never records who looked, writes nothing).
 * Unknown / malformed / expired / spent by somebody else / owner gone / blocked either way all answer the same `valid:false`. Your own link = `self:true` (nothing about the owner).
 * A valid link of somebody you are already friends with = `alreadyFriends:true` (with the owner, so the screen can say who).
 */
export async function previewFriendLink(ctx: FriendCtx, me: Viewer, rawCode: string, mediaBase = ''): Promise<LinkPreview> {
  const code = normalizeFriendCode(rawCode);
  if (!code) return { ...NO_PREVIEW };
  const now = ctx.clock();
  const [c] = await ctx.db.select().from(friendCodes).where(eq(friendCodes.codeHash, friendCodeHash(ctx.pepper, code))).limit(1);
  if (!c) return { ...NO_PREVIEW };
  if (c.ownerId === me.id) return c.usedAt || c.expiresAt <= now ? { ...NO_PREVIEW } : { ...NO_PREVIEW, self: true };
  const [o] = await ctx.db.select().from(users).where(and(eq(users.id, c.ownerId), eq(users.status, 'active'))).limit(1);
  if (!o) return { ...NO_PREVIEW };
  const [b] = await ctx.db.select({ x: blocks.blockerId }).from(blocks).where(sql`(${blocks.blockerId} = ${uid(me.id)} AND ${blocks.blockedId} = ${uid(o.id)}) OR (${blocks.blockerId} = ${uid(o.id)} AND ${blocks.blockedId} = ${uid(me.id)})`).limit(1);
  if (b) return { ...NO_PREVIEW };
  const [have] = await ctx.db.select({ x: friendships.userId }).from(friendships).where(and(eq(friendships.userId, me.id), eq(friendships.friendId, o.id), eq(friendships.status, 'mutual'))).limit(1);
  if (c.usedAt ? !(c.usedBy === me.id && have) : c.expiresAt <= now) return { ...NO_PREVIEW };
  return { valid: true, self: false, alreadyFriends: !!have, owner: { userId: o.id, displayName: o.displayName, memberColor: o.memberColor ?? null, ...lookOfRow(o, mediaBase) } };
}

export type RedeemOut = { friend: { userId: string; displayName: string }; already: boolean };

/**
 * POST /v1/friends/redeem { code }: both people become mutual ダチ in one transaction and the code is spent. Idempotent for the same pair
 * (a second redeem of a spent code by the same person returns the friend again). Every failure that is about the CODE (unknown, expired, spent
 * by somebody else, your own, a blocked person, a person who left) is the same 404 `invalid_code` and counts as a wrong try: 10 per hour.
 */
export async function redeemFriendCode(ctx: FriendCtx, me: Viewer, rawCode: string): Promise<RedeemOut> {
  const now = ctx.clock();
  const [wrong] = await rows<{ n: string }>(ctx.db, sql`SELECT count(*)::text AS n FROM events WHERE type = 'friend.redeem_fail' AND actor_id = ${uid(me.id)} AND (data->>'t')::bigint > ${now.getTime() - HOUR}`);
  if (Number(wrong?.n ?? 0) >= FRIEND_CODE.wrongPerHour) throw new CoreError('RATE_LIMITED', 'Too many wrong codes. Try again later', undefined, { field: 'code', reason: 'too_many_wrong' });
  const fail = async (): Promise<never> => {
    await recordEvent(ctx.db, { actorId: me.id, type: 'friend.redeem_fail', data: { t: now.getTime() }, test: me.test });
    throw new CoreError('NOT_FOUND', 'Code not found', undefined, { field: 'code', reason: 'invalid_code' });
  };
  const code = normalizeFriendCode(rawCode);
  if (!code) return fail();
  const hash = friendCodeHash(ctx.pepper, code);

  const out = await ctx.db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    // the row is locked so two people typing one code cannot both win
    const [c] = await rows<{ id: string; owner_id: string; used_by: string | null; expires_at: string | Date }>(t, sql`SELECT id, owner_id, used_by, expires_at FROM friend_codes WHERE code_hash = ${hash} FOR UPDATE`);
    if (!c) return null;
    const ownerId = c.owner_id;
    if (ownerId === me.id) return null;
    const [o] = await t.select({ id: users.id, displayName: users.displayName }).from(users).where(and(eq(users.id, ownerId), eq(users.status, 'active'))).limit(1);
    if (!o) return null;
    const [b] = await t.select({ x: blocks.blockerId }).from(blocks).where(sql`(${blocks.blockerId} = ${uid(me.id)} AND ${blocks.blockedId} = ${uid(ownerId)}) OR (${blocks.blockerId} = ${uid(ownerId)} AND ${blocks.blockedId} = ${uid(me.id)})`).limit(1);
    if (b) return null;
    const [have] = await t.select({ x: friendships.userId }).from(friendships).where(and(eq(friendships.userId, me.id), eq(friendships.friendId, ownerId), eq(friendships.status, 'mutual'))).limit(1);
    if (c.used_by) {
      // spent: only the person who spent it may ask again (a retry after a lost answer), and only while they are still friends
      return c.used_by === me.id && have ? { friend: { userId: o.id, displayName: o.displayName }, already: true } : null;
    }
    if (new Date(c.expires_at) <= now) return null;
    if (!have) {
      await t.insert(friendships).values([
        { userId: me.id, friendId: ownerId, status: 'mutual', test: me.test, createdAt: now },
        { userId: ownerId, friendId: me.id, status: 'mutual', test: me.test, createdAt: now },
      ]).onConflictDoUpdate({ target: [friendships.userId, friendships.friendId], set: { status: 'mutual' } });
    }
    await t.update(friendCodes).set({ usedAt: now, usedBy: me.id }).where(eq(friendCodes.id, c.id));
    return { friend: { userId: o.id, displayName: o.displayName }, already: !!have };
  });
  if (!out) return fail();
  await recordEvent(ctx.db, { actorId: me.id, type: 'friend.made', ref: out.friend.userId, data: {}, test: me.test });
  return out;
}

/** DELETE /v1/friends/:userId: both rows go; the old chat stays readable but nobody can send until they are ダチ again. Idempotent. */
export async function removeFriend(ctx: FriendCtx, me: Viewer, otherId: string): Promise<void> {
  if (otherId === me.id) throw new CoreError('BAD_REQUEST', 'You cannot remove yourself');
  const [u] = await ctx.db.select({ id: users.id }).from(users).where(eq(users.id, otherId)).limit(1);
  if (!u) throw notFound('Person not found');
  await ctx.db.execute(sql`DELETE FROM friendships WHERE (user_id = ${uid(me.id)} AND friend_id = ${uid(otherId)}) OR (user_id = ${uid(otherId)} AND friend_id = ${uid(me.id)})`);
  await ctx.db.execute(sql`UPDATE thread_members SET rev = nextval('chat_rev_seq')
    WHERE user_id IN (${uid(me.id)}, ${uid(otherId)}) AND thread_id IN (SELECT x.thread_id FROM thread_members x JOIN thread_members y ON y.thread_id = x.thread_id WHERE x.user_id = ${uid(me.id)} AND y.user_id = ${uid(otherId)})`);
  await recordEvent(ctx.db, { actorId: me.id, type: 'friend.removed', ref: otherId, data: {}, test: me.test });
}

/** my live code's existence (not the code): lets the screen say "a code is out" after a reload */
export async function liveCodeExpiry(ctx: FriendCtx, me: Viewer): Promise<string | null> {
  const now = ctx.clock();
  const [r] = await ctx.db.select({ e: friendCodes.expiresAt }).from(friendCodes).where(and(eq(friendCodes.ownerId, me.id), isNull(friendCodes.usedAt), gt(friendCodes.expiresAt, now))).orderBy(desc(friendCodes.createdAt)).limit(1);
  return r ? r.e.toISOString() : null;
}

