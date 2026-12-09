import { HttpStatus, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { batiRooms } from '../db/schema';

type Row = typeof batiRooms.$inferSelect;
type NewRow = typeof batiRooms.$inferInsert;

/** at most this many bookmarks a member (the least recently touched go first) */
export const BATI_ROOMS_MAX = 120;
/** bookmarks untouched this long are swept (docs/privacy/room-bookmarks.md) */
export const BATI_ROOMS_RETAIN_DAYS = 400;
export const ROOM_SUMMARY_MAX = 600;

const ROOM_KINDS = ['look', 'bati', 'voice', 'art', 'song', 'video', 'radio', 'novel', 'game', 'goods'] as const;
/** control characters out, spaces folded */
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
const iso = z.string().datetime({ offset: true }).max(40);
/** a picture link: the app's own path or an https URL */
const thumb = z
  .string()
  .max(500)
  .refine((v) => v.startsWith('/') || /^https:\/\//.test(v), 'thumb must be a path or an https URL');

export const RoomIdParam = z.string().regex(/^[A-Za-z0-9_-]{4,64}$/);
export const SaveRoomBody = z.object({
  kind: z.enum(ROOM_KINDS),
  title: z.string().max(80).nullish(),
  workId: z.string().max(80).nullish(),
  thumb: thumb.nullish(),
  spell: z.array(z.string().max(40)).max(24).nullish(),
  summary: z.string().max(ROOM_SUMMARY_MAX + 200).nullish(),
  status: z.enum(['making', 'done']).optional(),
  doneAt: iso.nullish(),
  seenAt: iso.nullish(),
  toldAt: iso.nullish(),
  createdAt: iso.nullish(),
});
export type SaveRoomBody = z.infer<typeof SaveRoomBody>;

export type RoomBookmark = {
  id: string;
  kind: string;
  title: string | null;
  workId: string | null;
  thumb: string | null;
  spell: string[];
  summary: string | null;
  status: 'making' | 'done';
  doneAt: string | null;
  seenAt: string | null;
  toldAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export const view = (r: Row): RoomBookmark => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  workId: r.workId,
  thumb: r.thumb,
  spell: r.spellJson ?? [],
  summary: r.summary,
  status: r.status === 'done' ? 'done' : 'making',
  doneAt: r.doneAt?.toISOString() ?? null,
  seenAt: r.seenAt?.toISOString() ?? null,
  toldAt: r.toldAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

/** the later of two marks (two devices: a mark never goes back) */
export function laterMark(a: Date | null | undefined, b: string | null | undefined): Date | null {
  const bd = b ? new Date(b) : null;
  if (!a) return bd;
  if (!bd) return a;
  return bd > a ? bd : a;
}

/** the row a save makes from the body and the row already kept (null: a new room) */
export function mergeRoom(userId: string, id: string, b: SaveRoomBody, old: Row | null, now = new Date()): NewRow {
  const text = (v: string | null | undefined, max: number, was: string | null | undefined) => (v === undefined ? (was ?? null) : v === null ? null : clean(v).slice(0, max) || null);
  const doneAt = laterMark(old?.doneAt, b.doneAt);
  return {
    userId,
    id,
    kind: b.kind,
    title: text(b.title, 80, old?.title),
    workId: text(b.workId, 80, old?.workId),
    thumb: b.thumb === undefined ? (old?.thumb ?? null) : (b.thumb ?? null),
    spellJson: b.spell === undefined ? (old?.spellJson ?? null) : b.spell ? b.spell.map((t) => clean(t)).filter(Boolean).slice(0, 24) : null,
    summary: text(b.summary, ROOM_SUMMARY_MAX, old?.summary),
    // once done it stays done (a later making in the same room is a new version of a done room)
    status: old?.status === 'done' || b.status === 'done' || doneAt ? 'done' : 'making',
    doneAt,
    seenAt: laterMark(old?.seenAt, b.seenAt),
    toldAt: laterMark(old?.toldAt, b.toldAt),
    createdAt: old?.createdAt ?? (b.createdAt ? new Date(b.createdAt) : now),
    updatedAt: now,
  };
}

/**
 * Client 2026-12-09 (「ロビーと魔法の部屋」): the magic rooms' bookmarks on the server — GET / PUT / DELETE, only the
 * member's own (always by user id). The talk itself never comes here. The DB calls are their own methods (the tests stand
 * in for them).
 */
@Injectable()
export class RoomsService {
  constructor(private readonly db: Database) {}

  async list(userId: string, now = new Date()): Promise<RoomBookmark[]> {
    // the retention sweep, cheaply per member as their list is read
    await this.sweep(userId, new Date(now.getTime() - BATI_ROOMS_RETAIN_DAYS * 86400_000));
    return (await this.rows(userId)).map(view);
  }

  async save(userId: string, id: string, b: SaveRoomBody, now = new Date()): Promise<RoomBookmark> {
    const old = await this.one(userId, id);
    const row = await this.upsert(mergeRoom(userId, id, b, old, now));
    if (!old) await this.trim(userId, BATI_ROOMS_MAX);
    return view(row);
  }

  async remove(userId: string, id: string): Promise<{ ok: true }> {
    if (!(await this.delete(userId, id))) throw apiError(HttpStatus.NOT_FOUND, 'ROOM_NOT_FOUND', 'Room not found');
    return { ok: true };
  }

  // --- the table ------------------------------------------------------------------------------------------------

  protected async rows(userId: string): Promise<Row[]> {
    return this.db.write.select().from(batiRooms).where(eq(batiRooms.userId, userId)).orderBy(desc(batiRooms.updatedAt)).limit(BATI_ROOMS_MAX);
  }
  protected async one(userId: string, id: string): Promise<Row | null> {
    const [r] = await this.db.write.select().from(batiRooms).where(and(eq(batiRooms.userId, userId), eq(batiRooms.id, id))).limit(1);
    return r ?? null;
  }
  protected async upsert(v: NewRow): Promise<Row> {
    const { userId: _u, id: _i, createdAt: _c, ...set } = v;
    const [row] = await this.db.write.insert(batiRooms).values(v).onConflictDoUpdate({ target: [batiRooms.userId, batiRooms.id], set }).returning();
    return row;
  }
  protected async delete(userId: string, id: string): Promise<boolean> {
    const r = await this.db.write.delete(batiRooms).where(and(eq(batiRooms.userId, userId), eq(batiRooms.id, id))).returning({ id: batiRooms.id });
    return r.length > 0;
  }
  /** past the cap the least recently touched go */
  protected async trim(userId: string, max: number): Promise<void> {
    const [{ n }] = await this.db.write.select({ n: sql<number>`count(*)::int` }).from(batiRooms).where(eq(batiRooms.userId, userId));
    if (n <= max) return;
    const cut = await this.db.write.select({ id: batiRooms.id }).from(batiRooms).where(eq(batiRooms.userId, userId)).orderBy(asc(batiRooms.updatedAt)).limit(n - max);
    for (const c of cut) await this.delete(userId, c.id);
  }
  protected async sweep(userId: string, before: Date): Promise<void> {
    await this.db.write.delete(batiRooms).where(and(eq(batiRooms.userId, userId), lt(batiRooms.updatedAt, before)));
  }
}
