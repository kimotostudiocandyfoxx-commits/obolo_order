import type { ChatBand, ChatRingFriend } from '@/lib/core/chat/types';
import { pickVisible, SHOWN } from '@/lib/moon/ringLayout';

/**
 * WHICH friends the Moon plaza has, and in what ORDER: the 2D ring's bucketing (near <= 7 d, mid <= 30 d, far = older or never chatted; about 12 at a time,
 * more stream in with the step) is reused as is. Where they stand and how they behave is Jupiter's (lib/moon3d/placement.ts, feel.ts); this file only picks.
 */
export type Picked = { userId: string; band: ChatBand };
export function pickFriends(friends: ChatRingFriend[], streamStep = 0): Picked[] {
  return pickVisible(friends, streamStep).map(({ friend, band }) => ({ userId: friend.userId, band }));
}
export const drawnCount = (friends: ChatRingFriend[], streamStep = 0) => Math.min(SHOWN, pickVisible(friends, streamStep).length);

/** a friend's accent colour: the member colour when the ring has one, else a soft colour from the id (stable) */
export function friendColour(f: Pick<ChatRingFriend, 'userId' | 'memberColor'>): string {
  if (f.memberColor && /^#[0-9a-f]{6}$/i.test(f.memberColor)) return f.memberColor;
  let h = 0;
  for (const c of f.userId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 72% 64%)`;
}
