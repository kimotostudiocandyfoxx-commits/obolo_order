import type { AvatarPriceDto, ManaDto, StorageDto } from '@obolo/core-types';
import { z } from 'zod';
import { moneyCtx } from '../money/context';
import { jstDay, storageUnitTenthsPerGb, addDays } from '../money/formulas';
import { balancesOf, grantMana, manaHistoryPage, totalOf, type HistoryRow } from '../money/mana';
import { expiryOfUser, sweepUser } from '../money/expiry';
import { spendableOf } from '../money/lots';
import { heldTotal } from '../money/wallet';
import { latestRenewal, renewSubscription } from '../money/renewal';
import { billableBytes, estimateMonthTenths, settleStorageDebt, storageStanding } from '../money/storage';
import { requireViewer } from '../auth/guard';
import { CoreError } from '../errors';
import { idemKey, type RouteCtx } from './context';

/** the current billing period in JST days: the latest renewal's, else the calendar month */
function periodOf(now: Date, renewal: { periodStart: Date; periodEnd: Date } | undefined): { start: string; end: string } {
  if (renewal && renewal.periodEnd > now) return { start: jstDay(renewal.periodStart), end: jstDay(renewal.periodEnd) };
  const today = jstDay(now);
  const start = `${today.slice(0, 8)}01`;
  let end = addDays(start, 31);
  end = `${end.slice(0, 8)}01`;
  return { start, end };
}

export function registerManaRoutes(c: RouteCtx): void {
  const { app, db, clock, money, cfg } = c;

  const item = (h: HistoryRow) => ({ at: h.at.getTime(), reason: h.reason, bucket: h.bucket, deltaTenths: h.delta, balanceAfterTenths: h.balanceAfter, ...(h.purpose ? { purpose: h.purpose } : {}), ...(h.capped ? { capped: true } : {}), ...(h.returned ? { returnedTenths: h.returned } : {}) });
  const ctxNow = () => moneyCtx(money, clock());

  app.get('/v1/me/mana', { preHandler: c.authed }, async (req): Promise<ManaDto> => {
    const me = requireViewer(req);
    const now = clock();
    await c.billing?.sweep(me.id);
    await sweepUser(db, ctxNow(), me.id); // mana past its date is gone before it is counted
    const [bal, held, hist, renewal, standing, spendable, ex] = await Promise.all([balancesOf(db, me.id), heldTotal(db, me.id), manaHistoryPage(db, me.id, { limit: 50 }), latestRenewal(db, me.id), storageStanding(db, money, me.id, now), spendableOf(db, me.id, now), expiryOfUser(db, ctxNow(), me.id)]);
    return {
      monthlyTenths: bal.monthly,
      gemTenths: bal.gem,
      giftTenths: bal.gift,
      operatorTenths: bal.operator,
      heldTenths: held,
      totalTenths: spendable,
      nextRenewalAt: renewal ? renewal.periodEnd.getTime() : null,
      storageDebtTenths: standing.debtTenths,
      history: hist.items.map(item),
      expiry: ex.info,
    };
  });

  /** the member's history, newest first, `limit` rows from `offset` (the same rows as in /v1/me/mana); `hasMore` says whether a next page exists */
  app.get('/v1/me/mana/history', { preHandler: c.authed }, async (req) => {
    const me = requireViewer(req);
    const q = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50), offset: z.coerce.number().int().min(0).max(100_000).default(0) }).parse(req.query);
    await sweepUser(db, ctxNow(), me.id);
    const hist = await manaHistoryPage(db, me.id, { limit: q.limit, offset: q.offset });
    return { items: hist.items.map(item), total: hist.total, hasMore: hist.hasMore, heldTenths: await heldTotal(db, me.id), totalTenths: await spendableOf(db, me.id, clock()) };
  });

  /** every date mana ends on (grouped by Japan day), soonest first */
  app.get('/v1/me/mana/expiry', { preHandler: c.authed }, async (req) => {
    const me = requireViewer(req);
    await sweepUser(db, ctxNow(), me.id);
    const ex = await expiryOfUser(db, ctxNow(), me.id);
    return { ...ex.info, items: ex.all };
  });

  /** the price card shown BEFORE the consent card / photo: the maximum the avatar can cost, the balance and whether it is enough. `open: false` = no billing yet (the avatar is free) */
  app.get('/v1/me/avatar/price', { preHandler: c.authed }, async (req): Promise<AvatarPriceDto> => {
    const me = requireViewer(req);
    await sweepUser(db, ctxNow(), me.id);
    if (!c.billing) return { open: false, maxTenths: 0, figureMaxTenths: 0, head3dMaxTenths: 0, marginBps: money.settleRule.marginBps, balanceTenths: await spendableOf(db, me.id, clock()), enough: true, expiry: (await expiryOfUser(db, ctxNow(), me.id)).info };
    return c.billing.priceCard(me.id, c.headWillRun());
  });

  app.get('/v1/me/storage', { preHandler: c.authed }, async (req): Promise<StorageDto> => {
    const me = requireViewer(req);
    const now = clock();
    const [used, renewal, standing] = await Promise.all([billableBytes(db, me.id), latestRenewal(db, me.id), storageStanding(db, money, me.id, now)]);
    const p = periodOf(now, renewal);
    const estimate = await estimateMonthTenths(db, money, { userId: me.id, periodStart: p.start, periodEnd: p.end, now, liveBytes: used });
    return {
      usedBytes: used,
      monthEstimateTenths: estimate,
      unitTenthsPerGb: storageUnitTenthsPerGb(money.storage),
      gbBytes: money.storage.gbBytes,
      debtTenths: standing.debtTenths,
      state: standing.state,
      graceEndsAt: standing.graceEndsAt ? standing.graceEndsAt.getTime() : null,
    };
  });

  // --- test environment only: grant mana, run a renewal. The routes do not exist in the real environment. ---------------------------------
  if (cfg.CORE_ENV !== 'test') return;
  const Grant = z.object({ bucket: z.enum(['monthly', 'gem']), tenths: z.number().int().min(1).max(10_000_000) });
  app.post('/v1/test/mana', { preHandler: c.authed }, async (req, reply) => {
    if (cfg.CORE_ENV !== 'test') throw new CoreError('NOT_FOUND', 'Not found');
    const me = requireViewer(req);
    const body = Grant.parse(req.body);
    const key = idemKey(req, false) ?? `test-grant:${me.id}:${clock().getTime()}:${body.bucket}:${body.tenths}`;
    const now = clock();
    await db.transaction(async (tx) => {
      await grantMana(tx, moneyCtx(money, now), { userId: me.id, bucket: body.bucket, tenths: body.tenths, reason: body.bucket === 'monthly' ? 'monthly_grant' : 'gem_purchase', key: `${key}:test`, refType: 'test_grant', refId: key });
      await settleStorageDebt(tx, money, me.id, now);
    });
    return reply.status(201).send({ ok: true });
  });
  const Renew = z.object({ periodStart: z.string().datetime().optional(), days: z.number().int().min(1).max(366).default(30) });
  app.post('/v1/test/renewal', { preHandler: c.authed }, async (req) => {
    if (cfg.CORE_ENV !== 'test') throw new CoreError('NOT_FOUND', 'Not found');
    const me = requireViewer(req);
    const body = Renew.parse(req.body ?? {});
    const now = clock();
    const start = body.periodStart ? new Date(body.periodStart) : now;
    return renewSubscription(db, money, { userId: me.id, periodStart: start, periodEnd: new Date(start.getTime() + body.days * 86_400_000), provider: 'test', now });
  });
}
