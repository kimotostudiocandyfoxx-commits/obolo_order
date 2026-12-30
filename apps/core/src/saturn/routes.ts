import type { FastifyInstance, FastifyRequest } from 'fastify';
import { isPlanetOpen, OrbSeenBody, OshiGenresBody, type PlanetId } from '@obolo/core-types';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { CoreError } from '../errors';
import { moneyConfigOf } from '../money/context';
import type { WorksDeps } from '../works/service';
import type { ExploreCourseListDto } from '@obolo/core-types';
import { courseList, genreCourseFeed, hostCourseFeed } from './explore';
import { EXPLORE_COURSES_CACHE_MS, EXPLORE_COURSES_PER_MINUTE, EXPLORE_FEED_PER_MINUTE, makeLimiter } from './limits';
import { collectHeard, getOshiGenres, orbFeed, recordHeard, recordSeen, setOshiGenres, type SaturnCtx } from './feed';

/**
 * Saturn Phase 1 routes (My Saturn). ALL of them answer PLANET_NOT_OPEN (404) while Saturn is closed (SATURN_ENABLED, default false): there is no age tier (deferred).
 *   GET  /v1/planets/saturn/orbs?mode=home&cursor=&rows=      the orb rows (3 lanes each)
 *   GET  /v1/planets/saturn/orbs?mode=explore&genre=&course=  a public genre course (7 genres, never ぐち);  &host=<userId>: a mutual friend's course (403 NOT_FRIEND otherwise); 60 / minute
 *   GET  /v1/planets/saturn/explore/courses                    { genres:[{genre, awake}] } booleans only, cached 300 s, 12 / minute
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

  const limiter = makeLimiter(clock);
  const courseCache = new Map<string, { at: number; v: ExploreCourseListDto }>();
  const Q = z.object({
    mode: z.enum(['home', 'explore']).default('home'),
    cursor: z.string().min(1).max(8000).optional(),
    rows: z.coerce.number().int().min(1).max(6).default(6),
    genre: z.string().min(1).max(20).optional(),
    course: z.string().regex(/^[A-Za-z0-9_.:-]{1,64}$/).optional(),
    host: z.guid().optional(),
  });
  app.get('/v1/planets/saturn/orbs', { preHandler: pre }, async (req) => {
    const q = Q.parse(req.query);
    const me = requireViewer(req).id;
    if (q.mode === 'home') {
      if (q.genre || q.course || q.host) throw new CoreError('BAD_REQUEST', 'genre / course / host belong to mode=explore');
      return orbFeed(sc, me, { cursor: q.cursor, rows: q.rows });
    }
    // mode=explore: exactly one of genre (a public genre course) or host (a friend's course)
    if (!!q.genre === !!q.host) throw new CoreError('BAD_REQUEST', 'mode=explore needs either genre or host (not both)');
    limiter.hit(me, 'explore', EXPLORE_FEED_PER_MINUTE);
    if (q.host) {
      if (q.course) throw new CoreError('BAD_REQUEST', 'course belongs to a genre course');
      return hostCourseFeed(sc, me, { host: q.host, cursor: q.cursor, rows: q.rows });
    }
    return genreCourseFeed(sc, me, { genre: q.genre!, course: q.course ?? 'default', cursor: q.cursor, rows: q.rows });
  });
  app.get('/v1/planets/saturn/explore/courses', { preHandler: pre }, async (req) => {
    const me = requireViewer(req).id;
    limiter.hit(me, 'courses', EXPLORE_COURSES_PER_MINUTE);
    const now = clock().getTime();
    const hit = courseCache.get(me);
    if (hit && now - hit.at < EXPLORE_COURSES_CACHE_MS) return hit.v;
    const v = await courseList(sc, me);
    courseCache.set(me, { at: now, v });
    if (courseCache.size > 2000) courseCache.clear();
    return v;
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
