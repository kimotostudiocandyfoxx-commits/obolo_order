import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { AuthGuard } from '../auth/auth.guard';
import type { batiRooms, batiTalkMessages } from '../db/schema';
import { RoomsController } from './rooms.controller';
import { BATI_ROOMS_MAX, laterMark, mergeRoom, RoomIdParam, RoomsService, SaveRoomBody } from './rooms.service';
import { BATI_MSG_MAX_BYTES, BATI_PUSH_DAILY_CAP, keepBody, PushTalkBody, TalksService } from './talks.service';

type RoomRow = typeof batiRooms.$inferSelect;
type MsgRow = typeof batiTalkMessages.$inferSelect;

function roomsOf() {
  const rows: RoomRow[] = [];
  const s = new RoomsService({} as never);
  Object.assign(s, {
    rows: async (u: string) => rows.filter((r) => r.userId === u).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
    one: async (u: string, id: string) => rows.find((r) => r.userId === u && r.id === id) ?? null,
    upsert: async (v: RoomRow) => {
      const i = rows.findIndex((r) => r.userId === v.userId && r.id === v.id);
      if (i >= 0) rows[i] = { ...rows[i], ...v, createdAt: rows[i].createdAt };
      else rows.push(v);
      return rows.find((r) => r.userId === v.userId && r.id === v.id)!;
    },
    delete: async (u: string, id: string) => {
      const i = rows.findIndex((r) => r.userId === u && r.id === id);
      if (i < 0) return false;
      rows.splice(i, 1);
      return true;
    },
    trim: async (u: string, max: number) => {
      const mine = rows.filter((r) => r.userId === u).sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime());
      for (const r of mine.slice(0, Math.max(0, mine.length - max))) rows.splice(rows.indexOf(r), 1);
    },
    sweep: async (u: string, before: Date) => {
      for (const r of rows.filter((x) => x.userId === u && x.updatedAt < before)) rows.splice(rows.indexOf(r), 1);
    },
  });
  return { s, rows };
}

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

describe('room bookmarks (client 2026-12-09)', () => {
  it('signed-in members only', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, RoomsController)).toContain(AuthGuard);
  });

  it('saves, lists only the member’s own, and deletes', async () => {
    const { s } = roomsOf();
    await s.save(A, 'room-abc1', SaveRoomBody.parse({ kind: 'song', spell: ['夜', 'ポップ'], summary: '曲の部屋。' }));
    await s.save(B, 'room-zzz9', SaveRoomBody.parse({ kind: 'art' }));
    const mine = await s.list(A);
    expect(mine.map((r) => r.id)).toEqual(['room-abc1']);
    expect(mine[0].spell).toEqual(['夜', 'ポップ']);
    await expect(s.remove(B, 'room-abc1')).rejects.toThrow();
    await s.remove(A, 'room-abc1');
    expect(await s.list(A)).toEqual([]);
  });

  it('marks only move forward and done stays done (two devices)', async () => {
    const { s } = roomsOf();
    await s.save(A, 'room-abc1', SaveRoomBody.parse({ kind: 'song', doneAt: '2026-12-09T10:00:00.000Z', seenAt: '2026-12-09T11:00:00.000Z' }));
    const r = await s.save(A, 'room-abc1', SaveRoomBody.parse({ kind: 'song', status: 'making', seenAt: '2026-12-09T09:00:00.000Z', title: 'よるのステップ' }));
    expect(r.status).toBe('done');
    expect(r.seenAt).toBe('2026-12-09T11:00:00.000Z');
    expect(r.title).toBe('よるのステップ');
    expect(laterMark(null, null)).toBeNull();
  });

  it('caps the summary, cleans control characters, keeps old fields when left out', () => {
    const old = mergeRoom(A, 'room-abc1', SaveRoomBody.parse({ kind: 'art', title: 'A\u0001B', summary: 'x'.repeat(700) }), null);
    expect(old.title).toBe('AB');
    expect(old.summary!.length).toBe(600);
    const next = mergeRoom(A, 'room-abc1', SaveRoomBody.parse({ kind: 'art' }), old as RoomRow);
    expect(next.title).toBe('AB');
  });

  it('refuses bad ids and unsafe pictures', () => {
    expect(RoomIdParam.safeParse('room-abc1').success).toBe(true);
    expect(RoomIdParam.safeParse('../x').success).toBe(false);
    expect(SaveRoomBody.safeParse({ kind: 'art', thumb: 'javascript:alert(1)' }).success).toBe(false);
    expect(SaveRoomBody.safeParse({ kind: 'lookup' }).success).toBe(false);
  });

  it('past the cap the least recently touched go', async () => {
    const { s, rows } = roomsOf();
    for (let i = 0; i < BATI_ROOMS_MAX + 3; i++) await s.save(A, `room-${String(i).padStart(4, '0')}`, SaveRoomBody.parse({ kind: 'art' }), new Date(Date.UTC(2026, 11, 1) + i * 1000));
    expect(rows.length).toBe(BATI_ROOMS_MAX);
    expect(rows.some((r) => r.id === 'room-0000')).toBe(false);
  });
});

function talksOf() {
  const rows: MsgRow[] = [];
  const s = new TalksService({} as never);
  Object.assign(s, {
    summaries: async (u: string) => [...new Set(rows.filter((r) => r.userId === u).map((r) => r.talkId))].map((t) => ({ talkId: t, talkAt: '', count: rows.filter((r) => r.talkId === t && r.userId === u).length, lastAt: '' })),
    rows: async (u: string, t: string, since: Date) => rows.filter((r) => r.userId === u && r.talkId === t && r.createdAt >= since).sort((a, b) => a.pos - b.pos),
    upsert: async (vs: MsgRow[]) => {
      for (const v of vs) {
        const i = rows.findIndex((r) => r.userId === v.userId && r.talkId === v.talkId && r.id === v.id);
        if (i >= 0) rows[i] = { ...rows[i], ...v, createdAt: rows[i].createdAt };
        else rows.push({ ...v, createdAt: v.createdAt ?? v.updatedAt });
      }
    },
    deleteTalk: async (u: string, t: string) => {
      for (const r of rows.filter((x) => x.userId === u && x.talkId === t)) rows.splice(rows.indexOf(r), 1);
    },
    purgeMember: async (u: string, before: Date) => {
      for (const r of rows.filter((x) => x.userId === u && x.createdAt < before)) rows.splice(rows.indexOf(r), 1);
    },
  });
  return { s, rows };
}

describe('Bati talks kept 88 days (client 2026-12-09)', () => {
  const body = (msgs: { id: string; pos: number; msg: Record<string, unknown> }[]) => PushTalkBody.parse({ talkAt: '2026-12-09T10:00:00.000Z', msgs });

  it('saves idempotently by id (a card that finished replaces itself) and reads back in order', async () => {
    const { s } = talksOf();
    await s.push(A, 'talk-1', body([{ id: 'm1', pos: 0, msg: { who: 'me', text: 'やっほー' } }, { id: 'm2', pos: 1, msg: { who: 'work', work: { id: 'w1', status: 'making' } } }]), 1);
    await s.push(A, 'talk-1', body([{ id: 'm2', pos: 1, msg: { who: 'work', work: { id: 'w1', status: 'ready', title: '月の猫' } } }]), 2);
    const got = await s.messages(A, 'talk-1');
    expect(got.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect((got[1].msg.work as { status: string }).status).toBe('ready');
    expect(await s.messages(B, 'talk-1')).toEqual([]);
  });

  it('never keeps data: URLs, cuts too-big bodies to their identity, drops unknown speakers', () => {
    expect(keepBody({ who: 'me', text: 'x', file: { url: 'data:image/png;base64,AAAA', name: 'a.png' } })).toEqual({ who: 'me', text: 'x', file: { name: 'a.png' } });
    const big = keepBody({ who: 'work', work: { id: 'w', kind: 'novel', status: 'ready', book: { chapters: Array.from({ length: 20 }, () => 'あ'.repeat(1500)) } } })!;
    expect(Buffer.byteLength(JSON.stringify(big))).toBeLessThanOrEqual(BATI_MSG_MAX_BYTES);
    expect((big.work as { id: string }).id).toBe('w');
    expect(keepBody({ who: 'system', text: 'x' })).toBeNull();
  });

  it('past the day’s cap it refuses calmly', async () => {
    const { s } = talksOf();
    await expect(s.push(A, 'talk-1', body([{ id: 'm1', pos: 0, msg: { who: 'me', text: 'a' } }]), BATI_PUSH_DAILY_CAP + 1)).rejects.toThrow();
  });

  it('messages older than 88 days are not read back', async () => {
    const { s, rows } = talksOf();
    await s.push(A, 'talk-1', body([{ id: 'm1', pos: 0, msg: { who: 'me', text: 'old' } }]), 1, new Date('2026-08-01T00:00:00Z'));
    rows[0].createdAt = new Date('2026-08-01T00:00:00Z');
    expect(await s.messages(A, 'talk-1', new Date('2026-12-09T00:00:00Z'))).toEqual([]);
  });
});
