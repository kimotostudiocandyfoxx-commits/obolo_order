import { MediaRegisterBody } from '@obolo/core-types';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import { completeMedia, registerMedia } from '../media/service';
import type { RouteCtx } from './context';

export function registerMediaRoutes(c: RouteCtx): void {
  const { app, db, clock, money, backend } = c;
  app.post('/v1/media', { preHandler: c.authed }, async (req, reply) => {
    const me = requireViewer(req);
    const b = MediaRegisterBody.parse(req.body);
    const r = await registerMedia(db, money, backend, { userId: me.id, ...b, now: clock() });
    return reply.status(r.existing ? 200 : 201).send(r);
  });
  app.post('/v1/media/:id/complete', { preHandler: c.authed }, async (req) => {
    const { id } = z.object({ id: z.guid() }).parse(req.params);
    const m = await completeMedia(db, money, backend, { userId: requireViewer(req).id, mediaId: id, now: clock() });
    return { mediaId: m.id, state: m.state, bytes: m.bytes, kind: m.kind, meta: m.meta };
  });
}
