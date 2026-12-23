import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { profileOptions } from '@obolo/core-types';
import { requireViewer } from '../auth/guard';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';
import { CoreError, notFound } from '../errors';
import { effectiveFriendsOnly, mayEnter, viewerRelation } from '../relation';
import { profileDto, profileFlags, publicProfileOf, putProfile, type ProfileDeps } from './service';

/** profile routes (contract: design/spec/moon-core/PROFILE-CONTRACT.md); registered once from app.ts */
export function registerProfileRoutes(app: FastifyInstance, d: ProfileDeps & { authed: (req: FastifyRequest) => Promise<void> }): void {
  const { authed, db } = d;
  app.get('/v1/profile/options', { preHandler: authed }, async () => profileOptions(profileFlags(d.cfg)));

  app.get('/v1/me/profile', { preHandler: authed }, async (req) => profileDto(d, requireViewer(req).row));

  app.put('/v1/me/profile', { preHandler: authed }, async (req) => putProfile(d, requireViewer(req).id, req.body));

  app.get('/v1/users/:id/profile', { preHandler: authed }, async (req) => {
    const { id } = z.object({ id: z.guid() }).parse(req.params);
    const v = requireViewer(req);
    const [owner] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!owner || owner.status !== 'active') throw notFound('Not found');
    const rel = await viewerRelation(db, v.id, id);
    if (rel === 'blocked') throw notFound('Not found');
    if (!mayEnter(rel, effectiveFriendsOnly(owner, d.clock()))) throw new CoreError('FRIENDS_ONLY', 'This member is for friends only');
    return publicProfileOf(owner, d.cfg.MEDIA_PUBLIC_BASE);
  });

  // POST / GET /v1/me/profile/face-photo: the figure generation job (src/figure/routes.ts, registered from app.ts)
}
