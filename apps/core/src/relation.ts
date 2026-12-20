import { and, eq, or } from 'drizzle-orm';
import { ageBandOf } from '@obolo/core-types';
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

/** the ダチのみ switch that really applies: forced ON for an under-15 owner (R-DATA-17, legal review L1), else the stored switch */
export function effectiveFriendsOnly(owner: { friendsOnly: boolean; birthYear: number | null }, now: Date): boolean {
  return ageBandOf(owner.birthYear, now) === 'u15' ? true : owner.friendsOnly;
}

/** may this relation enter a plaza? (self and dachi always; a stranger only while ダチのみ is off) */
export const mayEnter = (relation: Exclude<ViewerRelation, 'blocked'>, friendsOnly: boolean): boolean => relation !== 'guest' || !friendsOnly;
