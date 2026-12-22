import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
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

/** ADMIN ONLY (scripts/mint-invites.ts and tests): creates `count` invite codes and returns them; only their HMAC is stored */
export async function mintInvites(
  db: Db,
  o: { pepper: string; count: number; now: Date; expiresInDays?: number; note?: string; test: boolean },
): Promise<string[]> {
  if (!Number.isInteger(o.count) || o.count < 1 || o.count > 500) throw new Error('count must be 1-500');
  const codes: string[] = [];
  for (let i = 0; i < o.count; i++) {
    const code = newInviteCode();
    await db.insert(invites).values({
      id: randomUUID(), codeHash: inviteHash(o.pepper, normalizeInvite(code)!), note: o.note ?? null, createdAt: o.now,
      expiresAt: o.expiresInDays ? new Date(o.now.getTime() + o.expiresInDays * 86_400_000) : null, test: o.test,
    });
    codes.push(code);
  }
  return codes;
}

/** is this hash an unused, unexpired invite? (read only; the single-use claim happens in verify) */
export async function inviteIsOpen(db: Db, hash: string, now: Date): Promise<boolean> {
  const [r] = await db.select({ id: invites.id }).from(invites).where(and(eq(invites.codeHash, hash), isNull(invites.usedAt), or(isNull(invites.expiresAt), gt(invites.expiresAt, now)))).limit(1);
  return !!r;
}
