import { z } from 'zod';

/**
 * Money configuration (merged into the core's environment schema in config.ts). Every value is a placeholder the owner must confirm
 * before real money (apps/core: design/spec/moon-core/M2-NOTES.md lists them). No value here is a secret.
 */
const onOff = z.enum(['on', 'off']);
export const MoneyEnv = z.object({
  /** DECISIONS #14: monthly mana may buy works in the test; `off` restricts purchases to gem mana (legal review) */
  MONTHLY_MANA_BUYS_WORKS: onOff.default('on'),
  /** payment processing fee share of cost, in basis points (card ~3.6%); the 8% basis is fee FIRST, then margin (DECISIONS #7) */
  CARD_FEE_BPS: z.coerce.number().int().min(0).max(5000).default(360),
  /** OBOLO's margin over cost, basis points (8%) */
  MANA_MARGIN_BPS: z.coerce.number().int().min(0).max(5000).default(800),
  /** monthly plan grant in tenths of a mana (88 mana) */
  MONTHLY_MANA_TENTHS: z.coerce.number().int().min(0).max(100_000).default(880),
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
  /** shared secret of the internal making endpoints (complete / fail) called by the generator side; unset = those routes answer 404 */
  CORE_SERVICE_TOKEN: z.string().min(16).max(256).optional(),
});
export type MoneyEnvValues = z.infer<typeof MoneyEnv>;
