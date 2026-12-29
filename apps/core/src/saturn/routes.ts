import type { FastifyInstance, FastifyRequest } from 'fastify';
import { isPlanetOpen, OrbSeenBody, OshiGenresBody, type PlanetId } from '@obolo/core-types';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { CoreError } from '../errors';
import { moneyConfigOf } from '../money/context';
import type { WorksDeps } from '../works/service';
import { collectHeard, getOshiGenres, orbFeed, recordHeard, recordSeen, setOshiGenres, type SaturnCtx } from './feed';

/**
 * Saturn Phase 1 routes (My Saturn). ALL of them answer PLANET_NOT_OPEN (404) while Saturn is closed (SATURN_ENABLED, default false): there is no age tier (deferred).
 *   GET  /v1/planets/saturn/orbs?mode=home&cursor=&rows=      the orb rows (3 lanes each); only `mode=home` exists (the expedition's visit / genre modes are a later phase)
 *   POST /v1/planets/saturn/orbs/:workId/seen   {action?}     skipped (default) or heard, remembered so it is not offered again; never collects
 *   POST /v1/planets/saturn/orbs/:workId/picked | /heard     the orb was picked (plays at once) / played to the end: only REMEMBERED, never collected
 *   POST /v1/planets/saturn/orbs/:workId/collect              the explicit second tap (also valid while it still plays): collects a voice picked within 10 minutes (idempotent)
 *   GET / PUT /v1/me/saturn/oshi-genres                        the viewer's followed genres (at most 8)
 */
export interface SaturnRouteCtx {
  app: FastifyInstance;
  cfg: CoreConfig;
  db: Db;
  clock: () => Date;
  wd: WorksDeps;
  authed: (req: FastifyRequest) => Promise<void>;
  openPlanets: readonly PlanetId[];
}

export function registerSaturnRoutes(c: SaturnRouteCtx): void {
  const { app, db, clock } = c;
  const sc: SaturnCtx = { db, clock, mediaBase: c.cfg.MEDIA_PUBLIC_BASE, testRows: c.cfg.CORE_ENV === 'test' };
  const bc = { db, clock, mediaBase: c.cfg.MEDIA_PUBLIC_BASE, graceDays: moneyConfigOf(c.cfg).graceDays };
  const pre = [
    c.authed,
    async () => {
      if (!isPlanetOpen('saturn', c.openPlanets)) throw new CoreError('PLANET_NOT_OPEN', 'This planet is not open yet');
    },
  ];
  const WorkIdParam = z.object({ workId: z.guid() });

  app.get('/v1/planets/saturn/orbs', { preHandler: pre }, async (req) => {
    const q = z.object({ mode: z.literal('home').default('home'), cursor: z.string().min(1).max(8000).optional(), rows: z.coerce.number().int().min(1).max(6).default(6) }).parse(req.query);
    return orbFeed(sc, requireViewer(req).id, { cursor: q.cursor, rows: q.rows });
  });
  app.post('/v1/planets/saturn/orbs/:workId/seen', { preHandler: pre }, async (req) => {
    const { workId } = WorkIdParam.parse(req.params);
    const body = OrbSeenBody.parse(req.body ?? {});
    const me = requireViewer(req);
    return recordSeen(sc, { id: me.id, test: me.row.test }, workId, body);
  });
  // `picked` (the orb was taken: it plays at once) and `heard` (it played to the end) do the same thing: remember it, never collect
  for (const verb of ['picked', 'heard'] as const) {
    app.post(`/v1/planets/saturn/orbs/:workId/${verb}`, { preHandler: pre }, async (req) => {
      const { workId } = WorkIdParam.parse(req.params);
      const me = requireViewer(req);
      return recordHeard(sc, { id: me.id, test: me.row.test }, workId);
    });
  }
  app.post('/v1/planets/saturn/orbs/:workId/collect', { preHandler: pre }, async (req) => {
    // the voice goes onto the viewer's Bluena shelf: that needs the core's Bluena to be switched on as well
    if (!c.cfg.COLLECT_CORE_ENABLED) throw new CoreError('FEATURE_DISABLED', 'Bluena in the core is not switched on');
    const { workId } = WorkIdParam.parse(req.params);
    return collectHeard(sc, bc, requireViewer(req), workId);
  });
  app.get('/v1/me/saturn/oshi-genres', { preHandler: pre }, async (req) => ({ genres: await getOshiGenres(db, requireViewer(req).id) }));
  app.put('/v1/me/saturn/oshi-genres', { preHandler: pre }, async (req) => {
    const me = requireViewer(req);
    const body = OshiGenresBody.parse(req.body);
    return { genres: await setOshiGenres(db, me.id, body.genres, me.row.test) };
  });
}
