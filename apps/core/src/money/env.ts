import { z } from 'zod';

/**
 * Money configuration (merged into the core's environment schema in config.ts). Every value is a placeholder the owner must confirm
 * before real money (apps/core: design/spec/moon-core/M2-NOTES.md lists them). No value here is a secret.
 */
const onOff = z.enum(['on', 'off']);
const flag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');
export const MoneyEnv = z.object({
  /** DECISIONS #14: monthly mana may buy works in the test; `off` restricts purchases to gem mana (legal review) */
  MONTHLY_MANA_BUYS_WORKS: onOff.default('on'),
  /** payment processing fee share of cost, in basis points (card ~3.6%); the 8% basis is fee FIRST, then margin (DECISIONS #7) */
  CARD_FEE_BPS: z.coerce.number().int().min(0).max(5000).default(360),
  /** OBOLO's margin over cost, basis points (8%) */
  MANA_MARGIN_BPS: z.coerce.number().int().min(0).max(5000).default(800),
  /** OBSOLETE (owner decision 2026-12-24: the app is free per month, nobody gets a monthly grant). Kept only so the dormant renewal code keeps compiling; the default is 0 = no grant. */
  MONTHLY_MANA_TENTHS: z.coerce.number().int().min(0).max(100_000).default(0),
  /**
   * EXPIRY (owner design 2026-12-24, TO BE CONFIRMED BY THE LAWYER): every credit of mana is a lot that expires EXPIRY_MONTHS after it was issued (never more than 6: the
   * value is clamped by the schema). See money/lots.ts `expiryOf` for the exact rule. MANA_EXPIRY_MAIL_ENABLED is only a flag for a later reminder e-mail (7 days before); nothing sends mail today.
   */
  EXPIRY_MONTHS: z.coerce.number().int().min(1).max(6).default(6),
  MANA_EXPIRY_MAIL_ENABLED: flag,
  /** storage price: mana tenths per GB-month (25 = 2.5 mana, owner decision). PLACEHOLDER: verify against the R2 invoice (reviewed every 3 months) */
  STORAGE_MANA_PER_GB_TENTHS: z.coerce.number().int().min(1).max(1000).default(25),
  /** minimum fee when any storage exists (10 = 1.0 mana per month); 0 bytes costs nothing */
  MIN_STORAGE_FEE_TENTHS: z.coerce.number().int().min(0).max(1000).default(10),
  /** bytes in one billed GB (R2 bills decimal GB). PLACEHOLDER: confirm with the provider's invoice */
  STORAGE_GB_BYTES: z.coerce.number().int().min(1_000_000).default(1_000_000_000),
  /** hidden per-file safety cap (DECISIONS #6); never shown to users */
  MEDIA_MAX_FILE_BYTES: z.coerce.number().int().min(1024).default(200 * 1024 * 1024),
  /** hidden single total cap per user over all kinds (a safety net, not a free quota; storage is billed from the first byte). PLACEHOLDER */
  USER_TOTAL_QUOTA_BYTES: z.coerce.number().int().min(1024).default(50_000_000_000),
  /** days of grace after an unpaid storage bill; recorded only, the core never deletes (DECISIONS #7) */
  STORAGE_GRACE_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  /** model cost table override: JSON {"image.fast":{"unit":"image","costMicroYen":250000}, ...}; default table is in money/modelCosts.ts (placeholders) */
  MODEL_COSTS_JSON: z.string().optional(),
  /**
   * STAGE 6A. Avatar billing (OFF by default): the 2D figure and the 3D head are charged at ACTUAL provider cost x (1 + MANA_MARGIN_BPS), never more than a maximum that the member sees
   * BEFORE the consent card / photo. The maximum is held when the job starts, settled when each part is delivered, and given back for a part that fails.
   * AVATAR_MAX_MANA is the maximum for everything (figure + 3D head); it must stay under INVITE_GIFT_MANA so a new member can always afford it. AVATAR_FIGURE_MAX_MANA is the
   * figure's part of it (the head gets the rest). With billing on, the per-job yen caps are lowered to part / (1 + margin), so a job stops spending when the cost reaches the cap.
   */
  AVATAR_BILLING_ENABLED: flag,
  AVATAR_MAX_MANA: z.coerce.number().min(1).max(88).default(86),
  AVATAR_FIGURE_MAX_MANA: z.coerce.number().min(0.5).max(88).default(10),
  /**
   * OWNER DECISION 2026-12-24 (option A of MANA-6A section 4): jobs are settled at  actual cost / (1 - SETTLE_FEE_BPS/10000) x (1 + MARGIN) = about actual cost x 1.237.
   * 1269 = 1 - (88 - 88/1.1 tax - 88 x 3.6% card fee) / 88 = 12.69%: a fully spent 88-yen gem then earns the 8% margin after ~10% consumption tax and 3.6% card fee.
   * The tax and fee assumptions are TO BE CONFIRMED with the tax accountant / the payment contract. 0 = the old "cost x 1.08" rule.
   */
  SETTLE_FEE_BPS: z.coerce.number().int().min(0).max(5000).default(1269),
  /** yen per USD used to turn a provider's USD cost into yen where the adapter reports USD (recorded with every charge; revisit monthly) */
  FX_YEN_PER_USD: z.coerce.number().min(50).max(500).default(155),
  /** a hold nobody finished (a restarted worker) is given back in full after this many minutes */
  HOLD_MAX_MINUTES: z.coerce.number().int().min(5).max(1440).default(45),
  /** mana a funded invite carries by default (the gem the inviter buys for 88 yen) */
  INVITE_GIFT_MANA: z.coerce.number().min(1).max(10_000).default(88),
  /**
   * PAYMENTS (stage 6A, OFF by default). PAY_ENABLED opens the gem checkout and the webhook. PAY_PROVIDER 'komoju' needs KOMOJU_SECRET_KEY and KOMOJU_WEBHOOK_SECRET (secrets, only in
   * Secret Manager); a `sk_test_` key makes sandbox orders, a `sk_live_` key real ones, and every order records which. 'fake' exists for tests only (refused when CORE_ENV=real).
   * PAY_GEM_YEN is the price of the gem (tax included) and PAY_GEM_MANA what it carries (1 mana = 1 yen of face value). PAY_RETURN_BASE is the web address the provider sends the buyer back to.
   */
  PAY_ENABLED: flag,
  PAY_PROVIDER: z.enum(['komoju', 'fake']).default('komoju'),
  KOMOJU_SECRET_KEY: z.string().min(8).optional(),
  KOMOJU_WEBHOOK_SECRET: z.string().min(8).optional(),
  KOMOJU_API_BASE: z.string().url().default('https://komoju.com/api/v1'),
  PAY_RETURN_BASE: z.string().url().default('https://www.obolo.life'),
  PAY_GEM_YEN: z.coerce.number().int().min(1).max(100_000).default(88),
  PAY_GEM_MANA: z.coerce.number().min(0.1).max(100_000).default(88),
  /** consumption tax rate in basis points (1000 = 10%); the price is tax-inclusive */
  TAX_RATE_BPS: z.coerce.number().int().min(0).max(3000).default(1000),
  /** the qualified-invoice registration number (T + 13 digits) and the seller name printed on receipts; without the number a receipt is NOT a qualified invoice */
  INVOICE_REGISTRATION_NO: z.string().regex(/^T\d{13}$/).optional(),
  INVOICE_SELLER_NAME: z.string().max(100).default('OBOLO'),
  /** shared secret of the internal making endpoints (complete / fail) called by the generator side; unset = those routes answer 404 */
  CORE_SERVICE_TOKEN: z.string().min(16).max(256).optional(),
});
export type MoneyEnvValues = z.infer<typeof MoneyEnv>;
