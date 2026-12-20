import { sql } from 'drizzle-orm';
import { NOTIFY_MIN_INTERVAL_MS } from '@obolo/core-types';
import type { Db } from '../db/db';
import { cutoffSql, rows, uid, type ChatCtx } from './sql';
import { recomputeUnread } from './service';

const REV = sql`nextval('chat_rev_seq')`;

/** a thread's "last message" pointer, recomputed from what is left (after a purge or a user's deletion) */
async function recomputeLast(db: Db, threadId: string): Promise<void> {
  await db.execute(sql`UPDATE threads t SET last_message_id = x.id, last_message_at = x.created_at
    FROM (SELECT (SELECT id FROM messages WHERE thread_id = ${uid(threadId)} AND kind <> 'system' ORDER BY seq DESC LIMIT 1) AS id,
                 (SELECT created_at FROM messages WHERE thread_id = ${uid(threadId)} AND kind <> 'system' ORDER BY seq DESC LIMIT 1) AS created_at) x
    WHERE t.id = ${uid(threadId)}`);
}

/**
 * The purge job (NOT scheduled: visibility never depends on it, retention is derived from time at read). Hard-deletes every message older
 * than its thread type's retention (1-1 and group 400 days, Bati 88 days) and every message of a thread that was closed, fixes the
 * unread counters of what it touched, and removes closed threads that are empty. Safe to run again.
 */
export async function purgeExpired(ctx: ChatCtx): Promise<{ messages: number; threads: number; closedThreads: number }> {
  const now = ctx.clock();
  const gone = await rows<{ thread_id: string }>(
    ctx.db,
    sql`DELETE FROM messages m USING threads t WHERE t.id = m.thread_id AND (m.created_at <= ${cutoffSql('t', now)} OR t.deleted_at IS NOT NULL) RETURNING m.thread_id`,
  );
  const touched = [...new Set(gone.map((g) => g.thread_id))];
  for (const id of touched) {
    await recomputeLast(ctx.db, id);
    await recomputeUnread(ctx.db, id, now);
  }
  const closed = await rows<{ id: string }>(
    ctx.db,
    sql`WITH d AS (DELETE FROM thread_members WHERE thread_id IN (SELECT id FROM threads t WHERE t.deleted_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM messages WHERE thread_id = t.id)) RETURNING thread_id)
        DELETE FROM threads WHERE id IN (SELECT thread_id FROM d) RETURNING id`,
  );
  return { messages: gone.length, threads: touched.length, closedThreads: closed.length };
}

/**
 * Account deletion (Q15: "one delete me removes ... chat"): everything the user wrote or holds in chat goes.
 * - their Bati chats: thread, members, messages
 * - their 1-1 chats: all messages of the chat go (the other side keeps no half conversation) and the chat is closed for the other person
 * - their messages in groups are deleted, their membership is removed (the others see 「いなくなったダチ」 only through the system line)
 * - their blocks (both directions) are removed; reports about them are deleted; reports they filed lose their name
 * `DELETED_USER_CHAT_COLUMNS` lists every column that points at a user so a test can prove no table is forgotten.
 */
export const DELETED_USER_CHAT_COLUMNS = [
  'threads.created_by', 'threads.bati_user_id', 'thread_members.user_id', 'messages.sender_id', 'reports.reporter_id', 'reports.target_user_id', 'blocks.blocker_id', 'blocks.blocked_id',
] as const;

export async function deleteUserChat(ctx: ChatCtx, userId: string): Promise<{ messages: number; threads: number }> {
  const now = ctx.clock();
  return ctx.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const me = uid(userId);
    // Bati chats
    const bati = (await rows<{ id: string }>(x, sql`SELECT id FROM threads WHERE bati_user_id = ${me}`)).map((r) => r.id);
    // 1-1 chats of the user
    const dms = (await rows<{ id: string }>(x, sql`SELECT t.id FROM threads t JOIN thread_members tm ON tm.thread_id = t.id WHERE t.type = 'dm' AND tm.user_id = ${me}`)).map((r) => r.id);
    // groups of the user
    const groups = (await rows<{ id: string }>(x, sql`SELECT t.id FROM threads t JOIN thread_members tm ON tm.thread_id = t.id WHERE t.type = 'group' AND tm.user_id = ${me}`)).map((r) => r.id);

    let n = 0;
    for (const id of [...bati, ...dms]) {
      n += (await rows(x, sql`DELETE FROM messages WHERE thread_id = ${uid(id)} RETURNING 1`)).length;
    }
    n += (await rows(x, sql`DELETE FROM messages WHERE sender_id = ${me} RETURNING 1`)).length;
    // the other person of a wiped 1-1 chat no longer sees it: close it (the empty shell is removed by the purge job)
    for (const id of dms) {
      await x.execute(sql`UPDATE thread_members SET left_at = ${now.toISOString()}::timestamptz, unread_count = 0, rev = ${REV} WHERE thread_id = ${uid(id)}`);
      await x.execute(sql`UPDATE threads SET deleted_at = ${now.toISOString()}::timestamptz, last_message_id = NULL, last_message_at = NULL WHERE id = ${uid(id)}`);
    }
    for (const id of bati) {
      await x.execute(sql`DELETE FROM thread_members WHERE thread_id = ${uid(id)}`);
      await x.execute(sql`DELETE FROM threads WHERE id = ${uid(id)}`);
    }
    // groups: leave (the row goes), the thread's pointers and the others' counters are put right
    await x.execute(sql`DELETE FROM thread_members WHERE user_id = ${me} AND thread_id IN (SELECT id FROM threads WHERE type = 'group')`);
    for (const id of groups) {
      const left = await rows<{ user_id: string; role: string }>(x, sql`SELECT user_id, role FROM thread_members WHERE thread_id = ${uid(id)} AND left_at IS NULL ORDER BY joined_at, user_id`);
      if (!left.length) await x.execute(sql`UPDATE threads SET deleted_at = ${now.toISOString()}::timestamptz WHERE id = ${uid(id)}`);
      else if (!left.some((m) => m.role === 'admin')) await x.execute(sql`UPDATE thread_members SET role = 'admin' WHERE thread_id = ${uid(id)} AND user_id = ${uid(left[0].user_id)}`);
      await recomputeLast(x, id);
      await recomputeUnread(x, id, now);
    }
    // created_by keeps no pointer to a deleted person
    await x.execute(sql`UPDATE threads SET created_by = NULL WHERE created_by = ${me}`);
    await x.execute(sql`DELETE FROM reports WHERE target_user_id = ${me}`);
    await x.execute(sql`UPDATE reports SET reporter_id = NULL WHERE reporter_id = ${me}`);
    await x.execute(sql`DELETE FROM blocks WHERE blocker_id = ${me} OR blocked_id = ${me}`);
    return { messages: n, threads: bati.length + dms.length };
  });
}

/**
 * The unread-push rule as data (nothing is sent from here): at most ONE notification per chat per hour, only while the chat has unread
 * messages, only for an active member who has not muted it. `claimUnreadNotification` is the atomic "may I send one now?": it answers true
 * to exactly one caller per chat per hour and records the time.
 */
export async function claimUnreadNotification(ctx: ChatCtx, userId: string, threadId: string): Promise<boolean> {
  const now = ctx.clock();
  const r = await rows(
    ctx.db,
    sql`UPDATE thread_members SET last_notified_at = ${now.toISOString()}::timestamptz
        WHERE thread_id = ${uid(threadId)} AND user_id = ${uid(userId)} AND left_at IS NULL AND NOT muted AND unread_count > 0
          AND (last_notified_at IS NULL OR last_notified_at <= ${new Date(now.getTime() - NOTIFY_MIN_INTERVAL_MS).toISOString()}::timestamptz)
        RETURNING 1`,
  );
  return r.length > 0;
}

/** the chats that could be notified right now (a sender job reads this, then claims each) */
export async function listNotifiable(ctx: ChatCtx, limit = 100): Promise<{ userId: string; threadId: string; unread: number }[]> {
  const now = ctx.clock();
  const rs = await rows<{ user_id: string; thread_id: string; unread_count: number }>(
    ctx.db,
    sql`SELECT tm.user_id, tm.thread_id, tm.unread_count FROM thread_members tm JOIN threads t ON t.id = tm.thread_id
        WHERE tm.left_at IS NULL AND t.deleted_at IS NULL AND NOT tm.muted AND tm.unread_count > 0
          AND (tm.last_notified_at IS NULL OR tm.last_notified_at <= ${new Date(now.getTime() - NOTIFY_MIN_INTERVAL_MS).toISOString()}::timestamptz)
        ORDER BY tm.rev LIMIT ${Math.min(limit, 1000)}`,
  );
  return rs.map((r) => ({ userId: r.user_id, threadId: r.thread_id, unread: r.unread_count }));
}
