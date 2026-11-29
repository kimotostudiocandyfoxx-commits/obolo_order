import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { apiError } from '../common/errors';
import { AppConfig, CONFIG } from '../config';
import { PayService, type PayItem } from './pay.service';

/**
 * KOMOJU (client 2026-11-29): the second provider for one-time payments (gems, passes) — carrier billing, e-money and
 * the other methods switched on in the KOMOJU dashboard, through KOMOJU's hosted page.
 *
 *   POST {KOMOJU_API_BASE}/sessions (HTTP Basic, the secret key as the user name, no password) with mode 'payment',
 *   amount / currency JPY, return_url, external_order_num (our payments row id), default_locale 'ja', email
 *   → the member goes to `session_url` → back to WEB_ORIGIN/pay/return?p=<payment id>
 *   → the webhook (POST /billing/webhook/komoju, X-Komoju-Signature = hex HMAC-SHA256 of the raw body with
 *     KOMOJU_WEBHOOK_SECRET): payment.captured → granted once (PayService.settle); payment.authorized → awaiting
 *     (konbini etc., paid later); payment.expired / payment.failed / payment.cancelled → never granted;
 *     payment.refunded → marked (the gem's mana taken back as far as it is there).
 *   The return page also asks GET {base}/sessions/:id (sync) in case the webhook is late.
 *
 * ASSUMPTIONS (doc.komoju.com could not be reached from the build machine; written from KOMOJU's documented Sessions
 * API and webhooks — check against the dashboard once): the event body is `{ id, type, resource: 'event', data:
 * <payment> }` with the payment's `id`, `status`, `amount`, `currency`, `external_order_num` and `session`; the session
 * object has `id`, `session_url`, `status` ('pending' | 'completed' | 'cancelled') and `payment` once paid; the
 * signature header is the lower-case hex digest. `payment_types` is not sent: the hosted page offers every method the
 * account has switched on.
 */
@Injectable()
export class KomojuService {
  private readonly log = new Logger('Komoju');

  constructor(
    @Inject(CONFIG) private readonly cfg: AppConfig,
    private readonly pay: PayService,
  ) {}

  /** off (the button hidden) without the secret key */
  get enabled(): boolean {
    return !!this.cfg.KOMOJU_SECRET_KEY;
  }

  private get base() {
    return (this.cfg.KOMOJU_API_BASE ?? 'https://komoju.com/api/v1').replace(/\/$/, '');
  }

  /** a KOMOJU API call (Basic auth: the secret key and an empty password) */
  protected async api<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const auth = Buffer.from(`${this.cfg.KOMOJU_SECRET_KEY}:`).toString('base64');
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: { authorization: `Basic ${auth}`, 'content-type': 'application/json', accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    if (!res.ok) {
      // the message only (never the key)
      let msg = `KOMOJU ${res.status}`;
      try {
        const j = JSON.parse(text) as { error?: { message?: string } };
        if (j.error?.message) msg = j.error.message;
      } catch {
        /* not JSON */
      }
      this.log.warn(`${method} ${path}: ${msg}`);
      throw apiError(HttpStatus.BAD_GATEWAY, 'KOMOJU_ERROR', msg);
    }
    return JSON.parse(text) as T;
  }

  /** a payments row + a KOMOJU session for it; the member is sent to `url` */
  async checkout(u: { id: string; email: string }, item: PayItem): Promise<{ paymentId: string; url: string }> {
    if (!this.enabled) throw apiError(HttpStatus.NOT_FOUND, 'KOMOJU_OFF', 'KOMOJU is not configured');
    const id = randomUUID();
    // the row first (ref filled in below), so the webhook can always find it by external_order_num
    await this.pay.open({ id, userId: u.id, provider: 'komoju', ref: `pending:${id}`, ...item });
    const origin = (this.cfg.WEB_ORIGIN ?? 'https://oboloorder-web.vercel.app').replace(/\/$/, '');
    const session = await this.api<{ id: string; session_url: string }>('POST', '/sessions', {
      mode: 'payment',
      amount: item.amountJpy,
      currency: 'JPY',
      default_locale: 'ja',
      email: u.email,
      external_order_num: id,
      return_url: `${origin}/pay/return?p=${id}`,
      metadata: { userId: u.id, paymentId: id, kind: item.kind, product: item.product },
    });
    await this.pay.setRef(id, session.id);
    return { paymentId: id, url: session.session_url };
  }

  /** the signature check: hex HMAC-SHA256 of the exact raw body, compared in constant time */
  verify(raw: Buffer, signature: string | undefined): boolean {
    const secret = this.cfg.KOMOJU_WEBHOOK_SECRET;
    if (!secret || !signature) return false;
    const want = createHmac('sha256', secret).update(raw).digest('hex');
    const got = signature.trim().toLowerCase();
    return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
  }

  async webhook(raw: Buffer, signature: string | undefined): Promise<{ received: true }> {
    if (!this.enabled || !this.cfg.KOMOJU_WEBHOOK_SECRET) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Webhook not configured');
    if (!this.verify(raw, signature)) throw apiError(HttpStatus.BAD_REQUEST, 'BAD_SIGNATURE', 'Invalid signature');
    let ev: { type?: string; data?: KomojuPayment };
    try {
      ev = JSON.parse(raw.toString('utf8'));
    } catch {
      throw apiError(HttpStatus.BAD_REQUEST, 'VALIDATION', 'Not JSON');
    }
    const p = ev.data ?? {};
    const row = (p.external_order_num ? await this.pay.byId(p.external_order_num) : undefined) ?? (p.session ? await this.pay.byRef('komoju', p.session) : undefined);
    if (!row || row.provider !== 'komoju') {
      this.log.warn(`${ev.type}: no payment for ${p.external_order_num ?? p.session ?? '?'}`);
      return { received: true };
    }
    switch (ev.type) {
      case 'payment.captured':
        if (!amountOk(p, row.amountJpy)) {
          this.log.warn(`captured ${row.id}: amount ${p.amount} ${p.currency} ≠ ${row.amountJpy} JPY — not granted`);
          break;
        }
        await this.pay.settle(row.id);
        break;
      case 'payment.authorized':
        await this.pay.awaiting(row.id);
        break;
      case 'payment.expired':
        await this.pay.fail(row.id, 'expired');
        break;
      case 'payment.failed':
      case 'payment.cancelled':
        await this.pay.fail(row.id, 'failed');
        break;
      case 'payment.refunded':
        await this.pay.refund(row.id);
        break;
    }
    return { received: true };
  }

  /** back on the return page: the session's state, in case the webhook has not come yet */
  async sync(row: { id: string; ref: string; amountJpy: number }): Promise<void> {
    if (!this.enabled || row.ref.startsWith('pending:')) return;
    const s = await this.api<{ status?: string; payment?: KomojuPayment | null }>('GET', `/sessions/${encodeURIComponent(row.ref)}`).catch(() => null);
    const p = s?.payment;
    if (s?.status === 'completed' && p?.status === 'captured' && amountOk(p, row.amountJpy)) await this.pay.settle(row.id);
    else if (p?.status === 'authorized') await this.pay.awaiting(row.id);
    else if (s?.status === 'cancelled' || p?.status === 'expired' || p?.status === 'failed') await this.pay.fail(row.id, p?.status === 'expired' ? 'expired' : 'failed');
  }
}

interface KomojuPayment {
  id?: string;
  status?: string;
  amount?: number | string;
  currency?: string;
  external_order_num?: string;
  session?: string;
}

/** the captured payment is the amount the row asked for, in yen */
function amountOk(p: KomojuPayment, amountJpy: number): boolean {
  return (p.currency ?? 'JPY').toUpperCase() === 'JPY' && Number(p.amount) >= amountJpy;
}
