import { KONBINI_MIN_JPY } from '@obolo/shared';
import type Stripe from 'stripe';

/**
 * Client 2026-11-29: the payment methods of a ONE-TIME Stripe Checkout (gems, passes), set in code (config
 * STRIPE_ONE_TIME_METHODS; each method must also be switched on in the Dashboard) so JP bank transfer can be one of
 * them: `customer_balance` with `payment_method_options.customer_balance.bank_transfer.type = 'jp_bank_transfer'`
 * (the session must have a `customer` — the callers always pass one). Konbini is left out below its ¥120 minimum (the
 * ¥88 gem / 1-month pass). Empty or 'dynamic' = the Dashboard's dynamic methods, nothing set. Separated by commas,
 * semicolons or spaces.
 *
 * NOTE: the stripe SDK in use (v23, its pinned API version) no longer has the old static `payment_method_types`; its
 * `allowed_payment_method_types` is the list sent here (a filter on the methods the Dashboard enables). Should bank
 * transfer not appear in Checkout, check Settings → Payment methods → Bank transfers in the Dashboard.
 */
export function oneTimeMethods(list: string, amountJpy: number): Pick<Stripe.Checkout.SessionCreateParams, 'allowed_payment_method_types' | 'payment_method_options'> {
  if (/^\s*(dynamic|none)?\s*$/i.test(list)) return {};
  const types = [...new Set(list.split(/[,;\s]+/).map((t) => t.trim()).filter(Boolean))].filter((t) => t !== 'konbini' || amountJpy >= KONBINI_MIN_JPY);
  if (!types.length) return {};
  const options: Stripe.Checkout.SessionCreateParams.PaymentMethodOptions = {};
  if (types.includes('customer_balance')) options.customer_balance = { funding_type: 'bank_transfer', bank_transfer: { type: 'jp_bank_transfer' } };
  // a konbini slip stays payable 3 days (Stripe's default is 3 as well; written so the copy can say it)
  if (types.includes('konbini')) options.konbini = { expires_after_days: 3 };
  return {
    allowed_payment_method_types: types as Stripe.Checkout.SessionCreateParams.AllowedPaymentMethodType[],
    ...(Object.keys(options).length ? { payment_method_options: options } : {}),
  };
}

/** one-time sessions close after 30 minutes (Stripe's minimum), so an abandoned one stops holding the under-18 cap */
export const oneTimeExpiry = (now = Date.now()) => Math.floor(now / 1000) + 30 * 60 + 30;
