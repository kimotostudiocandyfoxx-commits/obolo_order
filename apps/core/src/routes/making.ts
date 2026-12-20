import { MakingStartBody, QuoteBody } from '@obolo/core-types';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import { CoreError } from '../errors';
import { completeMaking, failMaking, getJob, jobDto, quoteMaking, startMaking } from '../money/making';
import { idemKey, requireServiceToken, type RouteCtx } from './context';

export function registerMakingRoutes(c: RouteCtx): void {
  const { app, db, clock, money, cfg } = c;
  const Id = z.object({ id: z.guid() });

  app.post('/v1/making/quote', { preHandler: c.authed }, async (req) => {
    const b = QuoteBody.parse(req.body);
    return { model: b.model, units: b.units, priceTenths: quoteMaking(money, b.model, b.units).priceTenths };
  });

  app.post('/v1/making', { preHandler: c.authed }, async (req, reply) => {
    const me = requireViewer(req);
    const b = MakingStartBody.parse(req.body);
    const key = idemKey(req, true)!;
    const { job, replayed } = await startMaking(db, money, { userId: me.id, model: b.model, units: b.units, key, externalRef: b.externalRef, now: clock() });
    return reply.status(replayed ? 200 : 201).send(jobDto(job));
  });

  app.get('/v1/making/:id', { preHandler: c.authed }, async (req) => {
    const { id } = Id.parse(req.params);
    const j = await getJob(db, id);
    if (!j || j.userId !== requireViewer(req).id) throw new CoreError('NOT_FOUND', 'Making job not found');
    return jobDto(j);
  });

  // --- internal: the generator side tells the core how a job ended (shared service token; absent token = no such route) ---------------------
  const Complete = z.object({ actualCostMicroYen: z.number().int().positive().max(1_000_000_000_000).optional() }).default({});
  app.post('/internal/making/:id/complete', async (req) => {
    requireServiceToken(req, cfg);
    const { id } = Id.parse(req.params);
    const b = Complete.parse(req.body ?? {});
    return jobDto(await completeMaking(db, money, { jobId: id, actualCostMicroYen: b.actualCostMicroYen, now: clock() }));
  });
  app.post('/internal/making/:id/fail', async (req) => {
    requireServiceToken(req, cfg);
    const { id } = Id.parse(req.params);
    return jobDto(await failMaking(db, money, { jobId: id, now: clock() }));
  });
}
