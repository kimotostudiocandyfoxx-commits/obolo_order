import { and, eq, inArray, lt } from 'drizzle-orm';
import type { Bucket } from '@obolo/core-types';
import { manaCharges, manaHolds } from '../db/schema-money';
import { CoreError } from '../errors';
import { uuidv7 } from '../ids';
import { makingPriceTenths, type PriceRule } from './formulas';
import { HOLD_ACCT, SPEND_ORDER, assertAmount, bucketAcct, monthsOf, type Taken } from './mana';
import { createLot, returnToLots, spendableLots, splitFromLots, takeFromLots, type LotTake } from './lots';
import { lockUserMoney, platformAcct, postTx, type PostResult, type Q } from './ledger';
import type { MoneyCtx } from './mana';

/**
 * Holds and settlement (stage 6A; the mechanism behind the avatar charge and, later, Bati talk / make charged at ACTUAL provider cost x 1.08).
 *
 *   placeHold   reserves up to `maxTenths` from the buckets (SPEND_ORDER) into the platform hold account. All or nothing: MANA_SHORT, nothing written.
 *               The member can never be charged more than the maximum shown before the job started, and can never go negative.
 *   settleHold  the job ended: charged = min(price(actual cost), max) goes to the sink; the rest of the hold goes back to the buckets it came from.
 *   releaseHold the job failed or delivered nothing: the whole hold goes back; the provider cost, if any, is recorded as absorbed by the operator.
 *
 * Every call is idempotent on its key (a retry, a replayed webhook or a restarted worker never double-charges). One `mana_charges` row per
 * finished hold records cost in micro-yen (and USD + FX when known), the rule, the uncapped price, the charge and what the operator absorbed.
 * Amounts are integer tenths of a mana; costs are integer micro-yen (1e-6 yen), so cheap calls (0.04 yen of chat) are exact.
 */
export type HoldRow = typeof manaHolds.$inferSelect;
const SINK = platformAcct('platform_mana_sink');
const accountsOf = (userId: string) => [...SPEND_ORDER.map((b) => bucketAcct(userId, b)), HOLD_ACCT, SINK];
const sum = (t: Taken): number => t.operator + t.monthly + t.gift + t.gem;

export async function getHold(q: Q, id: string): Promise<HoldRow | undefined> {
  const [h] = await q.select().from(manaHolds).where(eq(manaHolds.id, id)).limit(1);
  return h;
}
export async function findHold(q: Q, userId: string, holdKey: string): Promise<HoldRow | undefined> {
  const [h] = await q.select().from(manaHolds).where(and(eq(manaHolds.userId, userId), eq(manaHolds.holdKey, holdKey))).limit(1);
  return h;
}
export async function openHolds(q: Q, userId: string, purpose?: string): Promise<HoldRow[]> {
  const rows = await q.select().from(manaHolds).where(and(eq(manaHolds.userId, userId), eq(manaHolds.state, 'held')));
  return purpose ? rows.filter((r) => r.purpose === purpose) : rows;
}
export async function heldTotal(q: Q, userId: string): Promise<number> {
  return (await openHolds(q, userId)).reduce((a, h) => a + h.maxTenths, 0);
}

export async function placeHold(q: Q, c: MoneyCtx, o: { userId: string; purpose: string; holdKey: string; maxTenths: number; refType?: string; refId?: string }): Promise<{ hold: HoldRow; replayed: boolean }> {
  assertAmount(o.maxTenths);
  return q.transaction(async (tx) => {
    await lockUserMoney(tx, o.userId, c.test, c.now);
    const again = await findHold(tx, o.userId, o.holdKey);
    if (again) {
      if (again.maxTenths !== o.maxTenths || again.purpose !== o.purpose) throw new CoreError('IDEMPOTENCY_CONFLICT', 'This hold key was used for a different hold');
      return { hold: again, replayed: true };
    }
    // the hold takes from the unexpired lots, earliest expiry first (expired lots are never touched)
    const s = splitFromLots(await spendableLots(tx, o.userId, c.now), o.maxTenths);
    if (s.short > 0) throw new CoreError('MANA_SHORT', 'Not enough mana');
    const taken: Taken = { ...s.perBucket };
    await postTx(tx, {
      key: `hold:${o.userId}:${o.holdKey}`,
      fingerprint: `hold:${o.userId}:${o.purpose}:${o.maxTenths}`,
      reason: 'hold',
      userId: o.userId,
      refType: o.refType ?? 'hold',
      refId: o.refId ?? o.holdKey,
      meta: { purpose: o.purpose, max: o.maxTenths },
      test: c.test,
      now: c.now,
      accounts: accountsOf(o.userId),
      plan: () => [...SPEND_ORDER.map((b) => ({ account: bucketAcct(o.userId, b), delta: -s.perBucket[b] })), { account: HOLD_ACCT, delta: o.maxTenths }],
    });
    await takeFromLots(tx, s.perLot);
    const [hold] = await tx
      .insert(manaHolds)
      .values({ id: uuidv7(c.now.getTime()), userId: o.userId, purpose: o.purpose, holdKey: o.holdKey, refType: o.refType ?? null, refId: o.refId ?? null, maxTenths: o.maxTenths, taken, takenLots: s.perLot, test: c.test, createdAt: c.now })
      .returning();
    return { hold, replayed: false };
  });
}

export interface FinishInput {
  holdId: string;
  /** what the provider charged the operator for this job, micro-yen (all attempts, checks and re-rolls) */
  costMicroYen: number;
  provider?: string;
  /** provider cost in micro-USD and the FX used, when the adapter knows them (recorded for the margin audit) */
  usdMicro?: number;
  fxYenPerUsd?: number;
  detail?: Record<string, unknown>;
  /** false = nothing was delivered: the whole hold goes back (the cost is the operator's) */
  delivered: boolean;
  rule: PriceRule;
  reason?: string;
}
export interface FinishResult {
  hold: HoldRow;
  chargedTenths: number;
  uncappedTenths: number;
  capped: boolean;
  absorbedMicroYen: number;
  replayed: boolean;
}

/** how much of `charged` each bucket pays (SPEND_ORDER first); the rest of what each gave comes back */
export function splitCharge(taken: Taken, charged: number): { pay: Taken; back: Taken } {
  const pay: Taken = { operator: 0, monthly: 0, gift: 0, gem: 0 };
  const back: Taken = { operator: 0, monthly: 0, gift: 0, gem: 0 };
  let left = charged;
  for (const b of SPEND_ORDER) {
    const p = Math.min(taken[b], left);
    pay[b] = p;
    back[b] = taken[b] - p;
    left -= p;
  }
  return { pay, back };
}

export async function finishHold(q: Q, c: MoneyCtx, o: FinishInput): Promise<FinishResult> {
  if (!Number.isFinite(o.costMicroYen) || o.costMicroYen < 0) throw new CoreError('BAD_REQUEST', 'Cost must be zero or more');
  return q.transaction(async (tx) => {
    const [h0] = await tx.select({ userId: manaHolds.userId }).from(manaHolds).where(eq(manaHolds.id, o.holdId)).limit(1);
    if (!h0) throw new CoreError('NOT_FOUND', 'Hold not found');
    await lockUserMoney(tx, h0.userId, c.test, c.now);
    const [h] = await tx.select().from(manaHolds).where(eq(manaHolds.id, o.holdId)).for('update').limit(1);
    if (!h) throw new CoreError('NOT_FOUND', 'Hold not found');
    if (h.state !== 'held') {
      const [ch] = await tx.select().from(manaCharges).where(eq(manaCharges.holdId, h.id)).limit(1);
      return { hold: h, chargedTenths: ch?.chargedTenths ?? 0, uncappedTenths: ch?.uncappedTenths ?? 0, capped: ch?.capped ?? false, absorbedMicroYen: ch?.absorbedMicroYen ?? 0, replayed: true };
    }
    const cost = Math.round(o.costMicroYen);
    const uncapped = o.delivered ? makingPriceTenths(cost, o.rule) : 0;
    const charged = Math.min(uncapped, h.maxTenths);
    const capped = uncapped > h.maxTenths;
    // the operator pays what the cap did not cover: the cost of the part above the cap, or all of it when nothing was delivered
    const chargedCostMicro = o.delivered ? (capped ? Math.floor((h.maxTenths * 1_000_000 * 10_000) / (10 * (10_000 + o.rule.marginBps)) * (1 - o.rule.feeBps / 10_000)) : cost) : 0;
    const absorbed = Math.max(0, cost - chargedCostMicro);
    const taken = h.taken as Taken;
    // the charge comes out of the lots the hold took from, earliest expiry first; what is not charged goes back to the SAME lots (original expiry)
    const lotsTaken = (h.takenLots ?? []) as LotTake[];
    const lotBack: { id: string; t: number }[] = [];
    const back: Taken = { operator: 0, monthly: 0, gift: 0, gem: 0 };
    let toPay = charged;
    for (const x of lotsTaken) {
      const p = Math.min(x.t, toPay);
      toPay -= p;
      lotBack.push({ id: x.id, t: x.t - p });
      back[x.bucket as keyof Taken] += x.t - p;
    }
    // a hold made before lots existed has no lot record: its rest goes back by bucket (below)
    if (lotsTaken.length === 0) Object.assign(back, splitCharge(taken, charged).back);
    const total = sum(taken);
    const r: PostResult = await postTx(tx, {
      key: `finish:${h.id}`,
      fingerprint: `finish:${h.id}:${charged}`,
      reason: charged > 0 ? 'settle' : 'hold_release',
      userId: h.userId,
      refType: 'mana_hold',
      refId: h.id,
      meta: { purpose: h.purpose, charged, max: h.maxTenths, capped, holdId: h.id },
      test: c.test,
      now: c.now,
      accounts: accountsOf(h.userId),
      plan: () => [
        { account: HOLD_ACCT, delta: -total },
        ...(charged > 0 ? [{ account: SINK, delta: charged }] : []),
        ...SPEND_ORDER.filter((b: Bucket) => back[b] > 0).map((b: Bucket) => ({ account: bucketAcct(h.userId, b), delta: back[b] })),
      ],
    });
    if (lotsTaken.length > 0) await returnToLots(tx, lotBack);
    else for (const b of SPEND_ORDER) if (back[b] > 0) await createLot(tx, { userId: h.userId, bucket: b, source: 'hold_return', tenths: back[b], issuedAt: c.now, months: monthsOf(c), test: c.test, refType: 'mana_hold', refId: h.id });
    await tx.update(manaHolds).set({ state: o.delivered ? 'settled' : 'released', chargedTenths: charged, costMicroYen: cost, finishedAt: c.now }).where(eq(manaHolds.id, h.id));
    await tx.insert(manaCharges).values({
      id: uuidv7(c.now.getTime()), userId: h.userId, holdId: h.id, purpose: h.purpose, provider: o.provider ?? null, usdMicro: o.usdMicro ?? null,
      fxYenPerUsd: o.fxYenPerUsd !== undefined ? String(o.fxYenPerUsd) : null, costMicroYen: cost, feeBps: o.rule.feeBps, marginBps: o.rule.marginBps,
      uncappedTenths: uncapped, chargedTenths: charged, capped, absorbedMicroYen: absorbed, detail: { ...(o.detail ?? {}), ...(o.reason ? { reason: o.reason } : {}) }, test: c.test, createdAt: c.now,
    });
    const [after] = await tx.select().from(manaHolds).where(eq(manaHolds.id, h.id)).limit(1);
    return { hold: after, chargedTenths: charged, uncappedTenths: uncapped, capped, absorbedMicroYen: absorbed, replayed: r.replayed };
  });
}

/** holds that nobody finished (a restarted worker): given back in full, cost unknown (0). Returns how many were released. */
export async function releaseStaleHolds(q: Q, c: MoneyCtx, o: { rule: PriceRule; olderThan: Date; userId?: string; purposes?: string[] }): Promise<number> {
  const rows = await q.select().from(manaHolds).where(and(eq(manaHolds.state, 'held'), lt(manaHolds.createdAt, o.olderThan), ...(o.userId ? [eq(manaHolds.userId, o.userId)] : []), ...(o.purposes ? [inArray(manaHolds.purpose, o.purposes)] : [])));
  for (const h of rows) await finishHold(q, c, { holdId: h.id, costMicroYen: 0, delivered: false, rule: o.rule, reason: 'stale' });
  return rows.length;
}
