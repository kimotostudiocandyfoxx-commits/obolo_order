import { and, eq, or } from 'drizzle-orm';
import { ageBandOf, type PlazaLock } from '@obolo/core-types';
import type { Db } from './db/db';
import { blocks, friendships } from './db/schema';

export type ViewerRelation = 'self' | 'dachi' | 'guest' | 'blocked';

/** the one rule set (CORE-DESIGN §1): self first, then blocked (either direction), then a mutual friendship, else guest */
export function relationOf(f: { self: boolean; blocked: boolean; mutual: boolean }): ViewerRelation {
  if (f.self) return 'self';
  if (f.blocked) return 'blocked';
  return f.mutual ? 'dachi' : 'guest';
}

export async function viewerRelation(db: Db, viewerId: string, ownerId: string): Promise<ViewerRelation> {
  if (viewerId === ownerId) return 'self';
  const [b] = await db
    .select({ x: blocks.blockerId })
    .from(blocks)
    .where(or(and(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, ownerId)), and(eq(blocks.blockerId, ownerId), eq(blocks.blockedId, viewerId))))
    .limit(1);
  const [f] = await db
    .select({ x: friendships.userId })
    .from(friendships)
    .where(and(eq(friendships.userId, viewerId), eq(friendships.friendId, ownerId), eq(friendships.status, 'mutual')))
    .limit(1);
  return relationOf({ self: false, blocked: !!b, mutual: !!f });
}

/** the lock that really applies: an under-15 owner is always 'friends' (R-DATA-17, legal review L1) */
export function effectiveLock(owner: { plazaLock: string; birthYear: number | null }, now: Date): PlazaLock {
  if (ageBandOf(owner.birthYear, now) === 'u15') return 'friends';
  return owner.plazaLock === 'friends' ? 'friends' : 'open';
}

/** may this relation enter a plaza with this effective lock? (self and dachi always; guests only when open) */
export const mayEnter = (relation: Exclude<ViewerRelation, 'blocked'>, lock: PlazaLock): boolean => relation !== 'guest' || lock === 'open';
