import { createHmac, randomUUID } from 'node:crypto';
import { PayError, type PayEvent, type PayEventType, type PayProvider } from './types';

/** A provider that lives in memory, for tests of the whole flow (checkout -> webhook -> credit -> refund). Refused when CORE_ENV=real. Its webhook is signed like KOMOJU's. */
export class FakePayProvider implements PayProvider {
  readonly name = 'fake' as const;
  readonly livemode = false;
  readonly sessions = new Map<string, { orderId: string; amountYen: number; status: 'pending' | 'completed' | 'cancelled' | 'expired'; paymentId?: string }>();
  readonly refunds: Array<{ paymentId: string; amountYen: number; key: string }> = [];
  failNext: 'create' | 'refund' | null = null;
  constructor(readonly secret = 'fake-webhook-secret') {}

  async createSession(o: { orderId: string; amountYen: number; idempotencyKey: string }) {
    if (this.failNext === 'create') { this.failNext = null; throw new PayError('provider_error', 'fake outage'); }
    const sessionId = `fs_${randomUUID()}`;
    this.sessions.set(sessionId, { orderId: o.orderId, amountYen: o.amountYen, status: 'pending' });
    return { sessionId, url: `https://pay.fake.test/${sessionId}` };
  }
  /** the body + headers the provider would POST for an event about a session */
  event(sessionId: string, type: PayEventType, o: { id?: string; amountYen?: number; currency?: string } = {}): { raw: Buffer; headers: Record<string, string> } {
    const s = this.sessions.get(sessionId)!;
    if (type === 'captured') { s.status = 'completed'; s.paymentId ??= `fp_${randomUUID()}`; }
    const body = JSON.stringify({ id: o.id ?? `fe_${randomUUID()}`, type: `payment.${type}`, resource: 'event', data: { id: s.paymentId ?? `fp_${sessionId}`, status: type, amount: o.amountYen ?? s.amountYen, currency: o.currency ?? 'JPY', external_order_num: s.orderId, session: sessionId } });
    const raw = Buffer.from(body);
    return { raw, headers: { 'x-komoju-signature': createHmac('sha256', this.secret).update(raw).digest('hex'), 'content-type': 'application/json' } };
  }
  verifyAndParse(raw: Buffer, headers: Record<string, string | string[] | undefined>): PayEvent | 'bad_signature' | 'ignored' {
    const sig = headers['x-komoju-signature'];
    if (sig !== createHmac('sha256', this.secret).update(raw).digest('hex')) return 'bad_signature';
    const ev = JSON.parse(raw.toString('utf8')) as { id: string; type: string; data: { id: string; amount: number; currency: string; external_order_num: string; session: string } };
    const type = ev.type.replace('payment.', '') as PayEventType;
    return { id: ev.id, type, orderId: ev.data.external_order_num, sessionId: ev.data.session, paymentId: ev.data.id, amountYen: ev.data.amount, currency: ev.data.currency };
  }
  async fetchSession(sessionId: string) {
    const s = this.sessions.get(sessionId);
    return s ? { status: s.status, ...(s.paymentId ? { paymentId: s.paymentId, paymentStatus: 'captured' } : {}), amountYen: s.amountYen, currency: 'JPY' } : null;
  }
  async refund(o: { paymentId: string; amountYen: number; idempotencyKey: string }) {
    if (this.failNext === 'refund') { this.failNext = null; throw new PayError('provider_error', 'fake outage'); }
    this.refunds.push({ paymentId: o.paymentId, amountYen: o.amountYen, key: o.idempotencyKey });
    return { refundId: `fr_${o.idempotencyKey}` };
  }
}
