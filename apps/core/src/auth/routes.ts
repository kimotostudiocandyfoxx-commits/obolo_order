import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CoreError } from '../errors';
import { deviceLabel } from '../account/device';
import { requestCode, revokeSession, verifyCode, type NativeAuthDeps } from './native';

const RequestBody = z.object({ email: z.string().max(320), inviteCode: z.string().max(40).nullable().optional() }).strict();
const VerifyBody = z.object({ email: z.string().max(320), code: z.string().max(12) }).strict();

/** core-native login routes. All answer FEATURE_DISABLED while AUTH_NATIVE_ENABLED is off. */
export function registerAuthRoutes(app: FastifyInstance, d: NativeAuthDeps & { authed: (req: FastifyRequest) => Promise<void> }): void {
  const on = () => {
    if (!d.cfg.AUTH_NATIVE_ENABLED) throw new CoreError('FEATURE_DISABLED', 'Sign-in is not open yet');
  };
  // req.ip is the direct peer unless the server is started behind a trusted proxy (set Fastify trustProxy at deploy time)
  app.post('/v1/auth/code/request', async (req) => {
    on();
    const b = RequestBody.safeParse(req.body);
    if (!b.success) throw new CoreError('BAD_REQUEST', 'Invalid e-mail address', undefined, { field: 'email', reason: 'invalid' });
    return requestCode(d, { email: b.data.email, ip: req.ip || null, inviteCode: b.data.inviteCode });
  });
  app.post('/v1/auth/code/verify', async (req) => {
    on();
    const b = VerifyBody.safeParse(req.body);
    if (!b.success) throw new CoreError('UNAUTHENTICATED', 'Invalid or expired code', undefined, { field: 'code', reason: 'invalid_code' });
    return verifyCode(d, { ...b.data, device: deviceLabel(req.headers['user-agent']) });
  });
  app.post('/v1/auth/logout', { preHandler: d.authed }, async (req) => {
    const h = req.headers.authorization ?? '';
    if (h.startsWith('Bearer ')) await revokeSession(d, h.slice(7).trim());
    return { ok: true };
  });
}
