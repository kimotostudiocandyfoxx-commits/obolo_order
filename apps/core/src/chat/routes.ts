import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AddMembersBody,
  BatiBody,
  BlockBody,
  CHAT_LIMITS,
  DmBody,
  GroupBody,
  MuteBody,
  ReadBody,
  ReportBody,
  SendMessageBody,
  THREAD_TYPES,
  ThreadPatchBody,
} from '@obolo/core-types';
import { requireViewer } from '../auth/guard';
import type { Db } from '../db/db';
import { CoreError } from '../errors';
import { friendRing } from './ring';
import { blockUser, createReport, listBlocks, unblockUser } from './moderation';
import {
  addMembers,
  createGroup,
  deleteMessage,
  getOrCreateBati,
  getOrCreateDm,
  getThread,
  inboxRev,
  listMessages,
  listThreads,
  markRead,
  removeMember,
  renameGroup,
  sendMessage,
  setMuted,
  threadChanges,
  threadEtag,
} from './service';
import type { ChatCtx } from './sql';

const Id = z.guid();
const Seq = z.string().regex(/^\d{1,18}$/);
const Offset = z.string().regex(/^\d{1,4}$/);
const IDEM_RE = /^[A-Za-z0-9_.:-]+$/;
const bool = z.enum(['1', '0', 'true', 'false']).transform((v) => v === '1' || v === 'true');

/** ETag helper: sets the header and answers 304 when the client already has this version (polling costs one small query) */
function notModified(req: FastifyRequest, reply: FastifyReply, etag: string): boolean {
  reply.header('etag', etag);
  const inm = req.headers['if-none-match'];
  if (typeof inm === 'string' && inm.split(',').map((s) => s.trim().replace(/^W\//, '')).includes(etag)) {
    void reply.status(304).send();
    return true;
  }
  return false;
}
const tag = (...parts: (string | number | undefined)[]): string => `"${createHash('sha1').update(parts.map((p) => String(p ?? '')).join('|')).digest('hex').slice(0, 16)}"`;

export interface ChatRouteDeps {
  db: Db;
  clock: () => Date;
  mediaBase: string;
  /** the app's login preHandler */
  authed: (req: FastifyRequest) => Promise<void>;
}

/**
 * The chat API (milestone MC). One call from app.ts; every route needs a login. Rules and numbers: MC-NOTES.md and core-types/chat.ts.
 * Realtime in this first version is POLLING: ETag + `after` cursor on a thread, ETag + `since` on the inbox. A later SSE stream can sit
 * on the same version counters (thread_members.rev) without changing any response shape.
 */
export function registerChatRoutes(app: FastifyInstance, d: ChatRouteDeps): void {
  const ctx: ChatCtx = { db: d.db, clock: d.clock, mediaBase: d.mediaBase };
  const pre = { preHandler: d.authed };

  // --- the Moon: friend ring and the sofa's history list -------------------------------------------------------------------------
  app.get('/v1/me/moon/friends', pre, async (req) => {
    const q = z.object({ cursor: Offset.optional(), limit: z.coerce.number().int().min(1).max(CHAT_LIMITS.threadsPageMax).optional() }).parse(req.query);
    return friendRing(ctx, requireViewer(req).id, { offset: Number(q.cursor ?? 0), limit: q.limit });
  });

  app.get('/v1/me/threads', pre, async (req, reply) => {
    const q = z
      .object({
        q: z.string().max(200).optional(),
        unread: bool.optional(),
        type: z.enum(THREAD_TYPES).optional(),
        cursor: Offset.optional(),
        limit: z.coerce.number().int().min(1).max(CHAT_LIMITS.threadsPageMax).optional(),
      })
      .parse(req.query);
    const me = requireViewer(req).id;
    // the version first: an unchanged inbox is answered without running the list
    if (notModified(req, reply, tag('inbox', await inboxRev(d.db, me), q.q, String(q.unread), q.type, q.cursor, q.limit))) return reply;
    return listThreads(ctx, me, { q: q.q, unreadOnly: q.unread, type: q.type, offset: Number(q.cursor ?? 0), limit: q.limit });
  });

  app.get('/v1/me/threads/changes', pre, async (req, reply) => {
    const q = z.object({ since: Seq.default('0') }).parse(req.query);
    const me = requireViewer(req).id;
    if (notModified(req, reply, tag('changes', await inboxRev(d.db, me), q.since))) return reply;
    return threadChanges(ctx, me, q.since);
  });

  // --- open / create -----------------------------------------------------------------------------------------------------------
  app.post('/v1/threads/dm', pre, async (req) => {
    const { friendId } = DmBody.parse(req.body);
    const v = requireViewer(req);
    const id = await getOrCreateDm(ctx, v.row, friendId.toLowerCase());
    return getThread(ctx, v.id, id);
  });
  app.post('/v1/threads/bati', pre, async (req) => {
    const { topic } = BatiBody.parse(req.body ?? {});
    const v = requireViewer(req);
    return getThread(ctx, v.id, await getOrCreateBati(ctx, v.row, topic));
  });
  app.post('/v1/threads/group', pre, async (req, reply) => {
    const b = GroupBody.parse(req.body);
    const v = requireViewer(req);
    const id = await createGroup(ctx, v.row, b.name, b.memberIds);
    reply.status(201);
    return getThread(ctx, v.id, id);
  });

  const ThreadParams = z.object({ id: Id });
  app.get('/v1/threads/:id', pre, async (req) => getThread(ctx, requireViewer(req).id, ThreadParams.parse(req.params).id));
  app.patch('/v1/threads/:id', pre, async (req) => {
    const { id } = ThreadParams.parse(req.params);
    const { name } = ThreadPatchBody.parse(req.body);
    const v = requireViewer(req);
    await renameGroup(ctx, v.row, id, name);
    return getThread(ctx, v.id, id);
  });

  // --- messages ------------------------------------------------------------------------------------------------------------------
  app.get('/v1/threads/:id/messages', pre, async (req, reply) => {
    const { id } = ThreadParams.parse(req.params);
    const q = z.object({ before: Seq.optional(), after: Seq.optional(), limit: z.coerce.number().int().min(1).max(CHAT_LIMITS.pageMax).optional() }).parse(req.query);
    if (q.before && q.after) throw new CoreError('BAD_REQUEST', 'Use before or after, not both');
    const me = requireViewer(req).id;
    if (notModified(req, reply, tag(await threadEtag(ctx, me, id), q.before, q.after, q.limit))) return reply;
    return listMessages(ctx, me, id, q);
  });

  app.post('/v1/threads/:id/messages', pre, async (req, reply) => {
    const { id } = ThreadParams.parse(req.params);
    const key = req.headers['idempotency-key'];
    if (typeof key !== 'string' || !key) throw new CoreError('PRECONDITION_REQUIRED', 'Idempotency-Key header is required');
    if (key.length < CHAT_LIMITS.idemKeyMin || key.length > CHAT_LIMITS.idemKeyMax || !IDEM_RE.test(key)) throw new CoreError('BAD_REQUEST', 'Idempotency-Key is 8-64 characters: letters, digits, _ . : -');
    const body = SendMessageBody.parse(req.body);
    const r = await sendMessage(ctx, requireViewer(req).row, id, body, key);
    reply.status(r.replay ? 200 : 201);
    if (r.replay) reply.header('idempotent-replay', 'true');
    return r.message;
  });

  app.delete('/v1/threads/:id/messages/:mid', pre, async (req, reply) => {
    const p = z.object({ id: Id, mid: Id }).parse(req.params);
    await deleteMessage(ctx, requireViewer(req).id, p.id, p.mid.toLowerCase());
    return reply.status(204).send();
  });

  app.post('/v1/threads/:id/read', pre, async (req) => {
    const { id } = ThreadParams.parse(req.params);
    const b = ReadBody.parse(req.body ?? {});
    return markRead(ctx, requireViewer(req).id, id, b.upTo);
  });

  app.put('/v1/threads/:id/mute', pre, async (req) => {
    const { id } = ThreadParams.parse(req.params);
    const b = MuteBody.parse(req.body);
    await setMuted(ctx, requireViewer(req).id, id, b.muted);
    return { muted: b.muted };
  });

  // --- group members ---------------------------------------------------------------------------------------------------------------
  app.post('/v1/threads/:id/members', pre, async (req) => {
    const { id } = ThreadParams.parse(req.params);
    const b = AddMembersBody.parse(req.body);
    const v = requireViewer(req);
    await addMembers(ctx, v.row, id, b.userIds);
    return getThread(ctx, v.id, id);
  });
  app.delete('/v1/threads/:id/members/:userId', pre, async (req, reply) => {
    const p = z.object({ id: Id, userId: Id }).parse(req.params);
    await removeMember(ctx, requireViewer(req).row, p.id, p.userId);
    return reply.status(204).send();
  });
  app.post('/v1/threads/:id/leave', pre, async (req, reply) => {
    const { id } = ThreadParams.parse(req.params);
    const v = requireViewer(req);
    await removeMember(ctx, v.row, id, v.id);
    return reply.status(204).send();
  });

  // --- report and block ------------------------------------------------------------------------------------------------------------
  app.post('/v1/reports', pre, async (req, reply) => {
    const b = ReportBody.parse(req.body);
    reply.status(201);
    return createReport(ctx, requireViewer(req).row, { ...b, messageId: b.messageId?.toLowerCase(), userId: b.userId?.toLowerCase() });
  });
  app.get('/v1/me/blocks', pre, async (req) => ({ items: await listBlocks(ctx, requireViewer(req).id) }));
  app.post('/v1/blocks', pre, async (req, reply) => {
    const { userId } = BlockBody.parse(req.body);
    await blockUser(ctx, requireViewer(req).row, userId.toLowerCase());
    return reply.status(204).send();
  });
  app.delete('/v1/blocks/:userId', pre, async (req, reply) => {
    const { userId } = z.object({ userId: Id }).parse(req.params);
    await unblockUser(ctx, requireViewer(req).id, userId.toLowerCase());
    return reply.status(204).send();
  });
}
