import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import { CoreError } from '../errors';
import { robeRepaintOpen, robeStatus, startRobeRepaint, type RobeDeps } from './robeService';

declare module 'fastify' {
  interface FastifyInstance {
    /** resolves when every robe repaint that is running now has finished (tests) */
    robeIdle: () => Promise<void>;
  }
}

/**
 * POST /v1/me/profile/robe-figure { color, style } -> 202 / 200 { state: running | ready, url, color, style }   starts the one-time repaint of the member's figure robe (nothing is awaited by the caller)
 * GET  /v1/me/profile/robe-figure?color=&style=    -> 200 { state: idle | running | ready, url, color, style }
 * Flag-off by default (ROBE_REPAINT_ENABLED + the figure flags); a closed gate answers FEATURE_DISABLED and the web keeps its code recolour.
 */
export function registerRobeRoutes(app: FastifyInstance, d: RobeDeps & { authed: (req: FastifyRequest) => Promise<void> }): void {
  const inflight = new Set<Promise<void>>();
  app.decorate('robeIdle', async () => { while (inflight.size) await Promise.all([...inflight]); });
  const gate = async (req: FastifyRequest) => {
    await d.authed(req);
    if (!robeRepaintOpen(d.cfg, !!d.repainter && !!d.ops)) throw new CoreError('FEATURE_DISABLED', 'Robe repaint is not open yet');
  };
  const Body = z.object({ color: z.string().min(1).max(20), style: z.string().min(1).max(20) });
  app.post('/v1/me/profile/robe-figure', { onRequest: gate }, async (req, reply) => {
    const b = Body.safeParse(req.body);
    if (!b.success) throw new CoreError('BAD_REQUEST', 'Invalid body', undefined, { field: 'body', reason: 'invalid' });
    const r = await startRobeRepaint(d, requireViewer(req).id, b.data.color, b.data.style);
    const p = r.done.finally(() => void inflight.delete(p)); inflight.add(p);
    return reply.status(r.started ? 202 : 200).send(r.status);
  });
  app.get('/v1/me/profile/robe-figure', { onRequest: gate }, async (req) => {
    const q = Body.safeParse(req.query);
    if (!q.success) throw new CoreError('BAD_REQUEST', 'Invalid query', undefined, { field: 'query', reason: 'invalid' });
    return robeStatus(d, requireViewer(req).id, q.data.color, q.data.style);
  });
}
