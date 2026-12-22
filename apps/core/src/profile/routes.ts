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
    return publicProfileOf(owner);
  });

  /**
   * STUB, on purpose: no photo is accepted, stored or processed. Face features stay closed until FACE_PHOTO_ENABLED=true AND the legal gate
   * LEGAL_GATE_L1_L12_PASSED=true; even then there is no pipeline yet, so it answers 501 (it never pretends to work). Both flags false, or only
   * one of them true, give the same 403 so the answer does not tell which gate is closed.
   */
  app.post('/v1/me/profile/face-photo', { preHandler: authed }, async () => {
    if (!profileFlags(d.cfg).facePhoto) throw new CoreError('FEATURE_DISABLED', 'Face photos are not open yet');
    throw new CoreError('NOT_IMPLEMENTED', 'Face photo processing does not exist yet');
  });
}
