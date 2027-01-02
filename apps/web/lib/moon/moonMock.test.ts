import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildMoonWorld, ME } from './moonMock';
import { DEMO_FRIEND_IDS } from '@/lib/moon3d/demoFriends';
import { layoutRing } from './ringLayout';

describe('moon mock world', () => {
  // the mock world seeds the chat past relative to `nowMs` but the ring bands (near / mid / far) read the live clock: pin it, or the test ages with the calendar (it failed 13 days after 2026-12-20)
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 20) }));
  afterEach(() => void vi.useRealTimers());
  it('has a ring in pages of 12 with chatted friends first and never-chatted last', async () => {
    const w = buildMoonWorld(Date.UTC(2026, 11, 20));
    const p1 = await w.api.ring({ limit: 12 });
    expect(p1.items.length).toBe(12);
    expect(p1.nextCursor).toBe('12');
    const all = [...p1.items, ...(await w.api.ring({ cursor: '12', limit: 12 })).items, ...(await w.api.ring({ cursor: '24', limit: 12 })).items];
    expect(all.length).toBe(DEMO_FRIEND_IDS.length); // only the demo friends (their 3D head has a 2D partner)
    const firstNever = all.findIndex((f) => !f.lastChatAt);
    expect(all.slice(firstNever).every((f) => !f.lastChatAt && f.band === 'far')).toBe(true);
    expect(all.slice(0, firstNever).filter((f) => f.band === 'near').length).toBeGreaterThan(3);
    // never chatted: newest ダチ first
    const never = all.slice(firstNever).map((f) => f.dachiSince);
    expect([...never].sort().reverse()).toEqual(never);
  });
  it('draws 12 of them and shows unread', async () => {
    const w = buildMoonWorld(Date.UTC(2026, 11, 20));
    const ring = await w.api.ring({ limit: 50 });
    expect(layoutRing(ring.items).friends.length).toBe(12);
    expect(ring.unreadTotal).toBeGreaterThan(10);
    const list = await w.api.threads({ unread: true });
    expect(list.items.every((t) => t.unread > 0)).toBe(true);
    expect((await w.api.threads({ q: w.nameOf(w.ids[0]) })).items.length).toBeGreaterThanOrEqual(1);
    expect((await w.api.threads({ type: 'group' })).items.length).toBe(2);
  });
  it('sending works and counts as read', async () => {
    const w = buildMoonWorld(Date.UTC(2026, 11, 20));
    const th = await w.api.openDm(w.ids[0]);
    expect(th.unread).toBeGreaterThan(0);
    const r = await w.api.send(th.id, { kind: 'text', text: 'やあ' });
    expect(r.message.senderId).toBe(ME);
    expect((await w.api.thread(th.id)).unread).toBe(0);
  });
});
