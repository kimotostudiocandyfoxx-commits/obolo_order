import { HttpStatus, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { batiTalkMessages } from '../db/schema';

type Row = typeof batiTalkMessages.$inferSelect;
type NewRow = typeof batiTalkMessages.$inferInsert;

/** client 2026-12-09: {bati}'s talks are kept this long on the server (docs/privacy/room-bookmarks.md) */
export const BATI_TALK_RETAIN_DAYS = 88;
/** one message's body, as stored (bytes of its JSON) */
export const BATI_MSG_MAX_BYTES = 4096;
/** a string inside a body */
const STR_MAX = 2000;
/** saves (pages of up to 50 messages) a member may send a day */
export const BATI_PUSH_DAILY_CAP = 600;
/** messages one talk keeps on the server (the newest) */
export const BATI_TALK_MAX_MSGS = 400;

export const TalkIdParam = z.string().regex(/^[A-Za-z0-9_-]{4,64}$/);
export const PushTalkBody = z.object({
  talkAt: z.string().datetime({ offset: true }).max(40),
  msgs: z
    .array(
      z.object({
        id: z.string().regex(/^[A-Za-z0-9_.:-]{1,80}$/),
        pos: z.number().int().min(0).max(100_000),
        msg: z.record(z.string(), z.unknown()),
      }),
    )
    .min(1)
    .max(50),
});
export type PushTalkBody = z.infer<typeof PushTalkBody>;

export type TalkSummary = { talkId: string; talkAt: string; count: number; lastAt: string };
export type TalkMessage = { id: string; pos: number; msg: Record<string, unknown> };

/**
 * A message's body made safe to keep: no data: URLs (a file or picture is a link to what is already stored), strings cut,
 * the who kept, at most BATI_MSG_MAX_BYTES (a body still too big keeps only its small fields). null: nothing worth keeping.
 */
export function keepBody(msg: Record<string, unknown>): Record<string, unknown> | null {
  const walk = (v: unknown, depth: number): unknown => {
    if (depth > 6) return undefined;
    if (typeof v === 'string') return v.startsWith('data:') || v.startsWith('blob:') ? undefined : v.length > STR_MAX ? v.slice(0, STR_MAX) : v;
    if (typeof v === 'number' || typeof v === 'boolean' || v === null) return v;
    if (Array.isArray(v)) return v.slice(0, 40).map((x) => walk(x, depth + 1)).filter((x) => x !== undefined);
    if (typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
        const w = walk(x, depth + 1);
        if (w !== undefined) o[k] = w;
      }
      return o;
    }
    return undefined;
  };
  const who = msg.who;
  if (who !== 'me' && who !== 'bati' && who !== 'work') return null;
  let body = walk(msg, 0) as Record<string, unknown>;
  if (Buffer.byteLength(JSON.stringify(body)) > BATI_MSG_MAX_BYTES) {
    // too big (a long book, many found works): the words and the work's identity only
    const w = body.work as Record<string, unknown> | undefined;
    body = {
      who,
      ...(typeof body.text === 'string' ? { text: (body.text as string).slice(0, 1200) } : {}),
      ...(w ? { work: Object.fromEntries(['id', 'kind', 'status', 'title', 'image', 'poster', 'audio', 'video', 'job', 'ref'].filter((k) => w[k] !== undefined).map((k) => [k, w[k]])) } : {}),
    };
    if (Buffer.byteLength(JSON.stringify(body)) > BATI_MSG_MAX_BYTES) return null;
  }
  return body;
}

/**
 * Client 2026-12-09: {bati}'s talks on the server for 88 days — the same talk on every device of the account. Only the
 * member's own rows, always by user id. The DB calls are their own methods (the tests stand in for them).
 */
@Injectable()
export class TalksService {
  constructor(private readonly db: Database) {}

  private cutoff(now: Date) {
    return new Date(now.getTime() - BATI_TALK_RETAIN_DAYS * 86400_000);
  }

  /** the member's talks of the last 88 days, newest first */
  async list(userId: string, now = new Date()): Promise<TalkSummary[]> {
    await this.purgeMember(userId, this.cutoff(now));
    return this.summaries(userId, this.cutoff(now));
  }

  async messages(userId: string, talkId: string, now = new Date()): Promise<TalkMessage[]> {
    const rows = await this.rows(userId, talkId, this.cutoff(now));
    return rows.map((r) => ({ id: r.id, pos: r.pos, msg: r.body }));
  }

  /** saves (or replaces, by id) a page of a talk's messages; `counted` is today's number of saves including this one */
  async push(userId: string, talkId: string, b: PushTalkBody, counted: number, now = new Date()): Promise<{ saved: number }> {
    if (counted > BATI_PUSH_DAILY_CAP) throw apiError(HttpStatus.TOO_MANY_REQUESTS, 'TALK_SAVE_CAP', 'Too many messages saved today');
    const talkAt = new Date(b.talkAt);
    const rows: NewRow[] = [];
    for (const m of b.msgs) {
      const body = keepBody(m.msg);
      if (!body) continue;
      rows.push({ userId, talkId, id: m.id, talkAt, pos: m.pos, who: String(body.who), body, updatedAt: now });
    }
    if (rows.length) await this.upsert(rows);
    return { saved: rows.length };
  }

  async remove(userId: string, talkId: string): Promise<{ ok: true }> {
    await this.deleteTalk(userId, talkId);
    return { ok: true };
  }

  /** the scheduled purge: a page of messages older than 88 days, everyone's */
  async purge(limit: number, now = new Date()): Promise<{ removed: number }> {
    return { removed: await this.purgeOld(this.cutoff(now), limit) };
  }

  // --- the table ------------------------------------------------------------------------------------------------

  protected async summaries(userId: string, since: Date): Promise<TalkSummary[]> {
    const rows = await this.db.write
      .select({ talkId: batiTalkMessages.talkId, talkAt: sql<Date>`min(${batiTalkMessages.talkAt})`, count: sql<number>`count(*)::int`, lastAt: sql<Date>`max(${batiTalkMessages.updatedAt})` })
      .from(batiTalkMessages)
      .where(and(eq(batiTalkMessages.userId, userId), gte(batiTalkMessages.createdAt, since)))
      .groupBy(batiTalkMessages.talkId)
      .orderBy(desc(sql`max(${batiTalkMessages.updatedAt})`))
      .limit(200);
    return rows.map((r) => ({ talkId: r.talkId, talkAt: new Date(r.talkAt).toISOString(), count: r.count, lastAt: new Date(r.lastAt).toISOString() }));
  }
  protected async rows(userId: string, talkId: string, since: Date): Promise<Row[]> {
    return this.db.write
      .select()
      .from(batiTalkMessages)
      .where(and(eq(batiTalkMessages.userId, userId), eq(batiTalkMessages.talkId, talkId), gte(batiTalkMessages.createdAt, since)))
      .orderBy(asc(batiTalkMessages.pos), asc(batiTalkMessages.createdAt))
      .limit(BATI_TALK_MAX_MSGS);
  }
  protected async upsert(rows: NewRow[]): Promise<void> {
    await this.db.write
      .insert(batiTalkMessages)
      .values(rows)
      .onConflictDoUpdate({ target: [batiTalkMessages.userId, batiTalkMessages.talkId, batiTalkMessages.id], set: { body: sql`excluded.body`, pos: sql`excluded.pos`, who: sql`excluded.who`, updatedAt: sql`excluded.updated_at` } });
  }
  protected async deleteTalk(userId: string, talkId: string): Promise<void> {
    await this.db.write.delete(batiTalkMessages).where(and(eq(batiTalkMessages.userId, userId), eq(batiTalkMessages.talkId, talkId)));
  }
  protected async purgeMember(userId: string, before: Date): Promise<void> {
    await this.db.write.delete(batiTalkMessages).where(and(eq(batiTalkMessages.userId, userId), lt(batiTalkMessages.createdAt, before)));
  }
  protected async purgeOld(before: Date, limit: number): Promise<number> {
    const r = await this.db.write.execute(
      sql`DELETE FROM ${batiTalkMessages} WHERE ctid IN (SELECT ctid FROM ${batiTalkMessages} WHERE ${batiTalkMessages.createdAt} < ${before} LIMIT ${limit})`,
    );
    return (r as unknown as { rowCount?: number }).rowCount ?? 0;
  }
}
