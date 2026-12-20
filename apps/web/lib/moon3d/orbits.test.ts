import { describe, expect, it } from 'vitest';
import type { ChatBand, ChatRingFriend } from '@/lib/core/chat/types';
import { friendColour, pickFriends } from './orbits';

const mk = (n: number, band: ChatBand, from = 0): ChatRingFriend[] =>
  Array.from({ length: n }, (_, i) => ({ userId: `${band}${from + i}`, displayName: 'x', memberColor: null, headVersion: null, lastChatAt: band === 'far' ? null : '2026-12-19T00:00:00Z', band, unread: 0, threadId: null, dachiSince: '2026-01-01T00:00:00Z' }));

describe('which friends the plaza has (the ring bucketing)', () => {
  it('about 12, never all friends, near first then mid then far', () => {
    const p = pickFriends([...mk(10, 'near'), ...mk(8, 'mid'), ...mk(30, 'far')]);
    expect(p.length).toBe(12);
    expect(new Set(p.map((x) => x.userId)).size).toBe(12);
    const order = p.map((x) => ['near', 'mid', 'far'].indexOf(x.band));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('the far window streams new faces in with the step', () => {
    const f = [...mk(2, 'near'), ...mk(30, 'far')];
    expect(pickFriends(f, 0).map((x) => x.userId)).not.toEqual(pickFriends(f, 1).map((x) => x.userId));
  });
  it('is deterministic; friendColour is stable', () => {
    const f = mk(5, 'near');
    expect(pickFriends(f)).toEqual(pickFriends(f));
    expect(friendColour({ userId: 'f1', memberColor: null })).toBe(friendColour({ userId: 'f1', memberColor: null }));
    expect(friendColour({ userId: 'f1', memberColor: '#aabbcc' })).toBe('#aabbcc');
  });
});
