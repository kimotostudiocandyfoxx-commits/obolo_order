import { describe, expect, it } from 'vitest';
import type { ChatBand, ChatRingFriend } from '@/lib/core/chat/types';
import { friendColour, orbitPoint, planOrbits } from './orbits';
import { DOME, ORBIT } from './params';

const mk = (n: number, band: ChatBand, from = 0): ChatRingFriend[] =>
  Array.from({ length: n }, (_, i) => ({ userId: `${band}${from + i}`, displayName: 'x', memberColor: null, headVersion: null, lastChatAt: band === 'far' ? null : '2026-12-19T00:00:00Z', band, unread: 0, threadId: null, dachiSince: '2026-01-01T00:00:00Z' }));

describe('orbits', () => {
  it('shows about 12 and never all friends', () => {
    const o = planOrbits([...mk(10, 'near'), ...mk(8, 'mid'), ...mk(30, 'far')]);
    expect(o.length).toBe(12);
    expect(new Set(o.map((x) => x.userId)).size).toBe(12);
  });
  it('near friends fly lower, closer and bigger than far ones', () => {
    const o = planOrbits([...mk(3, 'near'), ...mk(3, 'mid'), ...mk(6, 'far')]);
    const avg = (b: ChatBand, k: 'radius' | 'height' | 'scale') => { const l = o.filter((x) => x.band === b); return l.reduce((s, x) => s + x[k], 0) / l.length; };
    expect(avg('near', 'radius')).toBeLessThan(avg('mid', 'radius'));
    expect(avg('mid', 'radius')).toBeLessThan(avg('far', 'radius'));
    expect(avg('near', 'height')).toBeLessThan(avg('far', 'height'));
    expect(avg('near', 'scale')).toBeGreaterThan(avg('mid', 'scale'));
    expect(avg('mid', 'scale')).toBeGreaterThan(avg('far', 'scale'));
  });
  it('every orbit stays outside the glass dome', () => {
    for (const x of planOrbits([...mk(6, 'near'), ...mk(4, 'mid'), ...mk(10, 'far')])) expect(x.radius - 0.5).toBeGreaterThan(DOME.r);
    expect(ORBIT.near.r).toBeGreaterThan(DOME.r);
  });
  it('flies slowly and keeps its radius', () => {
    const [o] = planOrbits(mk(1, 'near'));
    const a = orbitPoint(o, 0), b = orbitPoint(o, 10);
    expect(Math.hypot(a.x, a.z)).toBeCloseTo(o.radius, 5);
    expect(Math.hypot(b.x, b.z)).toBeCloseTo(o.radius, 5);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(2 * o.radius);
    expect(Math.abs(o.omega) * o.radius).toBeLessThan(1.2); // a gentle speed (units / s)
  });
  it('the far window streams new faces in with the step', () => {
    const f = [...mk(2, 'near'), ...mk(30, 'far')];
    const a = planOrbits(f, 0).map((x) => x.userId), b = planOrbits(f, 1).map((x) => x.userId);
    expect(a).not.toEqual(b);
    expect(a.length).toBe(12);
  });
  it('is deterministic and friendColour is stable', () => {
    const f = mk(5, 'near');
    expect(planOrbits(f)).toEqual(planOrbits(f));
    expect(friendColour({ userId: 'f1', memberColor: null })).toBe(friendColour({ userId: 'f1', memberColor: null }));
    expect(friendColour({ userId: 'f1', memberColor: '#aabbcc' })).toBe('#aabbcc');
  });
});
