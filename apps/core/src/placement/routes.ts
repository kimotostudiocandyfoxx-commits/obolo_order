import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { CoreError } from '../errors';
import { listPlacements, placeItem, removePlacement } from './service';

/** Stage 3A step 3 routes (PLACE_CORE_ENABLED, off by default: FEATURE_DISABLED). Own items only: there is no owner in the path. */
export function registerPlacementRoutes(app: FastifyInstance, c: { db: Db; cfg: CoreConfig; clock: () => Date; authed: (req: FastifyRequest) => Promise<void> }): void {
  const pre = [c.authed, async () => { if (!c.cfg.PLACE_CORE_ENABLED) throw new CoreError('FEATURE_DISABLED', 'Placement in the core is not switched on'); }];
  const Spot = z.object({ spot: z.string().regex(/^s[1-8]$/) });
  const ifMatch = (req: FastifyRequest): number | null => {
    const h = req.headers['if-match'];
    if (h === undefined || h === '') return null;
    const m = /^(?:W\/)?"?(\d{1,9})"?$/.exec(String(h).trim());
    if (!m) throw new CoreError('BAD_REQUEST', 'If-Match must be a version number');
    return Number(m[1]);
  };
  const test = () => c.cfg.CORE_ENV === 'test';
  app.get('/v1/me/placements', { preHandler: pre }, async (req) => listPlacements(c.db, requireViewer(req).id));
  app.put('/v1/me/placements/:spot', { preHandler: pre }, async (req) => {
    const { spot } = Spot.parse(req.params);
    const b = z.object({ item: z.string().min(1).max(64), rot: z.number().int().min(0).max(7).default(0) }).strict().parse(req.body);
    return placeItem(c.db, { userId: requireViewer(req).id, spot, item: b.item, rot: b.rot, now: c.clock(), ifMatch: ifMatch(req), test: test() });
  });
  app.delete('/v1/me/placements/:spot', { preHandler: pre }, async (req) => {
    const { spot } = Spot.parse(req.params);
    return removePlacement(c.db, { userId: requireViewer(req).id, spot, now: c.clock(), ifMatch: ifMatch(req), test: test() });
  });
}
