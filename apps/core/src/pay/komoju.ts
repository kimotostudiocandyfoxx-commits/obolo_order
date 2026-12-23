import { createHmac, timingSafeEqual } from 'node:crypto';
import { PayError, type PayEvent, type PayEventType, type PayProvider } from './types';

/**
 * KOMOJU (hosted payment page: cards, konbini, PayPay and the other methods switched on in the KOMOJU dashboard). Re-implemented from the old API's
 * documented use (apps/api billing/komoju.service.ts), no old code imported.
 *   POST {base}/sessions        HTTP Basic (secret key as user name, no password): mode payment, amount, currency JPY, return_url, external_order_num, default_locale ja
 *   webhook                     header X-Komoju-Signature = lower-case hex HMAC-SHA256 of the EXACT raw body with the webhook secret
 *   POST {base}/payments/:id/refund   { amount, description }
 * ASSUMPTIONS TO CHECK ONCE AGAINST THE KOMOJU DASHBOARD / SANDBOX before the live key is switched on (docs could not be read from the build machine):
 * event body { id, type, resource: 'event', data: <payment> } with data.id, status, amount, currency, external_order_num, session; the session object has
 * id, session_url, status (pending | completed | cancelled | expired) and payment; refund answers an object with an id; sandbox keys start `sk_test_`.
 */
const TYPES: Record<string, PayEventType> = {
  'payment.captured': 'captured',
  'payment.authorized': 'authorized',
  'payment.expired': 'expired',
  'payment.failed': 'failed',
  'payment.cancelled': 'cancelled',
  'payment.refunded': 'refunded',
};

export interface KomojuOpts {
  secretKey: string;
  webhookSecret: string;
  apiBase?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export class KomojuProvider implements PayProvider {
  readonly name = 'komoju' as const;
  readonly livemode: boolean;
  private readonly base: string;
  private readonly f: typeof fetch;
  constructor(private readonly o: KomojuOpts) {
    this.livemode = o.secretKey.startsWith('sk_live_');
    this.base = (o.apiBase ?? 'https://komoju.com/api/v1').replace(/\/$/, '');
    this.f = o.fetchFn ?? fetch;
  }

  private async api<T>(method: 'GET' | 'POST', path: string, body: unknown, idem?: string): Promise<T> {
    const res = await this.f(`${this.base}${path}`, {
      method,
      headers: { authorization: `Basic ${Buffer.from(`${this.o.secretKey}:`).toString('base64')}`, 'content-type': 'application/json', accept: 'application/json', ...(idem ? { 'idempotency-key': idem } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.o.timeoutMs ?? 15_000),
    }).catch(() => {
      throw new PayError('provider_error', 'The payment service did not answer');
    });
    const text = await res.text();
    if (!res.ok) throw new PayError(res.status >= 500 ? 'provider_error' : 'provider_rejected', `KOMOJU ${res.status}`); // never the key, never the body
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new PayError('provider_error', 'The payment service answered something unreadable');
    }
  }

  async createSession(o: { orderId: string; amountYen: number; description: string; returnUrl: string; email?: string | null; idempotencyKey: string }) {
    const s = await this.api<{ id?: string; session_url?: string }>('POST', '/sessions', {
      mode: 'payment', amount: o.amountYen, currency: 'JPY', default_locale: 'ja', external_order_num: o.orderId, return_url: o.returnUrl,
      ...(o.email ? { email: o.email } : {}), metadata: { orderId: o.orderId, description: o.description },
    }, o.idempotencyKey);
    if (!s.id || !s.session_url) throw new PayError('provider_error', 'The payment service did not return a checkout address');
    return { sessionId: s.id, url: s.session_url };
  }

  verifyAndParse(raw: Buffer, headers: Record<string, string | string[] | undefined>): PayEvent | 'bad_signature' | 'ignored' {
    const sigH = headers['x-komoju-signature'];
    const sig = (Array.isArray(sigH) ? sigH[0] : sigH)?.trim().toLowerCase();
    const want = createHmac('sha256', this.o.webhookSecret).update(raw).digest('hex');
    if (!sig || sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return 'bad_signature';
    let ev: { id?: string; type?: string; data?: { id?: string; amount?: number | string; currency?: string; external_order_num?: string; session?: string; mode?: string; livemode?: boolean } };
    try {
      ev = JSON.parse(raw.toString('utf8'));
    } catch {
      return 'ignored';
    }
    const type = ev.type ? TYPES[ev.type] : undefined;
    if (!type || !ev.id) return 'ignored';
    const p = ev.data ?? {};
    return {
      id: ev.id, type, ...(p.external_order_num ? { orderId: p.external_order_num } : {}), ...(p.session ? { sessionId: p.session } : {}), ...(p.id ? { paymentId: p.id } : {}),
      ...(p.amount !== undefined ? { amountYen: Number(p.amount) } : {}), ...(p.currency ? { currency: p.currency.toUpperCase() } : {}),
      ...(typeof p.livemode === 'boolean' ? { livemode: p.livemode } : p.mode ? { livemode: p.mode === 'live' } : {}),
    };
  }

  async fetchSession(sessionId: string) {
    const s = await this.api<{ status?: string; payment?: { id?: string; status?: string; amount?: number | string; currency?: string } | null }>('GET', `/sessions/${encodeURIComponent(sessionId)}`, undefined).catch(() => null);
    if (!s) return null;
    const st = s.status === 'completed' ? 'completed' : s.status === 'cancelled' ? 'cancelled' : s.status === 'expired' ? 'expired' : 'pending';
    return { status: st, ...(s.payment?.id ? { paymentId: s.payment.id } : {}), ...(s.payment?.status ? { paymentStatus: s.payment.status } : {}), ...(s.payment?.amount !== undefined ? { amountYen: Number(s.payment.amount) } : {}), ...(s.payment?.currency ? { currency: s.payment.currency.toUpperCase() } : {}) } as const;
  }

  async refund(o: { paymentId: string; amountYen: number; idempotencyKey: string; reason: string }) {
    const r = await this.api<{ id?: string }>('POST', `/payments/${encodeURIComponent(o.paymentId)}/refund`, { amount: o.amountYen, description: o.reason.slice(0, 200) }, o.idempotencyKey);
    return { refundId: r.id ?? `refund:${o.paymentId}` };
  }
}
