import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { birthYearOf, isMinorPayer, JOURNEY_PAYMENT, MANA_BALANCE_MAX, ORDER_PASSES, passMana, type PayCheckout, type PayCheckoutBody, type PaymentView, type PayOptions } from '@obolo/shared';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { apiError } from '../common/errors';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { users } from '../db/schema';
import { activeMember } from '../users/tester';
import { BillingService } from './billing.service';
import { KomojuService } from './komoju.service';
import { oneTimeExpiry, oneTimeMethods } from './methods';
import { payItemOf, PayService, type PayItem } from './pay.service';

type UserRow = typeof users.$inferSelect;

/**
 * Client 2026-11-29 (more ways to pay): the one-time checkouts beside the Eclipse subscription — Order passes through
 * Stripe Embedded Checkout (card, PayPay, konbini from ¥120, JP bank transfer), and gems / passes through KOMOJU's
 * hosted page. Demo mode (no Stripe key): a pass is applied at once without a charge, like the demo order.
 */
@Injectable()
export class CheckoutService {
  constructor(
    @Inject(CONFIG) private readonly cfg: AppConfig,
    private readonly db: Database,
    private readonly billing: BillingService,
    private readonly pay: PayService,
    private readonly komoju: KomojuService,
  ) {}

  private async load(userId: string): Promise<UserRow> {
    const [u] = await this.db.write.select().from(users).where(eq(users.id, userId));
    if (!u) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'User not found');
    return u;
  }

  /** who may buy what: gems are for members (as before); a pass from the Eclipse day on, or to extend a membership */
  private allowed(u: UserRow, item: PayItem) {
    if (item.kind === 'gem') {
      if (!activeMember(u)) throw apiError(HttpStatus.FORBIDDEN, 'MEMBERS_ONLY', 'Mana gems are for Obolo Order members');
    } else if (u.journeyDay < JOURNEY_PAYMENT && !activeMember(u)) {
      throw apiError(HttpStatus.CONFLICT, 'NOT_ECLIPSE_DAY', 'Not the Eclipse day yet');
    }
  }

  /** the ceiling counts what the item brings: a gem's mana, a pass's first month (the rest stop at the ceiling) */
  private manaOf(item: PayItem) {
    return item.kind === 'gem' ? item.mana : Math.min(passMana(item), passMana({ months: 1 }));
  }

  get stripeOn(): boolean {
    return this.billing.live;
  }

  async options(userId: string): Promise<PayOptions> {
    const u = await this.load(userId);
    const minor = isMinorPayer(birthYearOf(u.onboardingJson));
    return {
      stripe: this.billing.live,
      komoju: this.komoju.enabled,
      passes: ORDER_PASSES,
      guardianNeeded: minor && !u.payGuardianAt,
      monthLeftJpy: await this.pay.monthLeft(u),
      manaBalance: await this.pay.balance(userId),
      manaMax: MANA_BALANCE_MAX,
    };
  }

  /** POST /billing/passes/:id/checkout — Stripe Embedded Checkout `mode: 'payment'` (demo: applied at once) */
  async passCheckout(userId: string, passId: string): Promise<PayCheckout> {
    const item = payItemOf({ kind: 'pass', id: passId });
    const u = await this.load(userId);
    this.allowed(u, item);
    await this.pay.assertCanPay(userId, item.amountJpy, this.manaOf(item));
    const stripe = this.billing.client;
    if (!stripe) {
      const row = await this.pay.open({ userId, provider: 'demo', ref: `demo:${randomUUID()}`, ...item });
      const done = await this.pay.settle(row.id);
      return { mode: 'demo', paymentId: row.id, result: await this.pay.view(done ?? row) };
    }
    const pk = this.cfg.STRIPE_PUBLISHABLE_KEY;
    if (!pk) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'BILLING_MISCONFIGURED', 'STRIPE_PUBLISHABLE_KEY is not set');
    try {
      const customer = await this.billing.customerFor(stripe, u);
      const metadata = { userId, passId: item.product, months: String(item.months) };
      const session = await stripe.checkout.sessions.create({
        ui_mode: 'embedded_page',
        redirect_on_completion: 'never',
        mode: 'payment',
        customer,
        client_reference_id: userId,
        metadata,
        payment_intent_data: { metadata },
        ...oneTimeMethods(this.cfg.STRIPE_ONE_TIME_METHODS ?? '', item.amountJpy),
        expires_at: oneTimeExpiry(),
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'jpy',
              unit_amount: item.amountJpy,
              product_data: { name: `オーダーパス（${item.months}か月）`, description: `Obolo Order ${item.months}か月分（自動更新なし）・毎月88マナ` },
            },
          },
        ],
        locale: 'ja',
      });
      if (!session.client_secret) throw apiError(HttpStatus.BAD_GATEWAY, 'BILLING_ERROR', 'Checkout has no client secret');
      const row = await this.pay.open({ userId, provider: 'stripe', ref: session.id, ...item });
      return { mode: 'stripe', paymentId: row.id, publishableKey: pk, clientSecret: session.client_secret, sessionId: session.id };
    } catch (e) {
      if (e instanceof Stripe.errors.StripeError) throw apiError(HttpStatus.BAD_GATEWAY, 'STRIPE_ERROR', e.message);
      throw e;
    }
  }

  /** POST /billing/payments/confirm — after a pass's Embedded Checkout completed: paid → granted; async → awaiting */
  async confirm(userId: string, sessionId: string): Promise<PaymentView> {
    const stripe = this.billing.client;
    if (!stripe) throw apiError(HttpStatus.CONFLICT, 'BILLING_DEMO', 'Billing is in demo mode');
    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.retrieve(sessionId);
    } catch (e) {
      if (e instanceof Stripe.errors.StripeError) throw apiError(HttpStatus.BAD_GATEWAY, 'STRIPE_ERROR', e.message);
      throw e;
    }
    if (session.client_reference_id !== userId) throw apiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Not your checkout');
    const row = await this.billing.stripeOnce(session);
    if (!row) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'No such payment');
    return this.pay.view((await this.pay.byId(row.id)) ?? row);
  }

  /** POST /billing/komoju/checkout — a gem or a pass on KOMOJU's hosted page */
  async komojuCheckout(userId: string, body: PayCheckoutBody): Promise<PayCheckout> {
    if (!this.komoju.enabled) throw apiError(HttpStatus.NOT_FOUND, 'KOMOJU_OFF', 'KOMOJU is not configured');
    const item = payItemOf(body);
    const u = await this.load(userId);
    this.allowed(u, item);
    await this.pay.assertCanPay(userId, item.amountJpy, this.manaOf(item));
    const r = await this.komoju.checkout(u, item);
    return { mode: 'komoju', ...r };
  }

  /** GET /billing/payments/:id — the member's own payment (KOMOJU: its session asked once more while not paid) */
  async payment(userId: string, id: string): Promise<PaymentView> {
    let row = await this.pay.byId(id);
    if (!row || row.userId !== userId) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'No such payment');
    if (row.provider === 'komoju' && (row.status === 'open' || row.status === 'awaiting')) {
      await this.komoju.sync(row);
      row = (await this.pay.byId(id)) ?? row;
    }
    return this.pay.view(row);
  }
}
