import { and, eq } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import type { z } from 'zod';
import { CHAT_LIMITS, type ReportBody } from '@obolo/core-types';
import { blocks, users } from '../db/schema';
import { reports } from '../db/schema-chat';
import type { Db } from '../db/db';
import { CoreError, notFound } from '../errors';
import { uuidv7 } from '../ids';
import { recordEvent } from '../obs/events';
import { iso, rows, uid, visibleSql, type ChatCtx } from './sql';
import type { UserRow } from './service';

type Report = z.infer<typeof ReportBody>;

/** a user shares a live chat with the viewer (or is their mutual ダチ, or is blocked by them): the people a report may name */
async function mayNamePerson(db: Db, viewerId: string, targetId: string): Promise<boolean> {
  const [r] = await rows<{ ok: boolean }>(
    db,
    sql`SELECT (
        EXISTS (SELECT 1 FROM thread_members a JOIN thread_members b ON b.thread_id = a.thread_id JOIN threads t ON t.id = a.thread_id
                WHERE a.user_id = ${uid(viewerId)} AND b.user_id = ${uid(targetId)} AND t.deleted_at IS NULL)
        OR EXISTS (SELECT 1 FROM friendships WHERE user_id = ${uid(viewerId)} AND friend_id = ${uid(targetId)})
        OR EXISTS (SELECT 1 FROM blocks WHERE blocker_id = ${uid(viewerId)} AND blocked_id = ${uid(targetId)})
      ) AS ok`,
  );
  return !!r?.ok;
}

/** POST /v1/reports: a message the viewer can see, or a person they share a chat with. Optionally blocks at the same time. */
export async function createReport(ctx: ChatCtx, viewer: UserRow, body: Report): Promise<{ id: string; blocked: boolean }> {
  const now = ctx.clock();
  const [recent] = await rows<{ n: string }>(ctx.db, sql`SELECT count(*)::text AS n FROM reports WHERE reporter_id = ${uid(viewer.id)} AND created_at > ${new Date(now.getTime() - 86_400_000).toISOString()}::timestamptz`);
  if (Number(recent?.n ?? 0) >= CHAT_LIMITS.reportsPerDay) throw new CoreError('RATE_LIMITED', `Too many reports: at most ${CHAT_LIMITS.reportsPerDay} per day`);

  let targetUserId: string | null = null;
  let threadId: string | null = null;
  let messageId: string | null = null;
  if (body.messageId) {
    // the message must be one the viewer may see (member, not expired, after they joined, not from a blocked person)
    const [m] = await rows<{ id: string; thread_id: string; sender_id: string | null }>(
      ctx.db,
      sql`SELECT m.id, m.thread_id, m.sender_id FROM messages m
          JOIN threads t ON t.id = m.thread_id AND t.deleted_at IS NULL
          JOIN thread_members tm ON tm.thread_id = t.id AND tm.user_id = ${uid(viewer.id)} AND tm.left_at IS NULL
          WHERE m.id = ${uid(body.messageId)} AND ${visibleSql(uid(viewer.id), now)}`,
    );
    if (!m) throw notFound('Message not found');
    if (m.sender_id === viewer.id) throw new CoreError('BAD_REQUEST', 'You cannot report your own message');
    targetUserId = m.sender_id;
    threadId = m.thread_id;
    messageId = m.id;
  } else if (body.userId) {
    if (body.userId === viewer.id) throw new CoreError('BAD_REQUEST', 'You cannot report yourself');
    if (!(await mayNamePerson(ctx.db, viewer.id, body.userId))) throw notFound('Person not found');
    targetUserId = body.userId;
  }
  const id = uuidv7(now.getTime());
  await ctx.db.insert(reports).values({ id, reporterId: viewer.id, targetUserId, threadId, messageId, reason: body.reason, detail: body.detail || null, test: viewer.test, createdAt: now });
  await recordEvent(ctx.db, { actorId: viewer.id, type: 'chat.report', ref: id, data: { reason: body.reason }, test: viewer.test });
  let blocked = false;
  if (body.alsoBlock && targetUserId) {
    await blockUser(ctx, viewer, targetUserId);
    blocked = true;
  }
  return { id, blocked };
}

/** the operator list (no HTTP route yet: the operator tool is not built; this is the query it will use) */
export async function listOpenReports(db: Db, limit = 50): Promise<{ id: string; reason: string; detail: string | null; targetUserId: string | null; threadId: string | null; messageId: string | null; createdAt: string }[]> {
  const rs = await rows<{ id: string; reason: string; detail: string | null; target_user_id: string | null; thread_id: string | null; message_id: string | null; created_at: string | Date }>(
    db,
    sql`SELECT id, reason, detail, target_user_id, thread_id, message_id, created_at FROM reports WHERE state = 'open' ORDER BY created_at LIMIT ${Math.min(limit, 200)}`,
  );
  return rs.map((r) => ({ id: r.id, reason: r.reason, detail: r.detail, targetUserId: r.target_user_id, threadId: r.thread_id, messageId: r.message_id, createdAt: iso(r.created_at) }));
}

/** a block or unblock changes what both people's chats show: bump their shared threads so pollers refresh */
async function bumpShared(db: Db, a: string, b: string): Promise<void> {
  await db.execute(sql`UPDATE thread_members SET rev = nextval('chat_rev_seq')
    WHERE user_id IN (${uid(a)}, ${uid(b)}) AND thread_id IN (SELECT x.thread_id FROM thread_members x JOIN thread_members y ON y.thread_id = x.thread_id WHERE x.user_id = ${uid(a)} AND y.user_id = ${uid(b)})`);
}

/** POST /v1/blocks: hides both sides (their 1-1 chat disappears for both, their messages in a shared group are not shown). The friendship stays as it is. */
export async function blockUser(ctx: ChatCtx, viewer: UserRow, targetId: string): Promise<void> {
  if (targetId === viewer.id) throw new CoreError('BAD_REQUEST', 'You cannot block yourself');
  const [u] = await ctx.db.select({ id: users.id }).from(users).where(eq(users.id, targetId)).limit(1);
  if (!u) throw notFound('Person not found');
  await ctx.db.insert(blocks).values({ blockerId: viewer.id, blockedId: targetId, test: viewer.test, createdAt: ctx.clock() }).onConflictDoNothing();
  await bumpShared(ctx.db, viewer.id, targetId);
}

export async function unblockUser(ctx: ChatCtx, viewerId: string, targetId: string): Promise<void> {
  await ctx.db.delete(blocks).where(and(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, targetId)));
  await bumpShared(ctx.db, viewerId, targetId);
}

export async function listBlocks(ctx: ChatCtx, viewerId: string): Promise<{ userId: string; displayName: string | null; since: string }[]> {
  const rs = await rows<{ id: string; display_name: string; status: string; created_at: string | Date }>(
    ctx.db,
    sql`SELECT u.id, u.display_name, u.status, b.created_at FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ${uid(viewerId)} ORDER BY b.created_at DESC LIMIT 200`,
  );
  return rs.map((r) => ({ userId: r.id, displayName: r.status === 'active' ? r.display_name : null, since: iso(r.created_at) }));
}
