import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import { CoreError } from '../errors';
import { parseMultipartPhoto } from './multipart';
import { assertPhotoConsent, figureOpen, figureStatus, startFigureJob, type FigureDeps } from './service';
import { eq } from 'drizzle-orm';
import { users } from '../db/schema';

declare module 'fastify' {
  interface FastifyInstance {
    /** resolves when every figure job that is running now has finished (tests; the server itself never waits) */
    figureIdle: () => Promise<void>;
  }
}

/**
 * POST /v1/me/profile/face-photo  (bytes: image/jpeg | image/png | image/webp, or multipart/form-data with a `photo` part) -> 202 { status }
 * GET  /v1/me/profile/face-photo  -> 200 { state, jobId, figureUrl, figureThumbUrl, figureVersion, errorCode, remainingToday }
 * The closed gate answers BEFORE the body is read (onRequest), with the same 403 whichever flag is closed, so a photo never reaches a server
 * that is not allowed to have it. The animal (ears) is the one saved in the member's profile; the profile must be a saved adult face profile.
 */
export function registerFigureRoutes(app: FastifyInstance, d: FigureDeps & { authed: (req: FastifyRequest) => Promise<void> }): void {
  const inflight = new Set<Promise<void>>();
  app.decorate('figureIdle', async () => {
    while (inflight.size) await Promise.all([...inflight]);
  });

  // raw bytes and multipart arrive as Buffers (the route's own bodyLimit applies)
  for (const t of ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream', 'multipart/form-data']) {
    app.addContentTypeParser(t, { parseAs: 'buffer' }, (_req, body, done) => done(null, body));
  }

  const gate = async (req: FastifyRequest) => {
    await d.authed(req);
    if (!figureOpen(d.cfg, !!d.generator)) throw new CoreError('FEATURE_DISABLED', 'Face photos are not open yet');
  };

  app.get('/v1/me/profile/face-photo', { onRequest: gate }, async (req) => {
    const v = requireViewer(req);
    const [u] = await d.db.select().from(users).where(eq(users.id, v.id)).limit(1);
    return figureStatus(d, u);
  });

  // the consent is checked BEFORE the body is read: without the current consent nothing is received
  const consentGate = async (req: FastifyRequest) => assertPhotoConsent(d, requireViewer(req).id);
  // stage 6A: the maximum price must be covered BEFORE a photo is received (402 MANA_SHORT; no body is read, nothing is held)
  const manaGate = async (req: FastifyRequest) => {
    if (d.billing?.enabled) await d.billing.assertAffordable(requireViewer(req).id, !!d.headWillRun?.());
  };
  app.post('/v1/me/profile/face-photo', { onRequest: [gate, consentGate, manaGate], bodyLimit: d.cfg.FIGURE_MAX_PHOTO_BYTES + 4096 }, async (req: FastifyRequest, reply: FastifyReply) => {
    const v = requireViewer(req);
    const raw = req.body;
    if (!Buffer.isBuffer(raw)) throw new CoreError('BAD_REQUEST', 'Invalid photo', undefined, { field: 'photo', reason: 'bad_type' });
    const ct = String(req.headers['content-type'] ?? '');
    let r: Awaited<ReturnType<typeof startFigureJob>>;
    try {
      // `bytes` is the same memory as `raw` (raw bytes) or a view into it (multipart): raw must stay intact until the background job is done with it
      const bytes = ct.startsWith('multipart/') ? parseMultipartPhoto(raw, ct) : raw;
      if (!bytes) throw new CoreError('BAD_REQUEST', 'Invalid photo', undefined, { field: 'photo', reason: 'empty' });
      const idem = z.string().min(8).max(100).regex(/^[A-Za-z0-9_.:-]+$/).safeParse(req.headers['idempotency-key']);
      r = await startFigureJob(d, v.id, bytes, { idemKey: idem.success ? idem.data : null });
    } catch (e) {
      raw.fill(0); // refused before any job existed: the whole request buffer (multipart headers included) is gone now
      throw e;
    }
    // a job was started: runJob zero-fills its own photo (a view of raw) in `finally`; the rest of raw (multipart framing) goes right after, never before
    const p = r.done.finally(() => { raw.fill(0); inflight.delete(p); });
    inflight.add(p);
    return reply.status(r.started ? 202 : 200).send(r.status);
  });
}
