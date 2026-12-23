import type { FastifyInstance, FastifyRequest } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import { users } from '../db/schema';
import { CoreError } from '../errors';
import { head3dOpen, head3dStatus, startHead3dJob, type Head3dDeps } from './service';

declare module 'fastify' {
  interface FastifyInstance {
    /** resolves when every 3D-head job that is running now has finished (tests; the server itself never waits) */
    head3dIdle: () => Promise<void>;
  }
}

/**
 * GET  /v1/me/profile/head3d -> 200 { state, jobId, head3d, errorCode, remainingToday }   (state idle | queued | running | ready | failed)
 * POST /v1/me/profile/head3d -> 202 { ... }   starts (or retries after a failure) the background job from the member's stored figure. No body, no photo.
 * The head is normally started by the figure job itself when the figure is ready (see `startAfterFigure`); the POST is the explicit retry.
 */
export function registerHead3dRoutes(app: FastifyInstance, d: Head3dDeps & { authed: (req: FastifyRequest) => Promise<void> }): { startAfterFigure: (userId: string, figure: Buffer) => void } {
  const inflight = new Set<Promise<void>>();
  app.decorate('head3dIdle', async () => {
    while (inflight.size) await Promise.all([...inflight]);
  });
  const track = (done: Promise<void>) => {
    const p = done.finally(() => void inflight.delete(p));
    inflight.add(p);
  };
  const gate = async (req: FastifyRequest) => {
    await d.authed(req);
    if (!head3dOpen(d.cfg, !!d.modeller && !!d.deriver)) throw new CoreError('FEATURE_DISABLED', 'Head generation is not open yet');
  };
  app.get('/v1/me/profile/head3d', { onRequest: gate }, async (req) => {
    const v = requireViewer(req);
    const [u] = await d.db.select().from(users).where(eq(users.id, v.id)).limit(1);
    return head3dStatus(d, u);
  });
  app.post('/v1/me/profile/head3d', { onRequest: gate }, async (req, reply) => {
    const v = requireViewer(req);
    const idem = z.string().min(8).max(100).regex(/^[A-Za-z0-9_.:-]+$/).safeParse(req.headers['idempotency-key']);
    const r = await startHead3dJob(d, v.id, { idemKey: idem.success ? idem.data : null });
    track(r.done);
    return reply.status(r.started ? 202 : 200).send(r.status);
  });
  return {
    /** called by the figure job when a figure is ready: errors (closed gate, daily limit, cap, a job already running) are swallowed and logged: the figure stays */
    startAfterFigure: (userId, figure) => {
      if (!head3dOpen(d.cfg, !!d.modeller && !!d.deriver)) { void d.billing?.finishHead(userId, { delivered: false, costYen: 0 }); return; }
      void startHead3dJob(d, userId, { figure: Buffer.from(figure) })
        .then((r) => track(r.done))
        .catch(async (e) => {
          d.log?.({ msg: 'head3d not started', code: (e as CoreError).code ?? 'error' });
          await d.billing?.finishHead(userId, { delivered: false, costYen: 0 }); // the head never started: its held maximum goes back in full
        });
    },
  };
}
