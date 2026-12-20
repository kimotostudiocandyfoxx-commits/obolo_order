/**
 * The money formulas, all in integers (BigInt inside) so a rounding table can be tested to the last tenth.
 * Port of packages/shared manaPrice.ts (whole mana) to tenths: ceil( cost / (1 - fee) x 1.08 x 10 ) / 10 (CORE-DESIGN §5a, DECISIONS #7).
 */
export interface PriceRule {
  /** payment fee share, basis points (360 = 3.6%) */
  feeBps: number;
  /** operator margin, basis points (800 = 8%) */
  marginBps: number;
}
export const DEFAULT_RULE: PriceRule = { feeBps: 360, marginBps: 800 };

const ceilDiv = (a: bigint, b: bigint): bigint => (a + b - 1n) / b;

/** cost is held in micro-yen (1e-6 yen) so that 0.2-yen models are exact integers */
export const yenToMicro = (yen: number): number => Math.round(yen * 1_000_000);

/**
 * Mana tenths a making costs: ceil( costMicro/1e6 / (1 - fee) x (1 + margin) x 10 ). 0 cost -> 0. Always at least one tenth when there is cost.
 * 1 yen -> 12 (1.2 mana); 0.2 yen -> 3 (0.3 mana).
 */
export function makingPriceTenths(costMicroYen: number, rule: PriceRule = DEFAULT_RULE): number {
  if (!Number.isFinite(costMicroYen) || costMicroYen <= 0) return 0;
  if (rule.feeBps >= 10_000) throw new Error('fee must be below 100%');
  const num = BigInt(Math.round(costMicroYen)) * BigInt(10_000 + rule.marginBps) * 10n;
  const den = 1_000_000n * BigInt(10_000 - rule.feeBps);
  return Number(ceilDiv(num, den));
}

export interface StorageRule {
  /** provider cost of one GB-month, micro-yen */
  costMicroYenPerGb: number;
  /** bytes in one billed GB */
  gbBytes: number;
  rule: PriceRule;
}

/** the unit price in mana tenths per GB-month as a decimal, for display only (the fee itself is computed exactly below) */
export function storageUnitTenthsPerGb(s: StorageRule): number {
  return (s.costMicroYenPerGb * (10_000 + s.rule.marginBps) * 10) / (1_000_000 * (10_000 - s.rule.feeBps));
}

/**
 * The fee for `byteDays` (sum over the days of the period of that day's billable bytes) over `days` days, in tenths, rounded UP once on the
 * total: ceil( avgGB x unit ). 0 bytes -> 0. The period's average is byteDays/days.
 */
export function storageFeeTenths(byteDays: number, days: number, s: StorageRule): number {
  if (!(byteDays > 0) || days < 1) return 0;
  const num = BigInt(Math.round(byteDays)) * BigInt(Math.round(s.costMicroYenPerGb)) * BigInt(10_000 + s.rule.marginBps) * 10n;
  const den = BigInt(days) * BigInt(s.gbBytes) * 1_000_000n * BigInt(10_000 - s.rule.feeBps);
  return Number(ceilDiv(num, den));
}

/** YYYY-MM-DD in Japan time (the product's day boundary) */
export function jstDay(at: Date): string {
  return new Date(at.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}
const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const addDays = (d: string, n: number): string => new Date(dayMs(d) + n * 86_400_000).toISOString().slice(0, 10);
/** days in [start, end) as YYYY-MM-DD strings */
export function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; d < end; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * Sum of billable bytes over the days of [start, end): a day without a snapshot carries the previous day's value forward (0 before the first
 * snapshot), so a missed nightly run never makes the fee smaller or larger by itself.
 */
export function byteDaysOf(snapshots: ReadonlyMap<string, number>, start: string, end: string, carryIn = 0): { byteDays: number; days: number } {
  let carry = carryIn;
  let sum = 0;
  const days = daysBetween(start, end);
  for (const d of days) {
    const v = snapshots.get(d);
    if (v !== undefined) carry = v;
    sum += carry;
  }
  return { byteDays: sum, days: days.length };
}
