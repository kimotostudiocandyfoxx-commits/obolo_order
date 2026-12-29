import { randomUUID } from 'node:crypto';
import Fastify, { LogController, type FastifyInstance } from 'fastify';
import { z, ZodError } from 'zod';
import { FriendsOnlyBody, PlazaPatchBody, PlanetIdSchema, effectiveFriendsOnlyOf, type MeDto } from './app-shared';
import { OldApiBridge } from './auth/bridge';
import { authenticate, requireViewer } from './auth/guard';
import type { CoreConfig } from './config';
import { corsPolicy } from './cors';
import type { Db } from './db/db';
import { CoreError } from './errors';
import { headOf } from './heads/service';
import { loggerOptions, REQUEST_ID_RE, userPrefix } from './obs/log';
import { addOshiPerson, listOshiPeople, removeOshiPerson } from './oshi/service';
import { aroundFriends, assertMayEnter, assertReleased, buildPlaza, listPlazas, loadOwner, parseIfMatch, patchOwnPlaza, setFriendsOnly } from './plazas/service';
import { registerChatRoutes } from './chat/routes';
import { registerGlTelemetryRoutes } from './telemetry/gl';
import { registerFriendRoutes } from './friends/routes';
import { registerBluenaRoutes } from './bluena/routes';
import { registerPlacementRoutes } from './placement/routes';
import { registerProfileRoutes } from './profile/routes';
import { registerFigureRoutes } from './figure/routes';
import { registerHead3dRoutes } from './head3d/routes';
import { registerRobeRoutes } from './figure/robeRoutes';
import type { RobeOps, RobeRepainter } from './figure/robeService';
import { FakeHead3dDeriver, FakeHead3dModeller } from './head3d/fake';
import type { Head3dDeriver, Head3dImageOps, Head3dModeller } from './head3d/types';
import { FakeFigureGenerator } from './figure/fake';
import type { FigureGenerator } from './figure/types';
import { registerAuthRoutes } from './auth/routes';
import { registerMemberInviteRoutes } from './auth/memberInviteRoutes';
import { registerAccountRoutes } from './account/routes';
import { registerRecoveryRoutes } from './admin/recovery';
import { registerAdminRoutes } from './admin/routes';
import { ConsoleMailSender, ResendMailSender, type MailSender } from './auth/mail';
import { assertPlanetsAllowed } from './profile/service';
import { getPlazaRow, getWorkRow, listFlying, listInside, toDtos, type WorksDeps } from './works/service';
import { planetOfKind, isPlanetOpen, type WorkKind } from '@obolo/core-types';
import { openPlanetsOf } from './planets/open';
import { UnconfiguredBackend, type MediaBackend } from './media/backend';
import { moneyConfigOf } from './money/context';
import { registerMoneyRoutes } from './routes';
import { registerSaturnRoutes } from './saturn/routes';
import { effectiveJobCaps, makeAvatarBilling } from './money/avatar';
import { registerPayRoutes } from './pay/routes';
import { KomojuProvider } from './pay/komoju';
import type { PayProvider } from './pay/types';
import { head3dOpen } from './head3d/service';

export interface AppDeps {
  cfg: CoreConfig;
  db: Db;
  ping: () => Promise<void>;
  /** the old-API bridge; null in a process that has no OLD_API_URL (test environment with dev auth only) */
  bridge?: OldApiBridge | null;
  /** the clock of the server: tests move it (88 h boundary), production uses the real one */
  clock?: () => Date;
  /** where the JSON log lines go (tests read them; production leaves it out: stdout) */
  logStream?: NodeJS.WritableStream;
  /** the object store (presigned PUT + probe); the fake in tests, R2 later. Without one, uploads answer 503 (M2). */
  mediaBackend?: MediaBackend;
  /** where login mails go; tests pass a MemoryMailSender. Default: the real sender when MAIL_REAL_ENABLED, else the console (test env only). */
  mailSender?: MailSender;
  /** the figure generator (stage 2B). Default: the fake one in a test environment with FIGURE_GENERATOR=fake; the real one is built by main.ts and passed in. */
  figureGenerator?: FigureGenerator | null;
  /** the 3D-head adapters (stage 3B). Default: the fakes in a test environment with HEAD3D_GENERATOR=fake; the real ones are built by main.ts and passed in. */
  head3dModeller?: Head3dModeller | null;
  head3dDeriver?: Head3dDeriver | null;
  head3dOps?: Head3dImageOps | null;
  /** the payment provider (stage 6A). Default: KOMOJU built from the configuration; tests pass the fake. */
  payProvider?: PayProvider | null;
  /** the robe repaint adapters (stage 3B round 4; ROBE_REPAINT_ENABLED, off by default); main.ts builds the real ones, tests pass fakes */
  robeRepainter?: RobeRepainter | null;
  robeOps?: RobeOps | null;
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
  const wd: WorksDeps = { db, mediaBase: cfg.MEDIA_PUBLIC_BASE, clock, testRows: cfg.CORE_ENV === 'test' };
  /** flagged planets that are open (Saturn behind SATURN_ENABLED, default closed) */
  const openPlanets = openPlanetsOf(cfg);

  // n hops = trust the n addresses nearest the server (the socket peer is hop 0); the first address beyond them is the client
  const trustHops = cfg.TRUST_PROXY_HOPS > 0 ? (_addr: string, hop: number) => hop < cfg.TRUST_PROXY_HOPS : false;
  const app = Fastify({
    logger: { ...loggerOptions(cfg), ...(deps.logStream ? { stream: deps.logStream } : {}) },
    logController: new LogController({ disableRequestLogging: true }),
    requestIdLogLabel: 'requestId',
    genReqId: (req) => {
      const h = req.headers['x-request-id'];
      return typeof h === 'string' && REQUEST_ID_RE.test(h) ? h : randomUUID();
    },
    bodyLimit: 64 * 1024,
    // behind Cloud Run the direct peer is Google's front end: trust exactly that many hops so req.ip is the real client (per-address login limit)
    trustProxy: trustHops,
  });

  const cors = corsPolicy(cfg);
  app.addHook('onRequest', async (req, reply) => {
    reply.header('x-request-id', req.id);
    reply.header('cache-control', 'private, no-store');
    // CORS (src/cors.ts): bearer token in a header, no cookies, so no credentials header; an unknown origin gets no CORS header at all
    const origin = req.headers.origin;
    if (origin) {
      reply.header('vary', 'Origin');
      if (cors.allows(origin)) {
        reply.header('access-control-allow-origin', origin);
        reply.header('access-control-expose-headers', 'x-request-id, etag');
        if (req.method === 'OPTIONS') {
          reply.header('access-control-allow-methods', cors.methods);
          reply.header('access-control-allow-headers', cors.headers);
          reply.header('access-control-max-age', '600');
        }
      }
    }
    if (req.method === 'OPTIONS') return reply.status(204).send();
  });
  // one structured line per request: requestId, route, status, ms, a hashed user prefix (never a name or an e-mail).
  // 5xx -> ERROR and slow (>= SLOW_REQUEST_MS) -> WARNING so the alerts in src/obs/alerts.ts are one filter each.
  app.addHook('onResponse', async (req, reply) => {
    const ms = Math.round(reply.elapsedTime);
    const slow = ms >= cfg.SLOW_REQUEST_MS;
    const line = { requestId: req.id, route: req.routeOptions?.url ?? 'unmatched', method: req.method, status: reply.statusCode, ms, slow, user: req.viewer ? userPrefix(req.viewer.id) : null };
    if (reply.statusCode >= 500) req.log.error(line, 'req');
    else if (slow) req.log.warn(line, 'req');
    else req.log.info(line, 'req');
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof CoreError) return reply.status(err.status).send({ code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) });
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
  // /health is the path to use on Cloud Run: Google's front end reserves /healthz on *.run.app and answers 404 itself, so a request to it never
  // reaches the container. /healthz stays for local runs and other hosts. Same answer on both.
  const health = async (req: import('fastify').FastifyRequest, reply: import('fastify').FastifyReply) => {
    const base = { env: cfg.CORE_ENV, test: cfg.CORE_ENV === 'test', devAuth: cfg.devAuth, sha: cfg.GIT_SHA };
    try {
      await deps.ping();
    } catch {
      req.log.error({ requestId: req.id }, 'healthz: database not reachable');
      return reply.status(503).send({ ok: false, db: 'down', ...base });
    }
    return { ok: true, db: 'ok', ...base };
  };
  app.get('/health', health);
  app.get('/healthz', health);
  app.get('/readyz', async () => ({ ok: true }));

  // --- me ---------------------------------------------------------------------------------------------------------------------
  const meDto = (u: import('./auth/users').UserRow): MeDto => ({
    id: u.id,
    displayName: u.displayName,
    handle: u.handle,
    memberColor: (u.memberColor as MeDto['memberColor']) ?? null,
    friendsOnly: u.friendsOnly,
    effectiveFriendsOnly: effectiveFriendsOnlyOf(u, clock()),
    kind: u.kind as MeDto['kind'],
    test: u.test,
  });
  app.get('/v1/me', { preHandler: authed }, async (req) => meDto(requireViewer(req).row));
  app.put('/v1/me/friends-only', { preHandler: authed }, async (req) => {
    const me = requireViewer(req).row;
    const { friendsOnly } = FriendsOnlyBody.parse(req.body);
    return meDto(await setFriendsOnly({ ...wd, db }, me, friendsOnly));
  });

  // elementary-school members are Moon only: the planet (plaza) routes answer AGE_RESTRICTED for them (rule table: core-types TIER_RULES)
  const planetsGate = async (req: import('fastify').FastifyRequest) => assertPlanetsAllowed(requireViewer(req).row, clock());

  // --- plazas -----------------------------------------------------------------------------------------------------------------
  const PlazaParams = z.object({ userId: Id, planet: z.string() });
  app.get('/v1/plazas', { preHandler: [authed, planetsGate] }, async (req) => {
    const q = z.object({ planet: z.string(), near: z.literal('me').optional(), limit: Limit.optional() }).parse(req.query);
    assertReleased(q.planet, openPlanets);
    return { planet: q.planet, items: await listPlazas({ ...wd, db }, requireViewer(req).id, q.planet, q.limit ?? 50) };
  });
  // "around my tree": the viewer's friends and their flying works (friends only; strangers never; see plazas/service.ts aroundFriends)
  app.get('/v1/me/around', { preHandler: [authed, planetsGate] }, async (req) => {
    const q = z.object({ planet: z.string(), limit: Limit.optional() }).parse(req.query);
    assertReleased(q.planet, openPlanets);
    return aroundFriends({ ...wd, db }, requireViewer(req).id, q.planet, q.limit ?? 100);
  });
  // person oshi (migration 0025): follow another member, quietly (SEED-PLAN.md section 9)
  app.get('/v1/me/oshi', { preHandler: [authed, planetsGate] }, async (req) => {
    const q = z.object({ limit: z.coerce.number().int().min(1).max(200).optional(), cursor: z.string().max(8).optional() }).parse(req.query);
    return listOshiPeople({ ...wd, db }, requireViewer(req).id, q);
  });
  app.put('/v1/me/oshi/:userId', { preHandler: [authed, planetsGate] }, async (req) => {
    const p = z.object({ userId: Id }).parse(req.params);
    const v = requireViewer(req);
    return addOshiPerson({ ...wd, db }, { id: v.id, test: v.row.test }, p.userId);
  });
  app.delete('/v1/me/oshi/:userId', { preHandler: [authed, planetsGate] }, async (req, reply) => {
    const p = z.object({ userId: Id }).parse(req.params);
    await removeOshiPerson({ db }, requireViewer(req).id, p.userId);
    return reply.code(204).send();
  });
  app.get('/v1/plazas/:userId/:planet', { preHandler: [authed, planetsGate] }, async (req, reply) => {
    const p = PlazaParams.parse(req.params);
    assertReleased(p.planet, openPlanets);
    const v = requireViewer(req);
    const { owner, relation } = await loadOwner({ ...wd, db }, v.id, p.userId);
    assertMayEnter({ ...wd, db }, owner, relation);
    const dto = await buildPlaza({ ...wd, db }, owner, p.planet, relation);
    reply.header('etag', `"${dto.version}"`);
    return dto;
  });
  app.get('/v1/plazas/:userId/:planet/works', { preHandler: [authed, planetsGate] }, async (req) => {
    const p = PlazaParams.parse(req.params);
    assertReleased(p.planet, openPlanets);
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
  app.get('/v1/plazas/:userId/:planet/flying', { preHandler: [authed, planetsGate] }, async (req) => {
    const p = PlazaParams.parse(req.params);
    assertReleased(p.planet, openPlanets);
    const v = requireViewer(req);
    const { owner, relation } = await loadOwner({ ...wd, db }, v.id, p.userId);
    assertMayEnter({ ...wd, db }, owner, relation);
    return { items: await listFlying(wd, { ownerId: owner.id, planet: p.planet, self: relation === 'self' }) };
  });
  app.patch('/v1/plazas/me/:planet', { preHandler: [authed, planetsGate] }, async (req, reply) => {
    const planet = z.object({ planet: PlanetIdSchema }).parse(req.params).planet;
    assertReleased(planet, openPlanets);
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
    if (!w || !kind || !isPlanetOpen(planetOfKind[kind], openPlanets)) throw new CoreError('NOT_FOUND', 'Work not found');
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

  // --- M2: mana, making, media upload, work create/post (src/routes) ---------------------------------------------------------------
  const money = moneyConfigOf(cfg);
  // stage 6A: capped actual-cost billing of the avatar (AVATAR_BILLING_ENABLED, off by default); the price card and the balance routes use the same object
  const billing = money.avatar.enabled ? makeAvatarBilling({ db, money, clock, log: (l) => app.log.info(l) }) : null;
  const caps = effectiveJobCaps(cfg, money);
  const headWired = !!(deps.head3dModeller !== undefined ? deps.head3dModeller : cfg.HEAD3D_ENABLED && cfg.HEAD3D_GENERATOR === 'fake' && cfg.CORE_ENV === 'test') && !!(deps.head3dDeriver !== undefined ? deps.head3dDeriver : cfg.HEAD3D_ENABLED && cfg.HEAD3D_GENERATOR === 'fake' && cfg.CORE_ENV === 'test');
  const headWillRun = () => head3dOpen(cfg, headWired);
  registerMoneyRoutes({ app, cfg, db, clock, wd, money, backend: deps.mediaBackend ?? new UnconfiguredBackend(), authed, billing, headWillRun, openPlanets });
  registerSaturnRoutes({ app, cfg, db, clock, wd, authed, openPlanets });

  // --- chat (MC): threads, messages, read state, the Moon's friend ring, reports and blocks (src/chat) ------------------------------
  registerChatRoutes(app, { db, clock, mediaBase: cfg.MEDIA_PUBLIC_BASE, authed });

  // --- becoming ダチ: one-time friend code, redeem, remove; what the chat may offer (src/friends; stage 4A) ---------------------------------------
  registerGlTelemetryRoutes(app, { perMinute: cfg.GL_TELEMETRY_PER_MINUTE, globalPerMinute: cfg.GL_TELEMETRY_GLOBAL_PER_MINUTE, clock });
  registerFriendRoutes(app, { db, clock, pepper: cfg.AUTH_PEPPER ?? 'friend-code-dev-pepper', linkBase: cfg.INVITE_LINK_BASE, mediaBase: cfg.MEDIA_PUBLIC_BASE, previewPerMinute: cfg.INVITE_PREVIEW_PER_MINUTE, mediaUpload: !!deps.mediaBackend && !(deps.mediaBackend instanceof UnconfiguredBackend), authed });

  // --- Bluena in the core: collect + folders (src/bluena; COLLECT_CORE_ENABLED, off by default; stage 3A) ------------------------------------------
  registerBluenaRoutes(app, { db, cfg, clock, mediaBase: cfg.MEDIA_PUBLIC_BASE, graceDays: moneyConfigOf(cfg).graceDays, authed });

  // --- placed 3D items on the member's own planet (src/placement; PLACE_CORE_ENABLED, off by default; stage 3A) --------------------------------
  registerPlacementRoutes(app, { db, cfg, clock, authed });

  // --- profile: name, birth year-month, colour, robe style, avatar choice (src/profile; flag-guarded, contract in PROFILE-CONTRACT.md) -----
  registerProfileRoutes(app, { db, cfg, clock, authed });

  // --- face figure: photo -> generation job -> finished figure files (src/figure; flag-guarded, off by default) --------------------------
  const figureGenerator: FigureGenerator | null =
    deps.figureGenerator !== undefined ? deps.figureGenerator : cfg.FACE_FIGURE_ENABLED && cfg.FIGURE_GENERATOR === 'fake' && cfg.CORE_ENV === 'test' ? new FakeFigureGenerator({ delayMs: cfg.FIGURE_FAKE_DELAY_MS, fail: cfg.FIGURE_FAKE_FAIL }) : null;
  // --- the member's own 3D head: made in the background from the finished figure (src/head3d; needs the figure flags + HEAD3D_ENABLED, off by default) ---
  const fakeHeads = cfg.HEAD3D_ENABLED && cfg.HEAD3D_GENERATOR === 'fake' && cfg.CORE_ENV === 'test';
  const backend = deps.mediaBackend ?? new UnconfiguredBackend();
  const head3d = registerHead3dRoutes(app, {
    db, cfg: billing ? { ...cfg, HEAD3D_USER_CAP_YEN: caps.head, AVATAR_USER_CAP_YEN: caps.avatar } : cfg, clock, backend, log: (l) => app.log.info(l), authed, billing,
    modeller: deps.head3dModeller !== undefined ? deps.head3dModeller : fakeHeads ? new FakeHead3dModeller({ delayMs: cfg.HEAD3D_FAKE_DELAY_MS, fail: cfg.HEAD3D_FAKE_FAIL }) : null,
    deriver: deps.head3dDeriver !== undefined ? deps.head3dDeriver : fakeHeads ? new FakeHead3dDeriver() : null,
    ops: deps.head3dOps ?? null,
  });
  registerFigureRoutes(app, { db, cfg: billing ? { ...cfg, FIGURE_USER_CAP_YEN: caps.figure, AVATAR_USER_CAP_YEN: caps.avatar } : cfg, clock, backend, generator: figureGenerator, billing, headWillRun, log: (l) => app.log.info(l), authed, onFigureReady: head3d.startAfterFigure });
  registerRobeRoutes(app, { db, cfg, clock, backend, log: (l) => app.log.info(l), authed, repainter: deps.robeRepainter ?? null, ops: deps.robeOps ?? null });

  // --- core-native login: e-mail one-time code (src/auth/native.ts; AUTH_NATIVE_ENABLED, off by default) ---------------------------------
  const mail: MailSender =
    deps.mailSender ??
    (cfg.MAIL_REAL_ENABLED && cfg.MAIL_API_KEY && cfg.MAIL_FROM
      ? new ResendMailSender({ apiKey: cfg.MAIL_API_KEY, from: cfg.MAIL_FROM })
      : new ConsoleMailSender((l) => app.log.info({ mail: 'console' }, l)));
  registerAuthRoutes(app, { cfg, db, clock, mail, onMailError: (e) => app.log.error({ err: (e as Error).message }, 'login mail failed'), authed });
  registerMemberInviteRoutes(app, { cfg, db, clock, authed });

  // --- payments: the ¥88 mana gem (src/pay; PAY_ENABLED, off by default) ------------------------------------------------------------------------
  if (cfg.PAY_ENABLED) {
    const provider = deps.payProvider ?? (cfg.PAY_PROVIDER === 'komoju' ? new KomojuProvider({ secretKey: cfg.KOMOJU_SECRET_KEY!, webhookSecret: cfg.KOMOJU_WEBHOOK_SECRET!, apiBase: cfg.KOMOJU_API_BASE }) : null);
    if (!provider) throw new Error('PAY_ENABLED needs a payment provider');
    registerPayRoutes(app, { db, cfg, clock, provider, log: (l) => app.log.info(l), authed });
  }

  // --- stage 5C: account lifecycle (sessions, re-confirm, change address, delete figure / account, report a work), lost-address recovery, admin API (src/account, src/admin) ---
  const onMailError = (e: unknown) => app.log.error({ err: (e as Error).message }, 'account mail failed');
  registerAccountRoutes(app, { cfg, db, clock, mail, backend, onMailError, authed });
  registerRecoveryRoutes(app, { cfg, db, clock, mail, onMailError });
  registerAdminRoutes(app, { cfg, db, clock, backend });

  return app;
}
