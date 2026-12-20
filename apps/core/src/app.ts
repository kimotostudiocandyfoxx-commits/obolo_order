import { randomUUID } from 'node:crypto';
import Fastify, { LogController, type FastifyInstance } from 'fastify';
import { z, ZodError } from 'zod';
import { PlazaLockBody, PlazaPatchBody, PlanetIdSchema, effectiveLockOf, type MeDto } from './app-shared';
import { OldApiBridge } from './auth/bridge';
import { authenticate, requireViewer } from './auth/guard';
import type { CoreConfig } from './config';
import type { Db } from './db/db';
import { CoreError } from './errors';
import { headOf } from './heads/service';
import { loggerOptions, REQUEST_ID_RE, userPrefix } from './obs/log';
import { assertMayEnter, assertReleased, buildPlaza, listPlazas, loadOwner, parseIfMatch, patchOwnPlaza, setPlazaLock } from './plazas/service';
import { getPlazaRow, getWorkRow, listFlying, listInside, toDtos, type WorksDeps } from './works/service';
import { planetOfKind, isReleasedPlanet, type WorkKind } from '@obolo/core-types';

export interface AppDeps {
  cfg: CoreConfig;
  db: Db;
  ping: () => Promise<void>;
  /** the old-API bridge; null in a process that has no OLD_API_URL (test environment with dev auth only) */
  bridge?: OldApiBridge | null;
  /** the clock of the server: tests move it (88 h boundary), production uses the real one */
  clock?: () => Date;
}

const Id = z.guid();
const Limit = z.coerce.number().int().min(1).max(88);
const Cursor = z.string().regex(/^\d{1,4}$/);

export function buildApp(deps: AppDeps): FastifyInstance {
  const { cfg, db } = deps;
  const clock = deps.clock ?? (() => new Date());
  const bridge = deps.bridge === undefined && cfg.OLD_API_URL
    ? new OldApiBridge({ baseUrl: cfg.OLD_API_URL, timeoutMs: cfg.OLD_API_TIMEOUT_MS, cacheSeconds: cfg.AUTH_CACHE_SECONDS })
    : (deps.bridge ?? null);
  const wd: WorksDeps = { db, mediaBase: cfg.MEDIA_PUBLIC_BASE, clock };

  const app = Fastify({
    logger: loggerOptions(cfg),
    logController: new LogController({ disableRequestLogging: true }),
    genReqId: (req) => {
      const h = req.headers['x-request-id'];
      return typeof h === 'string' && REQUEST_ID_RE.test(h) ? h : randomUUID();
    },
    bodyLimit: 64 * 1024,
  });

  app.addHook('onRequest', async (req, reply) => {
    reply.header('x-request-id', req.id);
    reply.header('cache-control', 'private, no-store');
  });
  // one structured line per request: requestId, route, status, ms, a hashed user prefix (never a name or an e-mail)
  app.addHook('onResponse', async (req, reply) => {
    req.log.info(
      { requestId: req.id, route: req.routeOptions?.url ?? 'unmatched', method: req.method, status: reply.statusCode, ms: Math.round(reply.elapsedTime), user: req.viewer ? userPrefix(req.viewer.id) : null },
      'req',
    );
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof CoreError) return reply.status(err.status).send({ code: err.code, message: err.message });
    if (err instanceof ZodError) return reply.status(400).send({ code: 'BAD_REQUEST', message: err.issues[0]?.message ?? 'Bad request' });
    const e = err as { statusCode?: number; code?: string };
    if (typeof e.statusCode === 'number' && e.statusCode >= 400 && e.statusCode < 500) return reply.status(e.statusCode).send({ code: 'BAD_REQUEST', message: 'Bad request' });
    req.log.error({ err: { message: (err as Error).message, name: (err as Error).name }, requestId: req.id }, 'unhandled');
    return reply.status(500).send({ code: 'INTERNAL', message: 'Internal server error' });
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ code: 'NOT_FOUND', message: 'Not found' }));

  const authed = async (req: import('fastify').FastifyRequest) => {
    req.viewer = await authenticate(req, { cfg, db, bridge, clock });
  };

  // --- ops (no login) ---------------------------------------------------------------------------------------------------------
  app.get('/healthz', async (_req, reply) => {
    try {
      await deps.ping();
    } catch {
      return reply.status(503).send({ ok: false, code: 'db' });
    }
    return { ok: true, env: cfg.CORE_ENV, sha: cfg.GIT_SHA };
  });
  app.get('/readyz', async () => ({ ok: true }));

  // --- me ---------------------------------------------------------------------------------------------------------------------
  const meDto = (u: import('./auth/users').UserRow): MeDto => ({
    id: u.id,
    displayName: u.displayName,
    handle: u.handle,
    memberColor: (u.memberColor as MeDto['memberColor']) ?? null,
    plazaLock: u.plazaLock as MeDto['plazaLock'],
    effectiveLock: effectiveLockOf(u, clock()),
    kind: u.kind as MeDto['kind'],
    test: u.test,
  });
  app.get('/v1/me', { preHandler: authed }, async (req) => meDto(requireViewer(req).row));
  app.put('/v1/me/plaza-lock', { preHandler: authed }, async (req) => {
    const me = requireViewer(req).row;
    const { lock } = PlazaLockBody.parse(req.body);
    return meDto(await setPlazaLock({ ...wd, db }, me, lock));
  });

  // --- plazas -----------------------------------------------------------------------------------------------------------------
  const PlazaParams = z.object({ userId: Id, planet: z.string() });
  app.get('/v1/plazas', { preHandler: authed }, async (req) => {
    const q = z.object({ planet: z.string(), near: z.literal('me').optional(), limit: Limit.optional() }).parse(req.query);
    assertReleased(q.planet);
    return { planet: q.planet, items: await listPlazas({ ...wd, db }, requireViewer(req).id, q.planet, q.limit ?? 50) };
  });
  app.get('/v1/plazas/:userId/:planet', { preHandler: authed }, async (req, reply) => {
    const p = PlazaParams.parse(req.params);
    assertReleased(p.planet);
    const v = requireViewer(req);
    const { owner, relation } = await loadOwner({ ...wd, db }, v.id, p.userId);
    assertMayEnter({ ...wd, db }, owner, relation);
    const dto = await buildPlaza({ ...wd, db }, owner, p.planet, relation);
    reply.header('etag', `"${dto.version}"`);
    return dto;
  });
  app.get('/v1/plazas/:userId/:planet/works', { preHandler: authed }, async (req) => {
    const p = PlazaParams.parse(req.params);
    assertReleased(p.planet);
    const q = z.object({ ring: z.string().max(64).optional(), cursor: Cursor.optional(), limit: Limit.optional() }).parse(req.query);
    const v = requireViewer(req);
    const { owner, relation } = await loadOwner({ ...wd, db }, v.id, p.userId);
    assertMayEnter({ ...wd, db }, owner, relation);
    let ringWorkIds: string[] | null = null;
    if (q.ring) {
      const row = await getPlazaRow(wd, owner.id, p.planet);
      const ring = row?.rings.find((r) => r.id === q.ring);
      if (!ring) throw new CoreError('NOT_FOUND', 'Ring not found');
      ringWorkIds = ring.workIds;
    }
    return listInside(wd, { ownerId: owner.id, planet: p.planet, self: relation === 'self', ringWorkIds, cursor: Number(q.cursor ?? 0), limit: q.limit ?? 24 });
  });
  app.get('/v1/plazas/:userId/:planet/flying', { preHandler: authed }, async (req) => {
    const p = PlazaParams.parse(req.params);
    assertReleased(p.planet);
    const v = requireViewer(req);
    const { owner, relation } = await loadOwner({ ...wd, db }, v.id, p.userId);
    assertMayEnter({ ...wd, db }, owner, relation);
    return { items: await listFlying(wd, { ownerId: owner.id, planet: p.planet, self: relation === 'self' }) };
  });
  app.patch('/v1/plazas/me/:planet', { preHandler: authed }, async (req, reply) => {
    const planet = z.object({ planet: PlanetIdSchema }).parse(req.params).planet;
    assertReleased(planet);
    const ifMatch = parseIfMatch(req.headers['if-match']);
    const body = PlazaPatchBody.parse(req.body);
    const dto = await patchOwnPlaza({ ...wd, db }, requireViewer(req).row, planet, body, ifMatch);
    reply.header('etag', `"${dto.version}"`);
    return dto;
  });

  // --- works ------------------------------------------------------------------------------------------------------------------
  app.get('/v1/works/:id', { preHandler: authed }, async (req) => {
    const { id } = z.object({ id: Id }).parse(req.params);
    const v = requireViewer(req);
    const w = await getWorkRow(wd, id);
    // private, unposted, taken back, held: the same 404 for everybody but the owner (existence is not revealed)
    const self = !!w && w.ownerId === v.id;
    const kind = w?.kind as WorkKind | undefined;
    if (!w || !kind || !isReleasedPlanet(planetOfKind[kind])) throw new CoreError('NOT_FOUND', 'Work not found');
    if (!self && (!w.postedAt || w.takenBackAt || w.checkState === 'held')) throw new CoreError('NOT_FOUND', 'Work not found');
    if (self && w.takenBackAt) throw new CoreError('NOT_FOUND', 'Work not found');
    if (!self) {
      const { owner, relation } = await loadOwner({ ...wd, db }, v.id, w.ownerId);
      assertMayEnter({ ...wd, db }, owner, relation);
    }
    const [dto] = await toDtos(wd, [w]);
    if (!dto) throw new CoreError('NOT_FOUND', 'Work not found');
    return dto;
  });

  // --- heads ------------------------------------------------------------------------------------------------------------------
  app.get('/v1/users/:id/head', { preHandler: authed }, async (req) => {
    const { id } = z.object({ id: Id }).parse(req.params);
    const v = requireViewer(req);
    const { owner, relation } = await loadOwner({ ...wd, db }, v.id, id);
    assertMayEnter({ ...wd, db }, owner, relation);
    return headOf(db, owner.id, owner.currentHeadVersion, cfg.MEDIA_PUBLIC_BASE);
  });

  return app;
}
