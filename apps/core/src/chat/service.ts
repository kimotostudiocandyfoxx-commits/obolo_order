import { createHash } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import {
  ageBandOf,
  CHAT_LIMITS,
  CHAT_RETENTION_DAYS,
  previewOf,
  type ChatMember,
  type MessageDto,
  type MessagePageDto,
  type SendMessageBody,
  type ThreadDto,
  type ThreadListDto,
  type ThreadSummaryDto,
  type ThreadType,
} from '@obolo/core-types';
import type { Db } from '../db/db';
import { media, users, works } from '../db/schema';
import { messages, threadMembers, threads } from '../db/schema-chat';
import { CoreError, notFound } from '../errors';
import { uuidv7 } from '../ids';
import { viewerRelation } from '../relation';
import { blockedBetween, cutoffSql, iso, otherOfPair, pairKeyOf, rows, stableJson, str, uid, visibleSql, type ChatCtx } from './sql';
import { lookOfRow } from './look';
import { mediaUrl } from '../works/mapping';
import { deleteCopiesOfMessage } from '../bluena/service';

export type UserRow = typeof users.$inferSelect;
type ThreadRow = typeof threads.$inferSelect;
type MemberRow = typeof threadMembers.$inferSelect;
const REV = sql`nextval('chat_rev_seq')`;

// ---------------------------------------------------------------------------------------------------------------------------------
// access
// ---------------------------------------------------------------------------------------------------------------------------------

export interface Access {
  thread: ThreadRow;
  member: MemberRow;
  /** the other person of a 1-1 chat */
  otherId: string | null;
}

/**
 * The one door: the viewer must be an ACTIVE member of a live thread, and a 1-1 chat with somebody the viewer is blocked with (either way)
 * does not exist for them. Everything else (stranger, non-member, a member who left, a deleted thread) is the same 404: existence is not revealed.
 */
export async function accessThread(db: Db, viewerId: string, threadId: string): Promise<Access> {
  const [r] = await db
    .select({ thread: threads, member: threadMembers })
    .from(threadMembers)
    .innerJoin(threads, eq(threads.id, threadMembers.threadId))
    .where(and(eq(threadMembers.threadId, threadId), eq(threadMembers.userId, viewerId), isNull(threadMembers.leftAt), isNull(threads.deletedAt)))
    .limit(1);
  if (!r) throw notFound('Chat not found');
  const otherId = r.thread.type === 'dm' && r.thread.pairKey ? otherOfPair(r.thread.pairKey, viewerId) : null;
  if (otherId && (await viewerRelation(db, viewerId, otherId)) === 'blocked') throw notFound('Chat not found');
  return { thread: r.thread, member: r.member, otherId };
}

async function activeUser(db: Db, id: string): Promise<UserRow | null> {
  const [u] = await db.select().from(users).where(and(eq(users.id, id), eq(users.status, 'active'))).limit(1);
  return u ?? null;
}

/** a person the viewer may chat with: exists and is active, not blocked (404 for both), and a mutual ダチ (else FRIENDS_ONLY) */
async function assertMayChatWith(db: Db, viewerId: string, otherId: string): Promise<UserRow> {
  const other = otherId === viewerId ? null : await activeUser(db, otherId);
  if (!other) throw notFound('Person not found');
  const rel = await viewerRelation(db, viewerId, otherId);
  if (rel === 'blocked') throw notFound('Person not found');
  if (rel !== 'dachi') throw new CoreError('FRIENDS_ONLY', 'Chat is only between ダチ');
  return other;
}

/**
 * Under-15 rule (L1): a person under 15 only shares a group with people who are their mutual ダチ (no blocks). Checked for every pair
 * where either one is under 15, whoever adds whom. The age itself is never revealed: the answer is the same FRIENDS_ONLY.
 */
async function assertGroupAgeRule(db: Db, people: UserRow[], now: Date): Promise<void> {
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i];
      const b = people[j];
      if (ageBandOf(a.birthYear, now) !== 'u15' && ageBandOf(b.birthYear, now) !== 'u15') continue;
      if ((await viewerRelation(db, a.id, b.id)) !== 'dachi') throw new CoreError('FRIENDS_ONLY', 'Chat is only between ダチ');
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// mapping
// ---------------------------------------------------------------------------------------------------------------------------------

interface MsgRow {
  id: string;
  seq: string | number;
  thread_id: string;
  sender_id: string | null;
  kind: string;
  text: string | null;
  media_id: string | null;
  seconds: number | null;
  work_id: string | null;
  meta: Record<string, unknown> | string;
  created_at: string | Date;
  deleted_at: string | Date | null;
  storage_key: string | null;
  media_mime: string | null;
  media_kind: string | null;
  media_state: string | null;
}
const MSG_COLS = sql`m.id, m.seq::text AS seq, m.thread_id, m.sender_id, m.kind, m.text, m.media_id, m.seconds, m.work_id, m.meta, m.created_at, m.deleted_at,
  md.storage_key, md.mime AS media_mime, md.kind AS media_kind, md.state AS media_state`;

export function toMessageDto(r: MsgRow, mediaBase: string): MessageDto {
  const deleted = r.deleted_at != null;
  const meta = typeof r.meta === 'string' ? (JSON.parse(r.meta) as Record<string, unknown>) : (r.meta ?? {});
  return {
    id: r.id,
    seq: str(r.seq),
    threadId: r.thread_id,
    senderId: r.sender_id,
    kind: r.kind as MessageDto['kind'],
    text: deleted ? null : r.text,
    media: !deleted && r.media_id && r.storage_key && r.media_state === 'ready' ? { id: r.media_id, url: mediaUrl(mediaBase, r.storage_key), mime: r.media_mime ?? '', kind: r.media_kind ?? '' } : null,
    seconds: deleted ? null : r.seconds,
    workId: deleted ? null : r.work_id,
    meta: deleted ? {} : meta,
    createdAt: iso(r.created_at),
    deleted,
  };
}

interface MemberRowRaw {
  thread_id: string;
  user_id: string;
  role: 'member' | 'admin';
  display_name: string;
  member_color: string | null;
  robe_style: string | null;
  avatar_kind: string | null;
  avatar_id: string | null;
  glasses_id: string | null;
  glasses_wear: string | null;
  ears_id: string | null;
  avatar_look: string | null; avatar_robe: string | null;
  figure_version: number | null;
  figure_key: string | null;
  figure_thumb_key: string | null;
  head3d_version: number | null;
  head3d: Parameters<typeof lookOfRow>[0]['head3d'];
  head: number | null;
  status: string;
}
const toMember = (r: MemberRowRaw, mediaBase: string): ChatMember => {
  const gone = r.status !== 'active';
  return { userId: r.user_id, displayName: gone ? null : r.display_name, memberColor: gone ? null : (r.member_color as ChatMember['memberColor']), ...(gone ? lookOfRow({}) : lookOfRow({ robeStyle: r.robe_style, avatarKind: r.avatar_kind, avatarId: r.avatar_id, glassesId: r.glasses_id, glassesWear: r.glasses_wear, earsId: r.ears_id, avatarLook: r.avatar_look, avatarRobe: r.avatar_robe, figureVersion: r.figure_version, figureKey: r.figure_key, figureThumbKey: r.figure_thumb_key, head3dVersion: r.head3d_version, head3d: r.head3d }, mediaBase)), headVersion: gone ? null : r.head, gone, role: r.role };
};

/** the other active members of the given threads, oldest member first (a list shows up to 5 heads; the thread shows all) */
async function membersOf(db: Db, mediaBase: string, viewerId: string, threadIds: string[], all: boolean): Promise<Map<string, ChatMember[]>> {
  const out = new Map<string, ChatMember[]>();
  if (!threadIds.length) return out;
  const ids = sql.join(threadIds.map((id) => sql`${id}::uuid`), sql`, `);
  const rs = await rows<MemberRowRaw>(
    db,
    sql`SELECT tm.thread_id, tm.user_id, tm.role, u.display_name, u.member_color, u.robe_style, u.avatar_kind, u.avatar_id, u.glasses_id, u.glasses_wear, u.ears_id, u.avatar_look, u.avatar_robe, u.figure_version, u.figure_key, u.figure_thumb_key, u.head3d_version, u.head3d, u.current_head_version AS head, u.status
        FROM thread_members tm JOIN users u ON u.id = tm.user_id
        WHERE tm.thread_id IN (${ids}) AND tm.left_at IS NULL ${all ? sql`` : sql`AND tm.user_id <> ${viewerId}::uuid`}
        ORDER BY tm.joined_at, tm.user_id`,
  );
  for (const r of rs) {
    const list = out.get(r.thread_id) ?? [];
    if (all || list.length < 5) list.push(toMember(r, mediaBase));
    out.set(r.thread_id, list);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// threads: list / get / changes
// ---------------------------------------------------------------------------------------------------------------------------------

interface ThreadListRow {
  id: string;
  type: ThreadType;
  name: string | null;
  created_at: string | Date;
  unread: number;
  muted: boolean;
  rev: string;
  last_read_seq: string;
  last_read_message_id: string | null;
  member_count: number | string;
  lm_id: string | null;
  lm_seq: string | null;
  lm_kind: string | null;
  lm_text: string | null;
  lm_sender: string | null;
  lm_at: string | Date | null;
  lm_deleted: string | Date | null;
}

export interface ListOpts {
  q?: string;
  unreadOnly?: boolean;
  type?: ThreadType;
  offset?: number;
  limit?: number;
  /** only threads whose membership changed after this inbox version (polling) */
  sinceRev?: string;
  id?: string;
}

const escapeLike = (s: string): string => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** "the inbox of this viewer": their active memberships of live threads, minus 1-1 chats with people they are blocked with */
const inboxWhere = (viewerId: string): ReturnType<typeof sql> =>
  sql`tm.user_id = ${viewerId}::uuid AND tm.left_at IS NULL AND t.deleted_at IS NULL
      AND NOT (t.type = 'dm' AND EXISTS (SELECT 1 FROM thread_members o WHERE o.thread_id = t.id AND o.user_id <> tm.user_id AND ${blockedBetween(uid(viewerId), sql`o.user_id`)}))`;

export async function inboxRev(db: Db, viewerId: string): Promise<string> {
  const [r] = await rows<{ rev: string | null }>(db, sql`SELECT max(rev)::text AS rev FROM thread_members WHERE user_id = ${viewerId}::uuid`);
  return r?.rev ?? '0';
}

export async function unreadTotal(ctx: ChatCtx, viewerId: string): Promise<number> {
  const [r] = await rows<{ n: string | null }>(ctx.db, sql`SELECT coalesce(sum(tm.unread_count), 0)::text AS n FROM thread_members tm JOIN threads t ON t.id = tm.thread_id WHERE ${inboxWhere(viewerId)}`);
  return Number(r?.n ?? 0);
}

async function queryThreads(ctx: ChatCtx, viewerId: string, o: ListOpts): Promise<{ list: ThreadListRow[]; hasMore: boolean }> {
  const now = ctx.clock();
  const limit = Math.min(o.limit ?? 30, CHAT_LIMITS.threadsPageMax);
  const filters = [sql`TRUE`];
  if (o.unreadOnly) filters.push(sql`tm.unread_count > 0`);
  if (o.type) filters.push(sql`t.type = ${o.type}`);
  if (o.id) filters.push(sql`t.id = ${o.id}::uuid`);
  if (o.sinceRev) filters.push(sql`tm.rev > ${o.sinceRev}::bigint`);
  const q = o.q?.trim().slice(0, CHAT_LIMITS.searchMax);
  if (q) {
    const like = `%${escapeLike(q)}%`;
    filters.push(sql`(t.name ILIKE ${like} ESCAPE '\\' OR EXISTS (SELECT 1 FROM thread_members o JOIN users ou ON ou.id = o.user_id
      WHERE o.thread_id = t.id AND o.user_id <> tm.user_id AND o.left_at IS NULL AND ou.status = 'active' AND ou.display_name ILIKE ${like} ESCAPE '\\'))`);
  }
  const rs = await rows<ThreadListRow>(
    ctx.db,
    sql`SELECT t.id, t.type, t.name, t.created_at, tm.unread_count AS unread, tm.muted, tm.rev::text AS rev, tm.last_read_seq::text AS last_read_seq, tm.last_read_message_id,
        (SELECT count(*) FROM thread_members x WHERE x.thread_id = t.id AND x.left_at IS NULL) AS member_count,
        lm.id AS lm_id, lm.seq::text AS lm_seq, lm.kind AS lm_kind, lm.text AS lm_text, lm.sender_id AS lm_sender, lm.created_at AS lm_at, lm.deleted_at AS lm_deleted
      FROM thread_members tm
      JOIN threads t ON t.id = tm.thread_id
      LEFT JOIN messages lm ON lm.id = t.last_message_id AND lm.created_at > ${cutoffSql('t', now)} AND lm.created_at >= tm.joined_at
      WHERE ${inboxWhere(viewerId)} AND ${sql.join(filters, sql` AND `)}
      ORDER BY coalesce(lm.created_at, t.created_at) DESC, t.id DESC
      LIMIT ${limit + 1} OFFSET ${o.offset ?? 0}`,
  );
  return { list: rs.slice(0, limit), hasMore: rs.length > limit };
}

async function toSummaries(ctx: ChatCtx, viewerId: string, list: ThreadListRow[], allMembers = false): Promise<(ThreadSummaryDto & { _members: ChatMember[] })[]> {
  const mem = await membersOf(ctx.db, ctx.mediaBase, viewerId, list.map((r) => r.id), allMembers);
  return list.map((r) => {
    const others = mem.get(r.id) ?? [];
    const dmOther = r.type === 'dm' ? others.find((m) => m.userId !== viewerId) : undefined;
    const lastMessage =
      r.lm_id && r.lm_at
        ? { id: r.lm_id, seq: str(r.lm_seq), senderId: r.lm_sender, kind: r.lm_kind ?? 'text', preview: r.lm_deleted ? '' : previewOf(r.lm_text), createdAt: iso(r.lm_at), deleted: r.lm_deleted != null }
        : null;
    return {
      id: r.id,
      type: r.type,
      name: r.type === 'dm' ? (dmOther?.displayName ?? null) : r.name,
      members: allMembers ? others.slice(0, 5) : others,
      memberCount: Number(r.member_count),
      lastMessage,
      sortAt: iso(lastMessage?.createdAt ?? r.created_at),
      unread: r.unread,
      muted: r.muted,
      rev: str(r.rev),
      _members: others,
    };
  });
}

/** GET /v1/me/threads: newest message first, searchable by member name (and group name), unread filter, offset cursor */
export async function listThreads(ctx: ChatCtx, viewerId: string, o: ListOpts = {}): Promise<ThreadListDto> {
  const { list, hasMore } = await queryThreads(ctx, viewerId, o);
  const items = (await toSummaries(ctx, viewerId, list)).map(({ _members, ...x }) => x);
  return {
    items,
    nextCursor: hasMore ? String((o.offset ?? 0) + list.length) : null,
    unreadTotal: await unreadTotal(ctx, viewerId),
    rev: await inboxRev(ctx.db, viewerId),
  };
}

/** GET /v1/me/threads/changes?since=<rev>: the threads whose state changed after `since`, and the ones the viewer is no longer in */
export async function threadChanges(ctx: ChatCtx, viewerId: string, since: string): Promise<{ rev: string; items: ThreadSummaryDto[]; removedIds: string[]; unreadTotal: number }> {
  const { list } = await queryThreads(ctx, viewerId, { sinceRev: since, limit: CHAT_LIMITS.threadsPageMax });
  const items = (await toSummaries(ctx, viewerId, list)).map(({ _members, ...x }) => x);
  // gone from the viewer's inbox since: left / removed / deleted thread / a 1-1 chat that a block now hides
  const gone = await rows<{ id: string }>(
    ctx.db,
    sql`SELECT tm.thread_id AS id FROM thread_members tm JOIN threads t ON t.id = tm.thread_id
        WHERE tm.user_id = ${viewerId}::uuid AND tm.rev > ${since}::bigint AND NOT (tm.left_at IS NULL AND t.deleted_at IS NULL AND NOT (t.type = 'dm' AND EXISTS (
          SELECT 1 FROM thread_members o WHERE o.thread_id = t.id AND o.user_id <> tm.user_id AND ${blockedBetween(uid(viewerId), sql`o.user_id`)})))`,
  );
  return { rev: await inboxRev(ctx.db, viewerId), items, removedIds: gone.map((g) => g.id), unreadTotal: await unreadTotal(ctx, viewerId) };
}

/** GET /v1/threads/:id */
export async function getThread(ctx: ChatCtx, viewerId: string, threadId: string): Promise<ThreadDto> {
  await accessThread(ctx.db, viewerId, threadId);
  const { list } = await queryThreads(ctx, viewerId, { id: threadId, limit: 1 });
  const row = list[0];
  if (!row) throw notFound('Chat not found');
  const [s] = await toSummaries(ctx, viewerId, list, true);
  const { _members, ...sum } = s;
  return {
    ...sum,
    members: _members,
    lastReadSeq: row.last_read_seq === '0' ? null : row.last_read_seq,
    lastReadMessageId: row.last_read_message_id,
    retentionDays: CHAT_RETENTION_DAYS[row.type],
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// messages
// ---------------------------------------------------------------------------------------------------------------------------------

export interface PageOpts {
  before?: string;
  after?: string;
  limit?: number;
}

/**
 * GET /v1/threads/:id/messages. Every page is oldest-first. No cursor = the latest page; `before` = the page just older than that cursor;
 * `after` = the page just newer (polling). Only what the viewer may see: not expired, not before they joined, not from a blocked person.
 */
export async function listMessages(ctx: ChatCtx, viewerId: string, threadId: string, o: PageOpts = {}): Promise<MessagePageDto> {
  await accessThread(ctx.db, viewerId, threadId);
  const now = ctx.clock();
  const limit = Math.min(Math.max(o.limit ?? CHAT_LIMITS.pageDefault, 1), CHAT_LIMITS.pageMax);
  const forward = o.after != null && o.before == null;
  const cursor = o.before != null ? sql`AND m.seq < ${o.before}::bigint` : o.after != null ? sql`AND m.seq > ${o.after}::bigint` : sql``;
  const rs = await rows<MsgRow>(
    ctx.db,
    sql`SELECT ${MSG_COLS}
        FROM messages m
        JOIN threads t ON t.id = m.thread_id
        JOIN thread_members tm ON tm.thread_id = t.id AND tm.user_id = ${viewerId}::uuid
        LEFT JOIN media md ON md.id = m.media_id
        WHERE m.thread_id = ${threadId}::uuid AND ${visibleSql(uid(viewerId), now)} ${cursor}
        ORDER BY m.seq ${forward ? sql`ASC` : sql`DESC`}
        LIMIT ${limit + 1}`,
  );
  const hasMore = rs.length > limit;
  const page = rs.slice(0, limit);
  if (!forward) page.reverse();
  const items = page.map((r) => toMessageDto(r, ctx.mediaBase));
  return {
    items,
    nextBefore: !forward && hasMore && items.length ? items[0].seq : null,
    nextAfter: items.length ? items[items.length - 1].seq : null,
    hasMore,
  };
}

/** the ETag of a thread: the viewer's own version counter for it (bumped by every new message, delete, read, rename and member change) */
export async function threadEtag(ctx: ChatCtx, viewerId: string, threadId: string): Promise<string> {
  const acc = await accessThread(ctx.db, viewerId, threadId);
  return `"t${acc.member.rev}"`;
}

async function rateLimit(db: Db, senderId: string, now: Date): Promise<void> {
  const [r] = await rows<{ minute: string; day: string }>(
    db,
    sql`SELECT count(*) FILTER (WHERE created_at > ${new Date(now.getTime() - 60_000).toISOString()}::timestamptz)::text AS minute, count(*)::text AS day
        FROM messages WHERE sender_id = ${senderId}::uuid AND created_at > ${new Date(now.getTime() - 86_400_000).toISOString()}::timestamptz`,
  );
  if (Number(r?.minute ?? 0) >= CHAT_LIMITS.sendPerMinute) throw new CoreError('RATE_LIMITED', `Too many messages: at most ${CHAT_LIMITS.sendPerMinute} per minute`);
  if (Number(r?.day ?? 0) >= CHAT_LIMITS.sendPerDay) throw new CoreError('RATE_LIMITED', `Too many messages: at most ${CHAT_LIMITS.sendPerDay} per day`);
}

/** the files and works a message points at must be the sender's own ready media, and a work the sender owns or that is shown to others */
async function checkRefs(db: Db, sender: string, body: SendMessageBody): Promise<void> {
  if (body.kind === 'image' || body.kind === 'voice') {
    const [m] = await db.select().from(media).where(eq(media.id, body.mediaId)).limit(1);
    const want = body.kind === 'image' ? 'image' : 'audio';
    if (!m || m.ownerId !== sender || m.state !== 'ready' || m.kind !== want) throw new CoreError('BAD_REQUEST', 'The file is not available for this message');
  }
  if (body.kind === 'work') {
    const [w] = await db.select().from(works).where(eq(works.id, body.workId)).limit(1);
    const shown = !!w && !w.deletedAt && !w.takenBackAt && w.postedAt != null && w.checkState !== 'held';
    if (!w || w.deletedAt || (w.ownerId !== sender && !shown)) throw new CoreError('BAD_REQUEST', 'The work is not available for this message');
  }
}

export async function loadMessage(ctx: ChatCtx, messageId: string): Promise<MessageDto | null> {
  const [r] = await rows<MsgRow>(ctx.db, sql`SELECT ${MSG_COLS} FROM messages m LEFT JOIN media md ON md.id = m.media_id WHERE m.id = ${messageId}::uuid`);
  return r ? toMessageDto(r, ctx.mediaBase) : null;
}

/**
 * POST /v1/threads/:id/messages. The Idempotency-Key makes a retry return the first message (replay = true) and never a second one; the same
 * key with a different body is a 409. Sending counts as having read everything up to the new message.
 */
export async function sendMessage(ctx: ChatCtx, viewer: UserRow, threadId: string, body: SendMessageBody, idemKey: string): Promise<{ message: MessageDto; replay: boolean }> {
  const now = ctx.clock();
  const hash = createHash('sha256').update(stableJson(body)).digest('hex');
  const acc = await accessThread(ctx.db, viewer.id, threadId);
  if (acc.thread.type === 'dm' && acc.otherId) await assertMayChatWith(ctx.db, viewer.id, acc.otherId);

  const findExisting = async () => {
    const [e] = await ctx.db.select({ id: messages.id, hash: messages.idemHash }).from(messages).where(and(eq(messages.threadId, threadId), eq(messages.senderId, viewer.id), eq(messages.idemKey, idemKey))).limit(1);
    if (!e) return null;
    if (e.hash !== hash) throw new CoreError('IDEMPOTENCY_CONFLICT', 'This Idempotency-Key was used for a different message');
    return { message: (await loadMessage(ctx, e.id)) as MessageDto, replay: true };
  };
  const again = await findExisting();
  if (again) return again;

  await checkRefs(ctx.db, viewer.id, body);
  await rateLimit(ctx.db, viewer.id, now);

  const id = uuidv7(now.getTime());
  const created = await ctx.db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const [row] = await t
      .insert(messages)
      .values({
        id,
        threadId,
        senderId: viewer.id,
        kind: body.kind,
        text: body.kind === 'text' ? body.text : (body.text ?? null) || null,
        mediaId: body.kind === 'image' || body.kind === 'voice' ? body.mediaId : null,
        seconds: body.kind === 'voice' ? body.seconds : null,
        workId: body.kind === 'work' ? body.workId : null,
        meta: body.meta ?? {},
        idemKey,
        idemHash: hash,
        test: viewer.test,
        createdAt: now,
      })
      .onConflictDoNothing()
      .returning({ seq: messages.seq });
    if (!row) return null; // a parallel retry won: answer with its message
    await afterNewMessage(t, { threadId, messageId: id, seq: row.seq, senderId: viewer.id, now });
    return row;
  });
  if (!created) {
    const r = await findExisting();
    if (r) return r;
    throw new CoreError('INTERNAL', 'Message was not stored');
  }
  return { message: (await loadMessage(ctx, id)) as MessageDto, replay: false };
}

/** the thread's last message, the others' unread counters (not for a blocked sender), the sender's own read state, one new inbox version for all */
async function afterNewMessage(tx: Db, m: { threadId: string; messageId: string; seq: number; senderId: string | null; now: Date }): Promise<void> {
  await tx.update(threads).set({ lastMessageId: m.messageId, lastMessageAt: m.now }).where(eq(threads.id, m.threadId));
  const notBlocked = m.senderId ? sql`NOT ${blockedBetween(sql`tm.user_id`, uid(m.senderId))}` : sql`TRUE`;
  await tx.execute(sql`UPDATE thread_members tm SET rev = ${REV}, unread_count = tm.unread_count + (CASE WHEN ${notBlocked} THEN 1 ELSE 0 END)
    WHERE tm.thread_id = ${m.threadId}::uuid AND tm.left_at IS NULL ${m.senderId ? sql`AND tm.user_id <> ${m.senderId}::uuid` : sql``}`);
  if (m.senderId) {
    await tx.execute(sql`UPDATE thread_members SET rev = ${REV}, last_read_seq = ${m.seq}, last_read_message_id = ${m.messageId}::uuid, unread_count = 0
      WHERE thread_id = ${m.threadId}::uuid AND user_id = ${m.senderId}::uuid`);
  }
}

/** Bati's reply (or any system-side text): stored as a message with no sender. Not an HTTP route: the Moon screen's Bati service calls it. */
export async function appendBatiMessage(ctx: ChatCtx, threadId: string, text: string, meta: Record<string, unknown> = {}): Promise<MessageDto> {
  const now = ctx.clock();
  const [t] = await ctx.db.select().from(threads).where(and(eq(threads.id, threadId), eq(threads.type, 'bati'), isNull(threads.deletedAt))).limit(1);
  if (!t) throw notFound('Chat not found');
  const id = uuidv7(now.getTime());
  await ctx.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const [row] = await x.insert(messages).values({ id, threadId, senderId: null, kind: 'text', text: text.slice(0, CHAT_LIMITS.textMax), meta, test: t.test, createdAt: now }).returning({ seq: messages.seq });
    await afterNewMessage(x, { threadId, messageId: id, seq: row.seq, senderId: null, now });
  });
  return (await loadMessage(ctx, id)) as MessageDto;
}

/** DELETE /v1/threads/:id/messages/:mid: the sender removes their own message; a tombstone stays so the conversation keeps its shape */
export async function deleteMessage(ctx: ChatCtx, viewerId: string, threadId: string, messageId: string): Promise<void> {
  await accessThread(ctx.db, viewerId, threadId);
  const now = ctx.clock();
  await ctx.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const [m] = await x.select().from(messages).where(and(eq(messages.id, messageId), eq(messages.threadId, threadId), eq(messages.senderId, viewerId), isNull(messages.deletedAt))).limit(1);
    if (!m) throw notFound('Message not found');
    await x.update(messages).set({ deletedAt: now, text: null, mediaId: null, workId: null, seconds: null, meta: {} }).where(eq(messages.id, messageId));
    // policy A (UNSEND.md / ATTACHMENTS.md): every copy a receiver kept from this message goes too
    await deleteCopiesOfMessage(x, messageId);
    await x.execute(sql`UPDATE thread_members SET rev = ${REV}, unread_count = CASE WHEN user_id <> ${viewerId}::uuid AND last_read_seq < ${m.seq} AND unread_count > 0 THEN unread_count - 1 ELSE unread_count END
      WHERE thread_id = ${threadId}::uuid AND left_at IS NULL`);
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// read state
// ---------------------------------------------------------------------------------------------------------------------------------

/** recomputes the unread counters of a thread (all members, or one) from the messages: the counter can never stay wrong after this */
export async function recomputeUnread(db: Db, threadId: string, now: Date, userId?: string): Promise<void> {
  await db.execute(sql`UPDATE thread_members tm SET rev = ${REV}, unread_count = coalesce((
      SELECT count(*) FROM messages m JOIN threads t ON t.id = m.thread_id
      WHERE m.thread_id = tm.thread_id AND m.seq > tm.last_read_seq AND m.kind <> 'system' AND m.deleted_at IS NULL
        AND m.sender_id IS DISTINCT FROM tm.user_id AND ${visibleSql(sql`tm.user_id`, now)}), 0)
    WHERE tm.thread_id = ${threadId}::uuid AND tm.left_at IS NULL ${userId ? sql`AND tm.user_id = ${userId}::uuid` : sql``}`);
}

/** POST /v1/threads/:id/read { upTo? }: marks read up to a cursor (default: everything now). Never moves backward. */
export async function markRead(ctx: ChatCtx, viewerId: string, threadId: string, upTo?: string): Promise<{ unread: number; unreadTotal: number; rev: string }> {
  await accessThread(ctx.db, viewerId, threadId);
  const now = ctx.clock();
  await ctx.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const [top] = await rows<{ seq: string | null; id: string | null }>(
      x,
      upTo
        ? sql`SELECT seq::text AS seq, id FROM messages WHERE thread_id = ${threadId}::uuid AND seq <= ${upTo}::bigint ORDER BY seq DESC LIMIT 1`
        : sql`SELECT seq::text AS seq, id FROM messages WHERE thread_id = ${threadId}::uuid ORDER BY seq DESC LIMIT 1`,
    );
    if (top?.seq) {
      await x.execute(sql`UPDATE thread_members SET last_read_seq = ${top.seq}::bigint, last_read_message_id = ${top.id}::uuid
        WHERE thread_id = ${threadId}::uuid AND user_id = ${viewerId}::uuid AND last_read_seq < ${top.seq}::bigint`);
    }
    await recomputeUnread(x, threadId, now, viewerId);
  });
  const [r] = await rows<{ unread: number }>(ctx.db, sql`SELECT unread_count AS unread FROM thread_members WHERE thread_id = ${threadId}::uuid AND user_id = ${viewerId}::uuid`);
  return { unread: r?.unread ?? 0, unreadTotal: await unreadTotal(ctx, viewerId), rev: await inboxRev(ctx.db, viewerId) };
}

export async function setMuted(ctx: ChatCtx, viewerId: string, threadId: string, muted: boolean): Promise<void> {
  await accessThread(ctx.db, viewerId, threadId);
  await ctx.db.execute(sql`UPDATE thread_members SET muted = ${muted}, rev = ${REV} WHERE thread_id = ${threadId}::uuid AND user_id = ${viewerId}::uuid`);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// create: 1-1, Bati, group; members
// ---------------------------------------------------------------------------------------------------------------------------------

/** POST /v1/threads/dm { friendId }: get or create the one 1-1 thread of the pair */
export async function getOrCreateDm(ctx: ChatCtx, viewer: UserRow, friendId: string): Promise<string> {
  await assertMayChatWith(ctx.db, viewer.id, friendId);
  const key = pairKeyOf(viewer.id, friendId);
  const now = ctx.clock();
  return ctx.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const [cur] = await x.select().from(threads).where(eq(threads.pairKey, key)).limit(1);
    if (!cur) {
      const id = uuidv7(now.getTime());
      await x.insert(threads).values({ id, type: 'dm', pairKey: key, createdBy: viewer.id, test: viewer.test, createdAt: now });
      await x.insert(threadMembers).values([viewer.id, friendId].map((userId) => ({ threadId: id, userId, test: viewer.test, joinedAt: now })));
      return id;
    }
    if (cur.deletedAt) {
      // a chat that was wiped (the other person left OBOLO and came back as the same id is not possible; this is the defensive path): start empty
      await x.update(threads).set({ deletedAt: null, lastMessageId: null, lastMessageAt: null, createdAt: now }).where(eq(threads.id, cur.id));
      await x.execute(sql`UPDATE thread_members SET left_at = NULL, joined_at = ${now.toISOString()}::timestamptz, unread_count = 0, last_read_seq = 0, last_read_message_id = NULL, rev = ${REV} WHERE thread_id = ${cur.id}::uuid`);
    }
    return cur.id;
  });
}

/** POST /v1/threads/bati { topic }: the viewer's own Bati chat (one per topic); Bati's replies come in through appendBatiMessage */
export async function getOrCreateBati(ctx: ChatCtx, viewer: UserRow, topic: string): Promise<string> {
  const now = ctx.clock();
  return ctx.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const [cur] = await x.select().from(threads).where(and(eq(threads.batiUserId, viewer.id), eq(threads.batiTopic, topic))).limit(1);
    if (cur) return cur.id;
    const id = uuidv7(now.getTime());
    await x.insert(threads).values({ id, type: 'bati', batiUserId: viewer.id, batiTopic: topic, createdBy: viewer.id, test: viewer.test, createdAt: now });
    await x.insert(threadMembers).values({ threadId: id, userId: viewer.id, test: viewer.test, joinedAt: now });
    return id;
  });
}

async function memberUsers(db: Db, threadId: string): Promise<UserRow[]> {
  const rs = await rows<{ id: string }>(db, sql`SELECT user_id AS id FROM thread_members WHERE thread_id = ${threadId}::uuid AND left_at IS NULL`);
  const out: UserRow[] = [];
  for (const r of rs) {
    const u = await activeUser(db, r.id);
    if (u) out.push(u);
  }
  return out;
}

async function systemMessage(tx: Db, threadId: string, test: boolean, now: Date, event: 'added' | 'left' | 'removed' | 'renamed', userIds: string[]): Promise<void> {
  await tx.insert(messages).values({ id: uuidv7(now.getTime()), threadId, senderId: null, kind: 'system', meta: { event, userIds }, test, createdAt: now });
}

/** POST /v1/threads/group { name, memberIds }: the creator is the admin; every member must be a mutual ダチ of the creator */
export async function createGroup(ctx: ChatCtx, viewer: UserRow, name: string, memberIds: string[]): Promise<string> {
  const now = ctx.clock();
  const ids = [...new Set(memberIds.map((x) => x.toLowerCase()))].filter((x) => x !== viewer.id);
  if (ids.length < 1) throw new CoreError('BAD_REQUEST', 'A group needs at least one other person');
  if (ids.length + 1 > CHAT_LIMITS.groupMembersMax) throw new CoreError('BAD_REQUEST', `A group has at most ${CHAT_LIMITS.groupMembersMax} members`);
  const [recent] = await rows<{ n: string }>(ctx.db, sql`SELECT count(*)::text AS n FROM threads WHERE created_by = ${viewer.id}::uuid AND type = 'group' AND created_at > ${new Date(now.getTime() - 3_600_000).toISOString()}::timestamptz`);
  if (Number(recent?.n ?? 0) >= CHAT_LIMITS.groupsPerHour) throw new CoreError('RATE_LIMITED', `Too many groups: at most ${CHAT_LIMITS.groupsPerHour} per hour`);
  const people: UserRow[] = [viewer];
  for (const id of ids) people.push(await assertMayChatWith(ctx.db, viewer.id, id));
  await assertGroupAgeRule(ctx.db, people, now);
  const id = uuidv7(now.getTime());
  await ctx.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    await x.insert(threads).values({ id, type: 'group', name, createdBy: viewer.id, test: viewer.test, createdAt: now });
    await x.insert(threadMembers).values(people.map((p) => ({ threadId: id, userId: p.id, role: p.id === viewer.id ? 'admin' : 'member', joinedAt: now, test: viewer.test })));
    await systemMessage(x, id, viewer.test, now, 'added', ids);
  });
  return id;
}

async function requireGroup(db: Db, viewerId: string, threadId: string): Promise<Access> {
  const acc = await accessThread(db, viewerId, threadId);
  if (acc.thread.type !== 'group') throw new CoreError('BAD_REQUEST', 'This is not a group');
  return acc;
}

/** PATCH /v1/threads/:id { name }: an admin renames the group */
export async function renameGroup(ctx: ChatCtx, viewer: UserRow, threadId: string, name: string): Promise<void> {
  const acc = await requireGroup(ctx.db, viewer.id, threadId);
  if (acc.member.role !== 'admin') throw new CoreError('FORBIDDEN', 'Only an admin can rename the group');
  await ctx.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    await x.update(threads).set({ name }).where(eq(threads.id, threadId));
    await x.execute(sql`UPDATE thread_members SET rev = ${REV} WHERE thread_id = ${threadId}::uuid`);
  });
}

/** POST /v1/threads/:id/members { userIds }: any member adds their own mutual ダチ (history before the join stays hidden from the newcomer) */
export async function addMembers(ctx: ChatCtx, viewer: UserRow, threadId: string, userIds: string[]): Promise<void> {
  const acc = await requireGroup(ctx.db, viewer.id, threadId);
  const now = ctx.clock();
  const current = await memberUsers(ctx.db, threadId);
  const have = new Set(current.map((u) => u.id));
  const fresh = [...new Set(userIds.map((x) => x.toLowerCase()))].filter((x) => !have.has(x));
  if (have.size + fresh.length > CHAT_LIMITS.groupMembersMax) throw new CoreError('BAD_REQUEST', `A group has at most ${CHAT_LIMITS.groupMembersMax} members`);
  const added: UserRow[] = [];
  for (const id of fresh) added.push(await assertMayChatWith(ctx.db, viewer.id, id));
  if (!added.length) return;
  await assertGroupAgeRule(ctx.db, [...current, ...added], now);
  await ctx.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    for (const u of added) {
      await x
        .insert(threadMembers)
        .values({ threadId, userId: u.id, joinedAt: now, test: acc.thread.test })
        .onConflictDoUpdate({ target: [threadMembers.threadId, threadMembers.userId], set: { leftAt: null, joinedAt: now, role: 'member', unreadCount: 0, lastReadSeq: sql`coalesce((SELECT max(seq) FROM messages WHERE thread_id = ${threadId}::uuid), 0)`, lastReadMessageId: null, rev: REV } });
    }
    await systemMessage(x, threadId, acc.thread.test, now, 'added', added.map((u) => u.id));
    await x.execute(sql`UPDATE thread_members SET rev = ${REV} WHERE thread_id = ${threadId}::uuid AND left_at IS NULL`);
  });
}

async function dropMember(tx: Db, threadId: string, userId: string, test: boolean, now: Date, event: 'left' | 'removed'): Promise<void> {
  await tx.execute(sql`UPDATE thread_members SET left_at = ${now.toISOString()}::timestamptz, unread_count = 0, rev = ${REV} WHERE thread_id = ${threadId}::uuid AND user_id = ${userId}::uuid`);
  const left = await rows<{ user_id: string; role: string }>(tx, sql`SELECT user_id, role FROM thread_members WHERE thread_id = ${threadId}::uuid AND left_at IS NULL ORDER BY joined_at, user_id`);
  if (!left.length) {
    await tx.update(threads).set({ deletedAt: now }).where(eq(threads.id, threadId));
    return;
  }
  // the group must keep an admin: the member who has been there longest takes over
  if (!left.some((m) => m.role === 'admin')) await tx.execute(sql`UPDATE thread_members SET role = 'admin' WHERE thread_id = ${threadId}::uuid AND user_id = ${left[0].user_id}::uuid`);
  await systemMessage(tx, threadId, test, now, event, [userId]);
  await tx.execute(sql`UPDATE thread_members SET rev = ${REV} WHERE thread_id = ${threadId}::uuid AND left_at IS NULL`);
}

/** POST /v1/threads/:id/leave and DELETE /v1/threads/:id/members/:userId (an admin removes somebody else; yourself = leave) */
export async function removeMember(ctx: ChatCtx, viewer: UserRow, threadId: string, userId: string): Promise<void> {
  const acc = await requireGroup(ctx.db, viewer.id, threadId);
  const now = ctx.clock();
  const self = userId.toLowerCase() === viewer.id;
  if (!self) {
    if (acc.member.role !== 'admin') throw new CoreError('FORBIDDEN', 'Only an admin can remove somebody');
    const [t] = await ctx.db.select().from(threadMembers).where(and(eq(threadMembers.threadId, threadId), eq(threadMembers.userId, userId), isNull(threadMembers.leftAt))).limit(1);
    if (!t) throw notFound('Member not found');
  }
  await ctx.db.transaction(async (tx) => dropMember(tx as unknown as Db, threadId, userId.toLowerCase(), acc.thread.test, now, self ? 'left' : 'removed'));
}
