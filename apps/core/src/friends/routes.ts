import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import type { Db } from '../db/db';
import { liveCodeExpiry, makeFriendCode, redeemFriendCode, removeFriend } from './service';

export interface FriendRouteDeps {
  db: Db;
  clock: () => Date;
  pepper: string;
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
