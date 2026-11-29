import { Body, Controller, Get, Headers, HttpCode, Inject, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ConfirmOrderBody, OrderNoticeToldBody, PayCheckoutBody } from '@obolo/shared';
import type { Request } from 'express';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { UsersService } from '../users/users.service';
import { CheckoutService } from './checkout.service';
import { KomojuService } from './komoju.service';
import { OrderPassService } from './order-pass.service';
import { PayService } from './pay.service';

/** Client 2026-11-29: more ways to pay — Order passes, KOMOJU, the under-18 guardian check (see CheckoutService). */
@Controller('billing')
export class PayController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly komoju: KomojuService,
    private readonly pay: PayService,
    private readonly passes: OrderPassService,
    private readonly users: UsersService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  /** public: which providers are on (the 特定商取引法に基づく表記 lists KOMOJU's methods only when it is) */
  @Get('providers')
  providers() {
    return { stripe: this.checkout.stripeOn, komoju: this.komoju.enabled };
  }

  /** what the pay screens may offer: providers, passes, the under-18 state, the ceiling */
  @Get('options')
  @UseGuards(AuthGuard)
  options(@UserId() userId: string) {
    return this.checkout.options(userId);
  }

  /** an Order pass through Stripe Embedded Checkout (`mode: 'payment'`); demo mode applies it at once */
  @Post('passes/:id/checkout')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async passCheckout(@UserId() userId: string, @Param('id') id: string) {
    await rateLimit(this.kv, `pass:${userId}`, 10, 600);
    return this.checkout.passCheckout(userId, id);
  }

  /** after a pass's Embedded Checkout completed */
  @Post('payments/confirm')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async confirm(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `payconfirm:${userId}`, 60, 600);
    return this.checkout.confirm(userId, parseBody(ConfirmOrderBody, body).sessionId);
  }

  /** a gem or a pass on KOMOJU's hosted page → { mode: 'komoju', url } */
  @Post('komoju/checkout')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async komojuCheckout(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `komoju:${userId}`, 10, 600);
    return this.checkout.komojuCheckout(userId, parseBody(PayCheckoutBody, body));
  }

  /** one payment's state (the return page from KOMOJU polls it) */
  @Get('payments/:id')
  @UseGuards(AuthGuard)
  async payment(@UserId() userId: string, @Param('id') id: string) {
    await rateLimit(this.kv, `payment:${userId}`, 120, 600);
    return this.checkout.payment(userId, id);
  }

  /** under 18: 「保護者の人の同意を得ています」, once */
  @Post('guardian')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async guardian(@UserId() userId: string) {
    await this.pay.guardian(userId);
    return this.users.getMe(userId);
  }

  /** {bati} said 「そろそろ、オーダーの期限だよ」 */
  @Post('order-notice/told')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async told(@UserId() userId: string, @Body() body: unknown) {
    await this.passes.told(userId, parseBody(OrderNoticeToldBody, body).what);
    return { ok: true };
  }

  /** KOMOJU's webhook (raw body: main.ts parses /billing/webhook/* raw) */
  @Post('webhook/komoju')
  @HttpCode(200)
  webhook(@Req() req: Request, @Headers('x-komoju-signature') sig?: string) {
    return this.komoju.webhook(Buffer.isBuffer(req.body) ? req.body : Buffer.from(''), sig);
  }
}
