import { and, eq, lt, or, isNull } from 'drizzle-orm';
import type { Db } from '../db/db';
import { users } from '../db/schema';
import type { WhoAmI } from './bridge';

export type UserRow = typeof users.$inferSelect;

const HANDLE_RE = /^[a-z0-9_]{3,20}$/;
const RESERVED = new Set(['admin', 'obolo', 'support', 'root', 'moon', 'system', 'staff', 'help']);

/**
 * First sight of an old user creates the core row with the SAME id (CORE-DESIGN §0.4). Later sights keep the display name in step with
 * the old profile (the old API is the profile's source in M1) and fill the birth year once. The old handle is taken only when it already
 * obeys core's handle rule, is not reserved and is free.
 */
export async function upsertFromOld(db: Db, w: WhoAmI, now: Date): Promise<UserRow> {
  const [cur] = await db.select().from(users).where(eq(users.id, w.id)).limit(1);
  if (cur) {
    const patch: Partial<typeof users.$inferInsert> = {};
    // once the member has made their profile in the core, the core owns the name (the old login must not overwrite it)
    if (cur.displayName !== w.displayName && cur.profileCompletedAt == null) patch.displayName = w.displayName;
    if (cur.birthYear == null && w.birthYear != null && w.birthYear >= 1900 && w.birthYear <= 2100) patch.birthYear = w.birthYear;
    if (Object.keys(patch).length === 0) return cur;
    const [u] = await db.update(users).set({ ...patch, updatedAt: now }).where(eq(users.id, w.id)).returning();
    return u;
  }
  const h = w.handle?.toLowerCase() ?? null;
  let handle: string | null = null;
  if (h && HANDLE_RE.test(h) && !RESERVED.has(h)) {
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.handle, h)).limit(1);
    if (!taken) handle = h;
  }
  const [u] = await db
    .insert(users)
    .values({
      id: w.id,
      displayName: w.displayName,
      handle,
      birthYear: w.birthYear != null && w.birthYear >= 1900 && w.birthYear <= 2100 ? w.birthYear : null,
      kind: 'member',
      test: false,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing({ target: users.id })
    .returning();
  if (u) return u;
  const [again] = await db.select().from(users).where(eq(users.id, w.id)).limit(1); // another request made it a moment ago
  return again;
}

/** online = seen within the last 5 minutes; the stamp is written at most once a minute per user */
export const ONLINE_WINDOW_MS = 5 * 60_000;
export const SEEN_EVERY_MS = 60_000;
export async function touchSeen(db: Db, userId: string, now: Date): Promise<void> {
  await db
    .update(users)
    .set({ lastSeenAt: now })
    .where(and(eq(users.id, userId), or(isNull(users.lastSeenAt), lt(users.lastSeenAt, new Date(now.getTime() - SEEN_EVERY_MS)))));
}
export const isOnline = (lastSeenAt: Date | null, now: Date): boolean => !!lastSeenAt && now.getTime() - lastSeenAt.getTime() < ONLINE_WINDOW_MS;
