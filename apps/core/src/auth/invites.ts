import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, gt, isNotNull, isNull, or } from 'drizzle-orm';
import type { Db } from '../db/db';
import { invites } from '../db/schema';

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
