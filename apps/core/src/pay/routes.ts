import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import { CoreError } from '../errors';
import { createGemOrder, applyPayEvent, orderDto, orderOf, ordersOf, receiptOf, refundOrder, syncOrder, type PayDeps } from './service';
import { idemKey, requireServiceToken } from '../routes/context';
import type { CoreConfig } from '../config';

/**
 * POST /v1/me/gems/checkout {kind: 'invite_gem' | 'topup_gem'}  Idempotency-Key required  -> 201 {order}  (order.checkoutUrl = where to send the buyer)
 * GET  /v1/me/orders, GET /v1/me/orders/:id (?sync=1 asks the provider: the return page), GET /v1/me/orders/:id/receipt
 * POST /v1/pay/webhook  the provider's signed webhook (no login; the signature IS the login)
 * POST /internal/orders/:id/refund  (service token; the admin API / operator calls it)
 * Everything answers FEATURE_DISABLED while PAY_ENABLED is off.
 */
export function registerPayRoutes(app: FastifyInstance, d: PayDeps & { cfg: PayDeps['cfg'] & Pick<CoreConfig, 'CORE_SERVICE_TOKEN'>; authed: (req: FastifyRequest) => Promise<void> }): void {
  const on = () => {
    if (!d.cfg.PAY_ENABLED) throw new CoreError('FEATURE_DISABLED', 'Payments are not open yet');
  };
  const Checkout = z.object({ kind: z.enum(['invite_gem', 'topup_gem']) }).strict();
  app.post('/v1/me/gems/checkout', { preHandler: d.authed }, async (req, reply) => {
    on();
    const me = requireViewer(req);
    const b = Checkout.parse(req.body);
    const { order, replayed } = await createGemOrder(d, me.id, { kind: b.kind, idemKey: idemKey(req, true)! });
    return reply.status(replayed ? 200 : 201).send({ order: orderDto(d, order) });
  });
  app.get('/v1/me/orders', { preHandler: d.authed }, async (req) => {
    on();
    return { items: (await ordersOf(d, requireViewer(req).id)).map((o) => orderDto(d, o)) };
  });
  app.get('/v1/me/orders/:id', { preHandler: d.authed }, async (req) => {
    on();
    const { id } = z.object({ id: z.string().max(40) }).parse(req.params);
    let o = await orderOf(d, requireViewer(req).id, id);
    if ((req.query as { sync?: string }).sync === '1') o = await syncOrder(d, o);
    return { order: orderDto(d, o) };
  });
  app.get('/v1/me/orders/:id/receipt', { preHandler: d.authed }, async (req) => {
    on();
    const { id } = z.object({ id: z.string().max(40) }).parse(req.params);
    return receiptOf(d, await orderOf(d, requireViewer(req).id, id));
  });

  // the webhook needs the EXACT raw bytes (the signature covers them): its own scope with a buffer parser
  void app.register(async (inst) => {
    inst.addContentTypeParser('application/json', { parseAs: 'buffer', bodyLimit: 256 * 1024 }, (_r, body, done) => done(null, body));
    inst.post('/v1/pay/webhook', async (req, reply) => {
      on();
      const raw = req.body;
      if (!Buffer.isBuffer(raw)) throw new CoreError('BAD_REQUEST', 'Bad request');
      const ev = d.provider.verifyAndParse(raw, req.headers);
      if (ev === 'bad_signature') return reply.status(400).send({ code: 'BAD_REQUEST', message: 'Invalid signature' });
      if (ev === 'ignored') return { received: true };
      const outcome = await applyPayEvent(d, ev);
      d.log?.({ msg: 'pay webhook', type: ev.type, outcome });
      return { received: true };
    });
    inst.post('/internal/orders/:id/refund', async (req) => {
      requireServiceToken(req, d.cfg as unknown as CoreConfig);
      const { id } = z.object({ id: z.string().max(40) }).parse(req.params);
      const b = z.object({ reason: z.string().min(1).max(200), allowUsed: z.boolean().optional() }).strict().parse(typeof req.body === 'string' || Buffer.isBuffer(req.body) ? JSON.parse(req.body.toString()) : req.body ?? {});
      const r = await refundOrder(d, id, b);
      return { order: orderDto(d, r.order), clawedBackTenths: r.clawedBackTenths, inviteVoided: r.inviteVoided };
    });
  });
}
