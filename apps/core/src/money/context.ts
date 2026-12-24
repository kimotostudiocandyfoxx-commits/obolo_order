import type { CoreConfig } from '../config';
import type { PriceRule, StorageRule } from './formulas';
import type { MoneyCtx } from './mana';
import { loadModelCosts, type ModelCost } from './modelCosts';

/** everything the money code needs from the configuration, resolved once */
export interface MoneyConfig {
  test: boolean;
  rule: PriceRule;
  /** the rule jobs are SETTLED with (actual cost x (1 + margin); fee share 0 unless SETTLE_FEE_BPS) */
  settleRule: PriceRule;
  avatar: { enabled: boolean; maxTenths: number; figureMaxTenths: number; headMaxTenths: number; holdMaxMinutes: number; fxYenPerUsd: number };
  inviteGiftTenths: number;
  storage: StorageRule;
  models: Readonly<Record<string, ModelCost>>;
  monthlyBuysWorks: boolean;
  monthlyGrantTenths: number;
  expiryMonths: number;
  graceDays: number;
  maxFileBytes: number;
  totalQuotaBytes: number;
}

export function moneyConfigOf(cfg: CoreConfig): MoneyConfig {
  const rule: PriceRule = { feeBps: cfg.CARD_FEE_BPS, marginBps: cfg.MANA_MARGIN_BPS };
  return {
    test: cfg.CORE_ENV === 'test',
    rule,
    settleRule: { feeBps: cfg.SETTLE_FEE_BPS, marginBps: cfg.MANA_MARGIN_BPS },
    avatar: { enabled: cfg.AVATAR_BILLING_ENABLED, maxTenths: Math.round(cfg.AVATAR_MAX_MANA * 10), figureMaxTenths: Math.round(cfg.AVATAR_FIGURE_MAX_MANA * 10), headMaxTenths: Math.max(0, Math.round(cfg.AVATAR_MAX_MANA * 10) - Math.round(cfg.AVATAR_FIGURE_MAX_MANA * 10)), holdMaxMinutes: cfg.HOLD_MAX_MINUTES, fxYenPerUsd: cfg.FX_YEN_PER_USD },
    inviteGiftTenths: Math.round(cfg.INVITE_GIFT_MANA * 10),
    storage: { manaPerGbTenths: cfg.STORAGE_MANA_PER_GB_TENTHS, minFeeTenths: cfg.MIN_STORAGE_FEE_TENTHS, gbBytes: cfg.STORAGE_GB_BYTES },
    models: loadModelCosts(cfg.MODEL_COSTS_JSON),
    monthlyBuysWorks: cfg.MONTHLY_MANA_BUYS_WORKS === 'on',
    monthlyGrantTenths: cfg.MONTHLY_MANA_TENTHS,
    expiryMonths: cfg.EXPIRY_MONTHS,
    graceDays: cfg.STORAGE_GRACE_DAYS,
    maxFileBytes: cfg.MEDIA_MAX_FILE_BYTES,
    totalQuotaBytes: cfg.USER_TOTAL_QUOTA_BYTES,
  };
}

export const moneyCtx = (m: MoneyConfig, now: Date): MoneyCtx => ({ test: m.test, now, monthlyBuysWorks: m.monthlyBuysWorks, expiryMonths: m.expiryMonths });
