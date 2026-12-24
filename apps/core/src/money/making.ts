import { and, eq } from 'drizzle-orm';
import type { MakingJobDto } from '@obolo/core-types';
import { costEvents, makingJobs } from '../db/schema-money';
import { CoreError } from '../errors';
import { uuidv7 } from '../ids';
import { moneyCtx, type MoneyConfig } from './context';
import { makingPriceTenths } from './formulas';
import type { Q } from './ledger';
import { refundSpend, spendMana } from './mana';
import { assertMayMake } from './storage';

/**
 * Making cost (DECISIONS #7): price = ceil( cost / (1 - card fee) x 1.08 ) in tenths of a mana, from the model-cost table in config.
 *  - quote:    what it would cost (no side effect)
 *  - start:    charges the mana up front (monthly first, then gem) and records a job; idempotent on the client's key
 *  - complete: the generator finished: the job is done, the real cost is recorded for the 8% audit (`cost_events`)
 *  - fail:     the generator failed: the same buckets get the mana back; a finished job cannot be refunded
 * So the user pays only for a making that completed, and a retry of any step never charges twice.
 */
export function quoteMaking(m: MoneyConfig, model: string, units: number): { priceTenths: number; costMicroYen: number } {
  const c = m.models[model];
  if (!c) throw new CoreError('BAD_REQUEST', 'Unknown model');
  const costMicroYen = c.costMicroYen * units;
  const priceTenths = makingPriceTenths(costMicroYen, m.rule);
  return { priceTenths, costMicroYen };
}

type JobRow = typeof makingJobs.$inferSelect;
export const jobDto = (j: JobRow): MakingJobDto => ({ id: j.id, model: j.model, units: j.units, priceTenths: j.priceTenths, state: j.state as MakingJobDto['state'], createdAt: j.createdAt.getTime() });

export async function startMaking(q: Q, m: MoneyConfig, o: { userId: string; model: string; units: number; key: string; externalRef?: string; now: Date }): Promise<{ job: JobRow; replayed: boolean }> {
  const quote = quoteMaking(m, o.model, o.units);
  return q.transaction(async (tx) => {
    const [existing] = await tx.select().from(makingJobs).where(and(eq(makingJobs.userId, o.userId), eq(makingJobs.idempotencyKey, o.key))).limit(1);
    if (existing) {
      if (existing.model !== o.model || existing.units !== o.units) throw new CoreError('IDEMPOTENCY_CONFLICT', 'This idempotency key was used for a different making');
      return { job: existing, replayed: true };
    }
    await assertMayMake(tx, m, o.userId, o.now);
    const id = uuidv7(o.now.getTime());
    const spent = await spendMana(tx, moneyCtx(m, o.now), { userId: o.userId, tenths: quote.priceTenths, purpose: 'making', reason: 'making', key: `making:${o.userId}:${o.key}`, refType: 'making_job', refId: id });
    const [job] = await tx
      .insert(makingJobs)
      .values({
        id, userId: o.userId, idempotencyKey: o.key, model: o.model, units: o.units, costMicroYen: quote.costMicroYen, priceTenths: quote.priceTenths,
        spentMonthlyTenths: spent.fromMonthly, spentGemTenths: spent.fromGem, spentGiftTenths: spent.fromGift, spentOperatorTenths: spent.fromOperator, externalRef: o.externalRef ?? null, test: m.test, createdAt: o.now,
      })
      .onConflictDoNothing()
      .returning();
    if (job) return { job, replayed: false };
    // lost a race with the same key in another request: that one is the job (the spend above replayed onto its transaction)
    const [again] = await tx.select().from(makingJobs).where(and(eq(makingJobs.userId, o.userId), eq(makingJobs.idempotencyKey, o.key))).limit(1);
    if (!again) throw new Error('making job vanished');
    return { job: again, replayed: true };
  });
}

async function lockedJob(q: Q, jobId: string): Promise<JobRow> {
  const [j] = await q.select().from(makingJobs).where(eq(makingJobs.id, jobId)).for('update').limit(1);
  if (!j) throw new CoreError('NOT_FOUND', 'Making job not found');
  return j;
}

export async function completeMaking(q: Q, m: MoneyConfig, o: { jobId: string; actualCostMicroYen?: number; now: Date }): Promise<JobRow> {
  return q.transaction(async (tx) => {
    const j = await lockedJob(tx, o.jobId);
    if (j.state === 'done') return j;
    if (j.state === 'refunded') throw new CoreError('STATE_CONFLICT', 'This making was refunded');
    const [done] = await tx.update(makingJobs).set({ state: 'done', finishedAt: o.now }).where(eq(makingJobs.id, j.id)).returning();
    await tx.insert(costEvents).values({
      id: uuidv7(o.now.getTime()), userId: j.userId, jobId: j.id, model: j.model, costMicroYen: o.actualCostMicroYen ?? j.costMicroYen, priceTenths: j.priceTenths,
      feeBps: m.rule.feeBps, marginBps: m.rule.marginBps, test: m.test, createdAt: o.now,
    });
    return done;
  });
}

export async function failMaking(q: Q, m: MoneyConfig, o: { jobId: string; now: Date }): Promise<JobRow> {
  return q.transaction(async (tx) => {
    const j = await lockedJob(tx, o.jobId);
    if (j.state === 'refunded') return j;
    if (j.state === 'done') throw new CoreError('STATE_CONFLICT', 'This making already finished');
    await refundSpend(tx, moneyCtx(m, o.now), { userId: j.userId, fromMonthly: j.spentMonthlyTenths, fromGem: j.spentGemTenths, fromGift: j.spentGiftTenths, fromOperator: j.spentOperatorTenths, reason: 'making_refund', key: `making-refund:${j.id}`, spendKey: `making:${j.userId}:${j.idempotencyKey}`, refType: 'making_job', refId: j.id });
    const [r] = await tx.update(makingJobs).set({ state: 'refunded', finishedAt: o.now }).where(eq(makingJobs.id, j.id)).returning();
    return r;
  });
}

export async function getJob(q: Q, jobId: string): Promise<JobRow | undefined> {
  const [j] = await q.select().from(makingJobs).where(eq(makingJobs.id, jobId)).limit(1);
  return j;
}
