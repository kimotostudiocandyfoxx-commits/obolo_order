import { eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { users } from '../db/schema';
import { CoreError } from '../errors';
import type { OldApiBridge } from './bridge';
import { sessionUser } from './native';
import { touchSeen, upsertFromOld, type UserRow } from './users';

export interface Viewer {
  id: string;
  row: UserRow;
}
declare module 'fastify' {
  interface FastifyRequest {
    viewer?: Viewer;
  }
}

const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/; // the same shape the old AuthGuard accepts
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AuthDeps {
  cfg: Pick<CoreConfig, 'devAuth' | 'CORE_ENV' | 'AUTH_NATIVE_ENABLED'>;
  db: Db;
  bridge: OldApiBridge | null;
  clock: () => Date;
}

/** resolves the caller of a request: the old login's token (bridge), or, in the test environment with CORE_DEV_AUTH=on only, `x-dev-user` */
export async function authenticate(req: FastifyRequest, d: AuthDeps): Promise<Viewer> {
  const now = d.clock();
  const devUser = d.cfg.devAuth ? req.headers['x-dev-user'] : undefined;
  let row: UserRow | undefined;
  if (typeof devUser === 'string' && devUser) {
    if (!UUID_RE.test(devUser)) throw new CoreError('UNAUTHENTICATED', 'Login required');
    [row] = await d.db.select().from(users).where(eq(users.id, devUser.toLowerCase())).limit(1);
    if (!row) throw new CoreError('UNAUTHENTICATED', 'Login required');
  } else {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!TOKEN_RE.test(token)) throw new CoreError('UNAUTHENTICATED', 'Login required');
    // core's own session first; a token it does not know falls through to the old login bridge (when one is configured)
    const own = d.cfg.AUTH_NATIVE_ENABLED ? await sessionUser(d, token) : null;
    if (own) row = own;
    else {
      if (!d.bridge) {
        if (d.cfg.AUTH_NATIVE_ENABLED) throw new CoreError('UNAUTHENTICATED', 'Login required');
        throw new CoreError('UPSTREAM_UNAVAILABLE', 'Login service is not configured');
      }
      const who = await d.bridge.whoAmI(token, req.id);
      row = await upsertFromOld(d.db, who, now);
    }
  }
  if (row.status === 'suspended') throw new CoreError('ACCOUNT_SUSPENDED', 'This account is suspended');
  if (row.status !== 'active') throw new CoreError('ACCOUNT_DELETED', 'This account was deleted');
  await touchSeen(d.db, row.id, now);
  return { id: row.id, row };
}

export function requireViewer(req: FastifyRequest): Viewer {
  if (!req.viewer) throw new CoreError('UNAUTHENTICATED', 'Login required');
  return req.viewer;
}
