import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { and, desc, eq, gt, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { Db } from '../db/db';
import { invites, users } from '../db/schema';
import { CoreError, notFound } from '../errors';

/** Crockford base32 without I L O U: easy to read aloud and type */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** upper case, no spaces or hyphens (so "abcde-fghjk" and "ABCDEFGHJK" are the same code); null when it cannot be a code */
export function normalizeInvite(raw: string): string | null {
  const c = raw.normalize('NFKC').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{10}$/.test(c) ? c : null;
}
export const inviteHash = (pepper: string, code: string): string => createHmac('sha256', pepper).update(`invite:${code}`).digest('hex');

/** 10 characters = 50 bits, shown as XXXXX-XXXXX */
export function newInviteCode(): string {
  const b = randomBytes(10);
  let s = '';
  for (let i = 0; i < 10; i++) s += ALPHABET[b[i] & 31];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

export interface MintOpts {
  pepper: string;
  count: number;
  now: Date;
  expiresInDays?: number;
  note?: string;
  test: boolean;
  /** mana (tenths) each invite carries into the new member's gift bucket; 0 = a plain invite (nothing is credited) */
  manaTenths?: number;
  /** who paid for the mana: 'operator' (issued by the operator, e.g. bought in bulk by the owner); a member's purchase goes through createPurchasedInvite */
  funding?: 'operator';
  /** who ran the mint (an admin name or 'cli'), kept for the audit */
  mintedBy?: string;
}

/** ADMIN ONLY (scripts/mint-invites.ts, the admin API and tests): creates `count` invite codes and returns them; only their HMAC is stored. With manaTenths the invite is FUNDED: the gift is credited when it is claimed. */
export async function mintInvites(db: Db, o: MintOpts): Promise<string[]> {
  if (!Number.isInteger(o.count) || o.count < 1 || o.count > 500) throw new Error('count must be 1-500');
  const mana = o.manaTenths ?? 0;
  if (!Number.isInteger(mana) || mana < 0 || mana > 100_000) throw new Error('mana must be a whole number of tenths from 0 to 100000');
  const codes: string[] = [];
  for (let i = 0; i < o.count; i++) {
    const code = newInviteCode();
    await db.insert(invites).values({
      id: randomUUID(), codeHash: inviteHash(o.pepper, normalizeInvite(code)!), note: o.note ?? null, createdAt: o.now,
      expiresAt: o.expiresInDays ? new Date(o.now.getTime() + o.expiresInDays * 86_400_000) : null, test: o.test,
      manaTenths: mana, funding: mana > 0 ? (o.funding ?? 'operator') : 'none', fundedAt: o.now, mintedBy: o.mintedBy ?? 'cli',
    });
    codes.push(code);
  }
  return codes;
}

/** the invite code of a purchased gem: derived from the order id and the pepper, so it can be shown again to the buyer without ever being stored in clear */
export function deriveInviteCode(pepper: string, orderId: string): string {
  const b = createHmac('sha256', pepper).update(`gem-invite:${orderId}`).digest();
  let s = '';
  for (let i = 0; i < 10; i++) s += ALPHABET[b[i] & 31];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

/** the invite row of a gem order, created UNFUNDED (it cannot be used) when the checkout starts; the payment turns it on (fundInvite) */
export async function createPurchasedInvite(db: Db, o: { pepper: string; orderId: string; inviterId: string; manaTenths: number; now: Date; test: boolean }): Promise<string> {
  const id = randomUUID();
  await db.insert(invites).values({
    id, codeHash: inviteHash(o.pepper, normalizeInvite(deriveInviteCode(o.pepper, o.orderId))!), note: 'gem purchase', createdAt: o.now, expiresAt: null, test: o.test,
    manaTenths: o.manaTenths, funding: 'purchase', fundedAt: null, orderId: o.orderId, inviterId: o.inviterId, mintedBy: 'purchase',
  }).onConflictDoNothing();
  const [r] = await db.select({ id: invites.id }).from(invites).where(eq(invites.orderId, o.orderId)).limit(1);
  return r?.id ?? id;
}
export async function fundInvite(db: Db, orderId: string, now: Date): Promise<void> {
  await db.update(invites).set({ fundedAt: now }).where(and(eq(invites.orderId, orderId), isNull(invites.fundedAt)));
}
/** a refunded, unused gem: its invite stops working (an already used one keeps the member's mana; see the refund policy in the docs) */
export async function voidInvite(db: Db, orderId: string, now: Date): Promise<boolean> {
  const r = await db.update(invites).set({ expiresAt: now }).where(and(eq(invites.orderId, orderId), isNull(invites.usedAt))).returning({ id: invites.id });
  return r.length > 0;
}

/** is this hash an unused, unexpired invite? (read only; the single-use claim happens in verify) */
export async function inviteIsOpen(db: Db, hash: string, now: Date): Promise<boolean> {
  const [r] = await db.select({ id: invites.id }).from(invites).where(and(eq(invites.codeHash, hash), isNull(invites.usedAt), isNotNull(invites.fundedAt), or(isNull(invites.expiresAt), gt(invites.expiresAt, now)))).limit(1);
  return !!r;
}

// ---- invite LINKS (https://<base>/join/<code>) ------------------------------------------------------------------------------------

/** the ready-to-paste link of a code: the hyphenated form, on the configured web address */
export const inviteLink = (base: string, code: string): string => {
  const c = normalizeInvite(code);
  return `${base.replace(/\/+$/, '')}/join/${c ? `${c.slice(0, 5)}-${c.slice(5)}` : code}`;
};

/** the text the mint CLI prints: the links first (one per line, for LINE), then the raw codes (one per line) */
export function mintOutput(base: string, codes: string[]): string {
  return ['# links', ...codes.map((c) => inviteLink(base, c)), '', '# codes', ...codes].join('\n');
}

export interface InvitePreview {
  valid: boolean;
  expired: boolean;
  used: boolean;
  /** the member who sent it (only when the link is still good and the sender is an active member); null for an operator invite */
  inviterName: string | null;
  /** the gift in whole mana (0 = none); only when valid */
  mana: number;
}
const NOPE: InvitePreview = { valid: false, expired: false, used: false, inviterName: null, mana: 0 };

/**
 * READ ONLY look at a link (never uses it up: LINE / Discord crawlers and curious people may open it). Unknown, malformed and not-yet-paid codes all
 * answer the same as an expired one would for the screen: nothing but the code itself is revealed, never an e-mail or an id.
 */
export async function previewInvite(db: Db, pepper: string, raw: string, now: Date): Promise<InvitePreview> {
  const code = normalizeInvite(raw);
  if (!code) return { ...NOPE };
  const [i] = await db.select().from(invites).where(eq(invites.codeHash, inviteHash(pepper, code))).limit(1);
  if (!i || !i.fundedAt) return { ...NOPE };
  if (i.usedAt) return { ...NOPE, used: true };
  if (i.revokedAt || (i.expiresAt && i.expiresAt <= now)) return { ...NOPE, expired: true };
  let inviterName: string | null = null;
  if (i.inviterId) {
    const [u] = await db.select({ name: users.displayName, status: users.status }).from(users).where(eq(users.id, i.inviterId)).limit(1);
    if (u && u.status === 'active') inviterName = u.name;
  }
  return { valid: true, expired: false, used: false, inviterName, mana: i.manaTenths / 10 };
}

/** a tiny per-process sliding window (the preview is read only, so no database write per look); keyed by a hash of the client address */
export function makeWindowLimiter(perMinute: number, clock: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = clock();
    const keep = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
    if (keep.length >= perMinute) { hits.set(key, keep); return false; }
    keep.push(now);
    hits.set(key, keep);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < 60_000)) hits.delete(k);
    return true;
  };
}

/** the code of a member-issued link: derived from the invite id and the pepper, so the owner can see the link again after a reload (never stored in clear) */
export function deriveMemberInviteCode(pepper: string, inviteId: string): string {
  const b = createHmac('sha256', pepper).update(`member-invite:${inviteId}`).digest();
  let s = '';
  for (let i = 0; i < 10; i++) s += ALPHABET[b[i] & 31];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

export type MemberInviteState = 'open' | 'used' | 'expired' | 'revoked';
const stateOf = (i: { usedAt: Date | null; revokedAt: Date | null; expiresAt: Date | null }, now: Date): MemberInviteState =>
  i.usedAt ? 'used' : i.revokedAt ? 'revoked' : i.expiresAt && i.expiresAt <= now ? 'expired' : 'open';

/**
 * Member-issued PLAIN links (INVITE_MEMBER_ENABLED). The safest reading of the 6A mana model while the gem is not on sale: a member's link carries NO mana (nothing is
 * created from nothing) and is rationed: at most `max` links per member in total (revoked or expired unused ones are given back), and only ONE open at a time.
 */
export async function createMemberInvite(db: Db, o: { pepper: string; inviterId: string; now: Date; days: number; max: number; test: boolean }): Promise<{ id: string; code: string; expiresAt: Date }> {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await t.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`member-invite:${o.inviterId}`}, 0))`);
    const mine = await t.select().from(invites).where(and(eq(invites.inviterId, o.inviterId), eq(invites.mintedBy, 'member')));
    if (mine.some((i) => stateOf(i, o.now) === 'open')) throw new CoreError('STATE_CONFLICT', 'You already have an open link', undefined, { field: 'invite', reason: 'one_open' });
    if (mine.filter((i) => stateOf(i, o.now) === 'used' || stateOf(i, o.now) === 'open').length >= o.max) throw new CoreError('RATE_LIMITED', 'No more links for now', undefined, { field: 'invite', reason: 'limit' });
    const id = randomUUID();
    const code = deriveMemberInviteCode(o.pepper, id);
    const expiresAt = new Date(o.now.getTime() + o.days * 86_400_000);
    await t.insert(invites).values({ id, codeHash: inviteHash(o.pepper, normalizeInvite(code)!), note: 'member', createdAt: o.now, expiresAt, test: o.test, manaTenths: 0, funding: 'none', fundedAt: o.now, inviterId: o.inviterId, mintedBy: 'member' });
    return { id, code, expiresAt };
  });
}

export async function listMemberInvites(db: Db, o: { pepper: string; inviterId: string; now: Date; max: number }) {
  const mine = await db.select().from(invites).where(and(eq(invites.inviterId, o.inviterId), eq(invites.mintedBy, 'member'))).orderBy(desc(invites.createdAt));
  const items = mine.map((i) => {
    const state = stateOf(i, o.now);
    return { id: i.id, state, createdAt: i.createdAt.toISOString(), expiresAt: i.expiresAt?.toISOString() ?? null, usedAt: i.usedAt?.toISOString() ?? null, ...(state === 'open' ? { code: deriveMemberInviteCode(o.pepper, i.id) } : {}) };
  });
  const spent = items.filter((i) => i.state === 'used' || i.state === 'open').length;
  return { items, remaining: Math.max(0, o.max - spent), canMake: spent < o.max && !items.some((i) => i.state === 'open') };
}

export async function revokeMemberInvite(db: Db, o: { inviterId: string; id: string; now: Date }): Promise<void> {
  const [i] = await db.select().from(invites).where(and(eq(invites.id, o.id), eq(invites.inviterId, o.inviterId), eq(invites.mintedBy, 'member'))).limit(1);
  if (!i) throw notFound('Invite not found');
  if (i.usedAt) throw new CoreError('STATE_CONFLICT', 'That link was already used');
  await db.update(invites).set({ revokedAt: i.revokedAt ?? o.now, expiresAt: o.now }).where(and(eq(invites.id, o.id), isNull(invites.usedAt)));
}
