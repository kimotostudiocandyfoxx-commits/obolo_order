import { timingSafeEqual, createHash } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { CoreError } from '../errors';
import type { MediaBackend } from '../media/backend';
import type { MoneyConfig } from '../money/context';
import type { WorksDeps } from '../works/service';

/** what a route group needs; app.ts builds it once and hands it to registerMoneyRoutes (kept apart from the M1 routes in app.ts) */
export interface RouteCtx {
  app: FastifyInstance;
  cfg: CoreConfig;
  db: Db;
  clock: () => Date;
  wd: WorksDeps;
  money: MoneyConfig;
  backend: MediaBackend;
  authed: (req: FastifyRequest) => Promise<void>;
  /** stage 6A: the avatar's capped actual-cost billing (null while AVATAR_BILLING_ENABLED is off) */
  billing: import('../money/avatar').AvatarBilling | null;
  /** is the 3D head part of the avatar switched on (its maximum is shown and held with the figure's)? */
  headWillRun: () => boolean;
  /** flagged planets the server has opened (Saturn while SATURN_ENABLED) */
  openPlanets: readonly import('@obolo/core-types').PlanetId[];
}

const KEY_RE = /^[A-Za-z0-9:_.\-]{8,100}$/;
/** the Idempotency-Key header; `required` answers 400 when it is missing */
export function idemKey(req: FastifyRequest, required: boolean): string | undefined {
  const h = req.headers['idempotency-key'];
  if (h === undefined) {
    if (required) throw new CoreError('BAD_REQUEST', 'Idempotency-Key header is required');
    return undefined;
  }
  if (typeof h !== 'string' || !KEY_RE.test(h)) throw new CoreError('BAD_REQUEST', 'Idempotency-Key must be 8-100 characters of letters, digits, : _ . -');
  return h;
}

/** the internal endpoints (generator side) need the shared service token; without a configured token they do not exist */
export function requireServiceToken(req: FastifyRequest, cfg: CoreConfig): void {
  const want = cfg.CORE_SERVICE_TOKEN;
  if (!want) throw new CoreError('NOT_FOUND', 'Not found');
  const got = req.headers['x-service-token'];
  const d = (s: string) => createHash('sha256').update(s).digest();
  if (typeof got !== 'string' || !timingSafeEqual(d(got), d(want))) throw new CoreError('UNAUTHENTICATED', 'Login required');
}
