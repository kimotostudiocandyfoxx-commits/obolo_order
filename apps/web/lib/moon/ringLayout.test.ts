import { describe, expect, it } from 'vitest';
import type { ChatRingFriend } from '@/lib/core/chat/types';
import { bandOf, insideBati, insideSofa, layoutRing, pickVisible, SHOWN } from './ringLayout';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 20);
const mk = (i: number, ageDays: number | null): ChatRingFriend => ({
  userId: `f${i}`, displayName: `f${i}`, memberColor: null, headVersion: null,
  lastChatAt: ageDays == null ? null : new Date(NOW - ageDays * DAY).toISOString(),
  band: bandOf(ageDays == null ? null : new Date(NOW - ageDays * DAY).toISOString(), NOW), unread: 0, threadId: null, dachiSince: new Date(NOW - (100 + i) * DAY).toISOString(),
});
const world = () => [...[0.1, 1, 2, 3, 5, 6.9, 7.5, 9].map((d, i) => mk(i, d)), ...[20, 29.9, 31, 60, 200].map((d, i) => mk(10 + i, d)), ...Array.from({ length: 20 }, (_, i) => mk(30 + i, null))];

describe('bandOf', () => {
  it('buckets by days since the last chat', () => {
    expect(bandOf(new Date(NOW - 7 * DAY).toISOString(), NOW)).toBe('near');
    expect(bandOf(new Date(NOW - 7.01 * DAY).toISOString(), NOW)).toBe('mid');
    expect(bandOf(new Date(NOW - 30 * DAY).toISOString(), NOW)).toBe('mid');
    expect(bandOf(new Date(NOW - 31 * DAY).toISOString(), NOW)).toBe('far');
    expect(bandOf(null, NOW)).toBe('far');
  });
});

describe('pickVisible', () => {
  it('draws at most SHOWN, near first, never everybody', () => {
    const v = pickVisible(world());
    expect(v.length).toBe(SHOWN);
    expect(v.filter((x) => x.band === 'near').length).toBe(6);
    expect(v.filter((x) => x.band === 'mid').length).toBe(4);
    expect(new Set(v.map((x) => x.friend.userId)).size).toBe(v.length);
  });
  it('streams far faces in without touching near and mid', () => {
    const a = pickVisible(world(), 0);
    const b = pickVisible(world(), 1);
    const c = pickVisible(world(), 2);
    const inner = (l: typeof a) => l.filter((x) => x.band !== 'far').map((x) => x.friend.userId).join();
    expect(inner(b)).toBe(inner(a));
    const far = (l: typeof a) => l.filter((x) => x.band === 'far').map((x) => x.friend.userId);
    expect(far(b)).not.toEqual(far(a));
    expect(far(c)).not.toEqual(far(b));
  });
  it('keeps never-chatted friends in the far ring in the order they arrive (dachi date)', () => {
    const v = pickVisible([mk(1, null), mk(2, null)]);
    expect(v.map((x) => x.band)).toEqual(['far', 'far']);
    expect(v.map((x) => x.friend.userId)).toEqual(['f1', 'f2']);
  });
  it('a small world draws everybody', () => {
    expect(pickVisible([mk(1, 1), mk(2, 40)]).length).toBe(2);
    expect(pickVisible([]).length).toBe(0);
  });
});

describe('layoutRing', () => {
  const L = layoutRing(world(), { groups: 2 });
  it('farther bands stand farther from the centre', () => {
    const r = (b: string) => L.friends.filter((p) => p.band === b).map((p) => Math.hypot((p.x - 0.5) / 0.3, (p.y - 0.7) / 0.15));
    expect(Math.max(...r('near'))).toBeLessThan(Math.min(...r('far')));
  });
  it('nobody stands inside Bati or on the sofa and everybody is on the stage', () => {
    for (const p of L.friends) {
      expect(insideBati(p.x, p.y)).toBe(false);
      expect(insideSofa(p.x, p.y)).toBe(false);
      expect(p.x).toBeGreaterThan(0.03);
      expect(p.x).toBeLessThan(0.97);
      expect(p.y).toBeGreaterThan(0.43);
      expect(p.y).toBeLessThan(0.97);
    }
  });
  it('no two figures of a band share a spot, and the group clusters have room', () => {
    const all = [...L.friends.map((p) => p), ...L.groups];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(Math.hypot((all[i].x - all[j].x) * 1.44, all[i].y - all[j].y)).toBeGreaterThan(0.05);
    expect(L.groups.length).toBe(2);
  });
  it('is deterministic', () => {
    expect(layoutRing(world(), { groups: 2 })).toEqual(L);
  });
});
