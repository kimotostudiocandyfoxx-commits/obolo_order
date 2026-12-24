import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import type { Db } from '../db/db';
import { createHmac } from 'node:crypto';
import { CoreError } from '../errors';
import { makeWindowLimiter } from '../auth/invites';
import { liveCodeExpiry, liveFriendLink, makeFriendCode, makeFriendLink, previewFriendLink, redeemFriendCode, removeFriend } from './service';

export interface FriendRouteDeps {
  db: Db;
  clock: () => Date;
  pepper: string;
  /** the web address friend links are built on (INVITE_LINK_BASE) */
  linkBase?: string;
  /** public base of stored media (the owner's figure in a preview) */
  mediaBase?: string;
  /** how often ONE member / client may look at a friend link per minute (the look never spends it) */
  previewPerMinute?: number;
  /** is an object store wired (R2 or the test fake)? Uploads answer 503 without one */
  mediaUpload: boolean;
  authed: (req: FastifyRequest) => Promise<void>;
}

/** becoming ダチ and what this core can do for the chat (stage 4A; FRIENDS.md) */
export function registerFriendRoutes(app: FastifyInstance, d: FriendRouteDeps): void {
  const pre = { preHandler: d.authed };
  const ctx = { db: d.db, clock: d.clock, pepper: d.pepper };
  const me = (req: FastifyRequest) => { const v = requireViewer(req); return { id: v.id, test: v.row.test }; };

  app.post('/v1/me/friend-code', pre, async (req, reply) => {
    reply.status(201);
    return makeFriendCode(ctx, me(req));
  });
  const base = d.linkBase ?? 'https://www.obolo.life';
  /** the default way (FRIENDS.md): a friend LINK + QR; the typed code above stays as the quiet fallback */
  app.post('/v1/me/friend-link', pre, async (req, reply) => {
    reply.status(201);
    reply.header('cache-control', 'no-store');
    return makeFriendLink(ctx, me(req), base);
  });
  app.get('/v1/me/friend-link', pre, async (req, reply) => {
    reply.header('cache-control', 'no-store');
    return (await liveFriendLink(ctx, me(req), base)) ?? { link: null, expiresAt: null };
  });
  // a LOOK at a link (POST so the token is in the body, never in a URL that servers log); reads only, tells the owner nothing, rationed per member and per client address
  const perMin = d.previewPerMinute ?? 20;
  const allow = makeWindowLimiter(perMin, () => d.clock().getTime());
  const allowIp = makeWindowLimiter(perMin * 5, () => d.clock().getTime()); // a shared address (a school, a cafe) holds many members
  const who = (v: string) => createHmac('sha256', d.pepper).update(`friendlook:${v}`).digest('hex').slice(0, 24);
  app.post('/v1/friends/preview', pre, async (req, reply) => {
    const v = me(req);
    if (!allow(who(v.id)) || !allowIp(who(`ip:${req.ip || 'unknown'}`))) throw new CoreError('RATE_LIMITED', 'Please wait a moment', undefined, { field: 'code', reason: 'too_many_looks' });
    reply.header('cache-control', 'no-store');
    const b = z.object({ code: z.string().max(80) }).strict().safeParse(req.body);
    if (!b.success) return { valid: false, self: false, alreadyFriends: false, owner: null };
    return previewFriendLink(ctx, v, b.data.code, d.mediaBase ?? '');
  });
  app.get('/v1/me/friend-code', pre, async (req) => ({ liveUntil: await liveCodeExpiry(ctx, me(req)) }));
  app.post('/v1/friends/redeem', pre, async (req) => {
    const { code } = z.object({ code: z.string().min(1).max(40) }).strict().parse(req.body);
    return redeemFriendCode(ctx, me(req), code);
  });
  app.delete('/v1/friends/:userId', pre, async (req, reply) => {
    const { userId } = z.object({ userId: z.guid() }).parse(req.params);
    await removeFriend(ctx, me(req), userId.toLowerCase());
    return reply.status(204).send();
  });
  /** what the web may offer: image attachments in chat need an object store (R2) */
  app.get('/v1/me/capabilities', pre, async () => ({ chatImage: d.mediaUpload, chatVideo: false }));
}
