import { describe, expect, it } from 'vitest';
import { CreateGroupBody, GROUP_MAX_MEMBERS, groupFaces, groupPlayOrder, groupRoom, nextAdmin, UpdateGroupBody } from './dachiGroup';

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('group talks (client 2026-12-08)', () => {
  it('a group is you and up to 7 ダチ, with a short name', () => {
    expect(CreateGroupBody.safeParse({ name: '月見部', memberIds: [U(1)] }).success).toBe(true);
    expect(CreateGroupBody.safeParse({ name: '月見部', memberIds: Array.from({ length: GROUP_MAX_MEMBERS }, (_, i) => U(i + 1)) }).success).toBe(false);
    expect(CreateGroupBody.safeParse({ name: '  ', memberIds: [U(1)] }).success).toBe(false);
    expect(CreateGroupBody.safeParse({ name: 'あ'.repeat(21), memberIds: [U(1)] }).success).toBe(false);
  });
  it('an update has to change something', () => {
    expect(UpdateGroupBody.safeParse({}).success).toBe(false);
    expect(UpdateGroupBody.safeParse({ admin: { userId: U(2), on: true } }).success).toBe(true);
  });
  it('room left', () => {
    expect(groupRoom(3)).toBe(5);
    expect(groupRoom(9)).toBe(0);
  });
  it('the first to have come in takes over when the last 管理者 leaves', () => {
    const t = (d: number) => new Date(2026, 11, d);
    expect(nextAdmin([{ userId: U(3), admin: false, joinedAt: t(5) }, { userId: U(2), admin: false, joinedAt: t(4) }])?.userId).toBe(U(2));
    expect(nextAdmin([{ userId: U(3), admin: true, joinedAt: t(5) }, { userId: U(2), admin: false, joinedAt: t(4) }])).toBeNull();
    expect(nextAdmin([])).toBeNull();
  });
  it('many unheard lines: the newest few, in the order they came, never your own', () => {
    const lines = Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, fromMe: i === 8, read: i < 2, createdAt: `2026-12-08T10:00:0${i}Z` }));
    expect(groupPlayOrder(lines, 4)).toEqual(['m5', 'm6', 'm7', 'm9']);
    expect(groupPlayOrder(lines.slice(0, 2))).toEqual([]);
  });
  it('the mark shows the others first', () => {
    expect(groupFaces([{ id: 'me', me: true }, { id: 'a', me: false }]).map((m) => m.id)).toEqual(['a', 'me']);
  });
});
