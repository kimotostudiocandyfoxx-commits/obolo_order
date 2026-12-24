import type { AvatarPriceDto } from '@obolo/core-types';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/db';
import { users } from '../db/schema';
import { CoreError } from '../errors';
import { moneyCtx, type MoneyConfig } from './context';
import type { PriceRule } from './formulas';
import type { Q } from './ledger';
import { expiryOfUser, sweepUser } from './expiry';
import { spendableOf } from './lots';
import { findHold, finishHold, heldTotal, openHolds, placeHold, releaseStaleHolds } from './wallet';

/**
 * AVATAR BILLING (owner decision 2026-12-23: capped actual-cost settlement). The member sees a MAXIMUM before the consent card / photo. When the job
 * starts, that maximum is HELD (a part for the 2D figure and, when the 3D head is switched on, a part for the head). Each part is settled when it is
 * delivered: charged = min(actual provider cost x 1.08, its maximum), the unused hold goes back. A part that fails is released in full. The operator
 * absorbs everything above a cap and every failed attempt's provider cost. There is no remake: with billing on, a member who already has a figure
 * (or a head) cannot start another; a failed part may be tried again because nothing was charged for it.
 */
export type AvatarPart = 'figure' | 'head';
export const AVATAR_PURPOSE: Record<AvatarPart, string> = { figure: 'avatar_figure', head: 'avatar_head' };

export interface AvatarBilling {
  readonly enabled: boolean;
  /** the per-part yen cap: a job must stop spending when its cost reaches this (cost x 1.08 = the part's maximum) */
  capYen(part: AvatarPart): number;
  priceCard(userId: string, head3dOpen: boolean): Promise<AvatarPriceDto>;
  /** MANA_SHORT before any photo is read (a balance check; the hold itself is placed when the job row is created) */
  assertAffordable(userId: string, head3dOpen: boolean): Promise<void>;
  /** inside the transaction that creates the figure job: holds the figure part and (head3dOpen) the head part, atomically */
  holdForFigure(tx: Q, userId: string, jobId: string, head3dOpen: boolean): Promise<void>;
  /** inside the transaction that creates a head job: reuses the open head hold or places one (explicit retry after a failed head) */
  holdForHead(tx: Q, userId: string): Promise<void>;
  finishFigure(userId: string, jobId: string, o: { delivered: boolean; costYen: number }): Promise<void>;
  finishHead(userId: string, o: { delivered: boolean; costYen: number }): Promise<void>;
  /** gives back holds nobody finished (restarted worker); cheap, called from the balance and price routes */
  sweep(userId: string): Promise<void>;
}

const micro = (yen: number): number => Math.max(0, Math.round(yen * 1_000_000));

export function avatarMax(m: MoneyConfig, head3dOpen: boolean): { total: number; figure: number; head: number } {
  const figure = m.avatar.figureMaxTenths;
  const head = head3dOpen ? m.avatar.headMaxTenths : 0;
  return { total: figure + head, figure, head };
}

/** the yen a part may spend before its maximum is reached (price = cost / (1 - fee) x (1 + margin)) */
export function capYenOf(maxTenths: number, rule: PriceRule): number {
  return Math.floor(((maxTenths / 10) * (1 - rule.feeBps / 10_000)) / (1 + rule.marginBps / 10_000) * 100) / 100;
}

export function makeAvatarBilling(d: { db: Db; money: MoneyConfig; clock: () => Date; log?: (l: Record<string, unknown>) => void }): AvatarBilling {
  const { db, money: m } = d;
  const rule = m.settleRule;
  const ctx = () => moneyCtx(m, d.clock());
  const log = d.log ?? (() => undefined);
  const safe = async (what: string, f: () => Promise<unknown>): Promise<void> => {
    try { await f(); } catch (e) { log({ msg: `avatar billing: ${what} failed`, code: (e as CoreError).code ?? 'error' }); }
  };
  const finish = (userId: string, holdId: string, delivered: boolean, costYen: number, part: AvatarPart) =>
    finishHold(db, ctx(), { holdId, costMicroYen: micro(costYen), provider: 'runware', fxYenPerUsd: m.avatar.fxYenPerUsd, delivered, rule, detail: { part } });
  return {
    enabled: m.avatar.enabled,
    capYen: (part) => capYenOf(part === 'figure' ? m.avatar.figureMaxTenths : m.avatar.headMaxTenths, rule),
    async priceCard(userId, head3dOpen) {
      await this.sweep(userId);
      const mx = avatarMax(m, head3dOpen);
      const balance = await spendableOf(db, userId, d.clock());
      const expiry = (await expiryOfUser(db, ctx(), userId)).info;
      return { open: m.avatar.enabled, maxTenths: mx.total, figureMaxTenths: mx.figure, head3dMaxTenths: mx.head, marginBps: rule.marginBps, balanceTenths: balance, enough: balance >= mx.total, note: 'じっぴに もとづくよ', expiry };
    },
    async assertAffordable(userId, head3dOpen) {
      await this.sweep(userId);
      const [u] = await db.select({ figureVersion: users.figureVersion }).from(users).where(eq(users.id, userId)).limit(1);
      if (u?.figureVersion != null) throw new CoreError('STATE_CONFLICT', 'The avatar is already made', undefined, { field: 'avatar', reason: 'avatar_already_made' });
      const mx = avatarMax(m, head3dOpen);
      if ((await spendableOf(db, userId, d.clock())) < mx.total) throw new CoreError('MANA_SHORT', 'Not enough mana for the avatar', undefined, { field: 'mana', reason: 'avatar_max_not_covered' });
    },
    async holdForFigure(tx, userId, jobId, head3dOpen) {
      const mx = avatarMax(m, head3dOpen);
      await placeHold(tx, ctx(), { userId, purpose: AVATAR_PURPOSE.figure, holdKey: `avatar:figure:${jobId}`, maxTenths: mx.figure, refType: 'figure_job', refId: jobId });
      if (mx.head > 0) await placeHold(tx, ctx(), { userId, purpose: AVATAR_PURPOSE.head, holdKey: `avatar:head:${jobId}`, maxTenths: mx.head, refType: 'figure_job', refId: jobId });
    },
    async holdForHead(tx, userId) {
      if ((await openHolds(tx, userId, AVATAR_PURPOSE.head)).length > 0) return;
      if (m.avatar.headMaxTenths <= 0) return;
      await placeHold(tx, ctx(), { userId, purpose: AVATAR_PURPOSE.head, holdKey: `avatar:head:retry:${d.clock().getTime()}`, maxTenths: m.avatar.headMaxTenths, refType: 'head_retry', refId: userId });
    },
    async finishFigure(userId, jobId, o) {
      await safe('finish figure', async () => {
        const h = await findHold(db, userId, `avatar:figure:${jobId}`);
        if (h) await finish(userId, h.id, o.delivered, o.costYen, 'figure');
        if (!o.delivered) {
          // the head cannot be made without a figure: its hold goes back with the failed figure
          const hh = await findHold(db, userId, `avatar:head:${jobId}`);
          if (hh) await finish(userId, hh.id, false, 0, 'head');
        }
      });
    },
    async finishHead(userId, o) {
      await safe('finish head', async () => {
        const [h] = await openHolds(db, userId, AVATAR_PURPOSE.head);
        if (h) await finish(userId, h.id, o.delivered, o.costYen, 'head');
      });
    },
    async sweep(userId) {
      await safe('expiry sweep', () => sweepUser(db, ctx(), userId));
      await safe('sweep', () => releaseStaleHolds(db, ctx(), { rule, olderThan: new Date(d.clock().getTime() - m.avatar.holdMaxMinutes * 60_000), userId, purposes: [AVATAR_PURPOSE.figure, AVATAR_PURPOSE.head] }));
    },
  };
}

export { heldTotal };

/**
 * The per-job yen caps in force. With billing OFF they are the configured FIGURE_USER_CAP_YEN / HEAD3D_USER_CAP_YEN. With billing ON each is lowered to its part's
 * maximum / (1 + margin) (figure: 12 mana -> 11.11 yen; head: 68 mana -> 62.96 yen), so a job stops spending when the member's maximum is reached and the
 * operator's absorbed cost stays small. main.ts hands the same numbers to the real adapters.
 */
export function effectiveJobCaps(cfg: { FIGURE_USER_CAP_YEN: number; HEAD3D_USER_CAP_YEN: number; AVATAR_USER_CAP_YEN: number }, m: MoneyConfig): { figure: number; head: number; avatar: number } {
  if (!m.avatar.enabled) return { figure: cfg.FIGURE_USER_CAP_YEN, head: cfg.HEAD3D_USER_CAP_YEN, avatar: cfg.AVATAR_USER_CAP_YEN };
  return {
    avatar: Math.min(cfg.AVATAR_USER_CAP_YEN, Math.max(1, capYenOf(m.avatar.maxTenths, m.settleRule))),
    figure: Math.min(cfg.FIGURE_USER_CAP_YEN, Math.max(1, capYenOf(m.avatar.figureMaxTenths, m.settleRule))),
    head: Math.min(cfg.HEAD3D_USER_CAP_YEN, Math.max(1, capYenOf(m.avatar.headMaxTenths, m.settleRule))),
  };
}
