import type { CoreConfig } from '../config';
import { yenToMicro, type PriceRule, type StorageRule } from './formulas';
import type { MoneyCtx } from './mana';
import { loadModelCosts, type ModelCost } from './modelCosts';

/** everything the money code needs from the configuration, resolved once */
export interface MoneyConfig {
  test: boolean;
  rule: PriceRule;
  storage: StorageRule;
  models: Readonly<Record<string, ModelCost>>;
  monthlyBuysWorks: boolean;
  monthlyGrantTenths: number;
  graceDays: number;
  maxFileBytes: number;
  totalQuotaBytes: number;
}

export function moneyConfigOf(cfg: CoreConfig): MoneyConfig {
  const rule: PriceRule = { feeBps: cfg.CARD_FEE_BPS, marginBps: cfg.MANA_MARGIN_BPS };
  return {
    test: cfg.CORE_ENV === 'test',
    rule,
    storage: { costMicroYenPerGb: yenToMicro(cfg.STORAGE_USD_PER_GB_MONTH * cfg.USD_JPY), gbBytes: cfg.STORAGE_GB_BYTES, rule },
    models: loadModelCosts(cfg.MODEL_COSTS_JSON),
    monthlyBuysWorks: cfg.MONTHLY_MANA_BUYS_WORKS === 'on',
    monthlyGrantTenths: cfg.MONTHLY_MANA_TENTHS,
    graceDays: cfg.STORAGE_GRACE_DAYS,
    maxFileBytes: cfg.MEDIA_MAX_FILE_BYTES,
    totalQuotaBytes: cfg.USER_TOTAL_QUOTA_BYTES,
  };
}

export const moneyCtx = (m: MoneyConfig, now: Date): MoneyCtx => ({ test: m.test, now, monthlyBuysWorks: m.monthlyBuysWorks });
