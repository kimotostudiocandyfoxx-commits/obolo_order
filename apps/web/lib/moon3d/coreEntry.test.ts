import { afterEach, describe, expect, it } from 'vitest';
import { chatFigureId, setChatFigureResolver } from './chatFlow';
import { entryOfThread, mockSummonSource } from './summon';
import { standInFor } from '@/lib/profile/look';
import type { ChatRingFriend, ChatThreadSummary } from '@/lib/core/chat/types';

const ME = '11111111-1111-4111-8111-111111111111';
const A = '22222222-2222-4222-8222-222222222222';
const B = '33333333-3333-4333-8333-333333333333';
const member = (userId: string, displayName: string) => ({ userId, displayName, memberColor: null, headVersion: null, gone: false, role: 'member' as const });
const th = (o: Partial<ChatThreadSummary> & { id: string; type: ChatThreadSummary['type'] }): ChatThreadSummary => ({ name: null, members: [], memberCount: 2, lastMessage: null, sortAt: '2026-12-20T00:00:00Z', unread: 0, muted: false, rev: '1', ...o });
const ring = (userId: string, displayName: string, o: Partial<ChatRingFriend> = {}): ChatRingFriend => ({ userId, displayName, memberColor: null, headVersion: null, lastChatAt: null, band: 'far', unread: 0, threadId: null, dachiSince: '2026-12-01T00:00:00Z', ...o });

describe('the plaza with the real core (stage 5A)', () => {
  afterEach(() => setChatFigureResolver(null));
  it('without the resolver the flat figure is the demo kit partner (nothing changed for the mock)', () => {
    const before = chatFigureId(A);
    setChatFigureResolver(standInFor);
    expect(chatFigureId(A)).toBe(standInFor(A));
    setChatFigureResolver(null);
    expect(chatFigureId(A)).toBe(before);
  });
  it('a real DM thread names the OTHER member (my own id is the core id, not "me")', () => {
    const t = th({ id: 't1', type: 'dm', members: [member(ME, 'わたし'), member(A, 'アキ')], unread: 2 });
    expect(entryOfThread(t, () => '', { me: ME })).toMatchObject({ id: A, kind: 'friend', name: 'アキ', unread: 2 });
  });
  it('group threads stay off the pad in the real plaza (dmOnly); the mock still lists them', () => {
    const g = th({ id: 'g1', type: 'group', name: 'へや', members: [member(ME, 'わたし'), member(A, 'アキ'), member(B, 'ビー')], memberCount: 3 });
    expect(entryOfThread(g, () => '', { me: ME, dmOnly: true })).toBeNull();
    expect(entryOfThread(g, () => '', { me: ME })).toMatchObject({ kind: 'group', id: 'g1' });
  });
  it('the real pad lists the ring friends who never chatted, after the chatted ones, with no Bati entry', async () => {
    const api = {
      threads: async () => ({ items: [th({ id: 't1', type: 'dm', members: [member(ME, 'わたし'), member(A, 'アキ')], lastMessage: { id: 'm', seq: '1', senderId: A, kind: 'text', preview: 'やあ', createdAt: '2026-12-22T00:00:00Z', deleted: false } }), th({ id: 'tb', type: 'bati', members: [member(ME, 'わたし')] })], nextCursor: null, unreadTotal: 0, rev: '1' }),
      ring: async () => ({ items: [ring(A, 'アキ'), ring(B, 'ビー')], nextCursor: null, unreadTotal: 0 }),
    };
    const src = mockSummonSource(api, () => '', () => 0, { me: ME, dmOnly: true });
    const r = await src.list({ cursor: null, limit: 12 });
    expect(r.items.map((e) => e.id)).toEqual([A, B]);
    expect(r.items.every((e) => e.kind === 'friend')).toBe(true);
  });
});
