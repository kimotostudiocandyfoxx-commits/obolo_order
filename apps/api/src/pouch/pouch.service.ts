import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { splitRevenue } from '@obolo/ledger';
import {
  POUCH_BUYS_PER_DAY,
  POUCH_SWITCH_KEY,
  POUCH_WORDS,
  WORK_PRICE_JPY,
  birthYearOf,
  capAnchorOf,
  capCycle,
  findManaGem,
  monthlyPayCapOf,
  pouchCanSell,
  pouchMarketOf,
  pouchOn,
  type PouchMarket,
  type PlanetWorkKind,
  type PouchBuyResult,
  type PouchHistoryKind,
  type PouchHistoryRow,
  type PouchSaleRow,
  type PouchSalesView,
  type PouchView,
} from '@obolo/shared';
import { and, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { earningsLedger, manaLedger, planetWorkMeta, pouchState, users, wallets, workPurchases } from '../db/schema';
import { isPublicWork } from '../planets/planet-works.service';
import { PushService } from '../push/push.service';
import { PayService } from '../billing/pay.service';
import { isTester } from '../users/tester';
import { LedgerService, setSpendGuard, type Tx } from '../wallet/ledger.service';

type U = { id: string; email: string; onboardingJson: unknown; deletedAt?: Date | null; currentPeriodEnd?: Date | null; createdAt?: Date };

/** the Japan-time month of a moment, 'YYYY-MM' */
const jstMonth = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 7);
/** the start of that Japan-time month, as a UTC moment */
const jstMonthStart = (d: Date) => new Date(`${jstMonth(d)}-01T00:00:00+09:00`);

/** a mana row's reason → what the pouch's history calls it */
const HISTORY: Record<string, { kind: PouchHistoryKind; label: string }> = {
  purchase: { kind: 'charge', label: 'チャージ' },
  demo_grant: { kind: 'charge', label: 'チャージ（テスト）' },
  monthly_grant: { kind: 'gift', label: 'オーダーのマナ' },
  starter_gem: { kind: 'gift', label: 'はじめのマナ' },
  invite_gift: { kind: 'gift', label: 'ダチからのマナ' },
  earnings_conversion: { kind: 'charge', label: '売上から' },
  conversion_bonus: { kind: 'gift', label: 'おまけ' },
  generation: { kind: 'make', label: '作るのに使った' },
  work_purchase: { kind: 'buy', label: '作品を買った' },
  refund: { kind: 'gift', label: 'もどってきた' },
  storage: { kind: 'make', label: 'ふくろの魔法' },
};

/** each store's title / picture columns (for the maker's private 売上 page) */
const TITLE_SQL: Record<PlanetWorkKind, { table: string; title: string; thumb: string }> = {
  saturn_post: { table: 'saturn_posts', title: 'text', thumb: 'photo_url' },
  jupiter_post: { table: 'jupiter_posts', title: "coalesce(nullif(title, ''), text)", thumb: 'coalesce(poster_url, url)' },
  planet_post: { table: 'planet_posts', title: "coalesce(nullif(title, ''), text)", thumb: 'poster_url' },
  radio_show: { table: 'radio_shows', title: 'title', thumb: 'thumb_url' },
  goods: { table: 'goods', title: 'title', thumb: 'art_url' },
  book: { table: 'books', title: 'title', thumb: 'cover_url' },
  game: { table: 'games', title: 'title', thumb: 'cover_url' },
};

/**
 * Client 2026-12-13 (design/pouch/DESIGN.md): the ポーチ and the 8-yen market.
 *  - The pouch is the mana wallet (1 mana = 1 yen); チャージ = the gems (a test charge for testers here; real money through
 *    the existing checkout later).
 *  - buy(): the buyer's pouch −WORK_PRICE_JPY ('work_purchase'), the maker's 売上 +their share ('work_sale', Ledger B,
 *    paid by OBOLO — never mana from one member to another), and the right to play it (work_purchases), all in one
 *    transaction; the same work twice takes nothing.
 *  - 売上 are PRIVATE (client 2026-12-13): nobody but the maker sees how many bought what. A sale is a quiet notice.
 */
@Injectable()
export class PouchService {
  private readonly log = new Logger('Pouch');

  constructor(
    private readonly db: Database,
    private readonly ledger: LedgerService,
    @Inject(CONFIG) private readonly cfg: AppConfig,
    @Optional() private readonly push?: PushService,
    @Optional() private readonly pay?: PayService,
  ) {
    // client 2026-12-13: making with mana counts toward the pouch's monthly limit too (under 18, pouch on)
    setSpendGuard(async (tx, userId, amount) => {
      const u = await this.user(userId).catch(() => null);
      if (!u || !this.on(u)) return;
      const left = await this.monthLeft(tx, u, new Date());
      if (left !== null && left < amount) throw apiError(HttpStatus.CONFLICT, 'POUCH_MONTH_CAP', POUCH_WORDS.monthCap);
    });
  }

  /** is the pouch on for this member? (POUCH=on, or a tester's own 〔ポーチ〕) */
  on(u: U | null | undefined): boolean {
    if (!u) return false;
    const flag = ((u.onboardingJson ?? {}) as Record<string, unknown>)[POUCH_SWITCH_KEY];
    return pouchOn({ tester: isTester(u), flag: typeof flag === 'string' ? flag : null }, this.cfg.POUCH);
  }

  protected async user(userId: string): Promise<U> {
    const [u] = await this.db.write
      .select({ id: users.id, email: users.email, onboardingJson: users.onboardingJson, deletedAt: users.deletedAt, currentPeriodEnd: users.currentPeriodEnd, createdAt: users.createdAt })
      .from(users)
      .where(eq(users.id, userId));
    if (!u) throw apiError(HttpStatus.NOT_FOUND, 'NO_USER', 'no such member');
    return u;
  }

  protected async guard(userId: string): Promise<U> {
    const u = await this.user(userId);
    if (!this.on(u)) throw apiError(HttpStatus.FORBIDDEN, 'POUCH_OFF', POUCH_WORDS.off);
    return u;
  }

  /** client 2026-12-13: what of the market this member may use — 'none' under 13, 'junior' 13–15, 'open' */
  market(u: U | null | undefined, now = new Date()): PouchMarket {
    return pouchMarketOf(u ? birthYearOf(u.onboardingJson) : null, now);
  }

  /** a guardian's yes (needed for a junior-high member to sell) */
  protected async consent(userId: string): Promise<boolean> {
    const [st] = await this.db.write.select({ at: pouchState.guardianConsentAt }).from(pouchState).where(eq(pouchState.userId, userId));
    return !!st?.at;
  }

  /**
   * client 2026-12-13 (monthly limits by school age): what is left of this Japan-time month's spending from the pouch —
   * works bought plus mana used for making (net of what came back) — under the member's limit (888 junior high and
   * younger, 8,888 high school); null = no cap (adults). Incoming 売上 never count.
   */
  /** client 2026-12-13: the member's own monthly cycle (their next mana refill), never the calendar month */
  cycle(u: U, now: Date): { start: Date; end: Date } {
    return capCycle(capAnchorOf({ currentPeriodEnd: u.currentPeriodEnd ?? null, createdAt: u.createdAt ?? now }), now);
  }

  protected async monthLeft(tx: Tx | Database['write'], u: U, now: Date): Promise<number | null> {
    const cap = monthlyPayCapOf(birthYearOf(u.onboardingJson), now);
    if (cap === null) return null;
    const { start } = this.cycle(u, now);
    const [r] = await tx
      .select({ s: sql<number>`coalesce(sum(-${manaLedger.delta}), 0)::int` })
      .from(manaLedger)
      .where(and(eq(manaLedger.userId, u.id), inArray(manaLedger.reason, ['generation', 'work_purchase', 'storage', 'refund']), gte(manaLedger.createdAt, start)));
    return Math.max(0, cap - Math.max(0, Number(r?.s ?? 0)));
  }

  async view(userId: string, now = new Date()): Promise<PouchView> {
    const u = await this.user(userId);
    const on = this.on(u);
    const db = this.db.write;
    const [[w], [st], [sold], mana] = await Promise.all([
      db.select().from(wallets).where(eq(wallets.userId, userId)),
      db.select().from(pouchState).where(eq(pouchState.userId, userId)),
      db.select({ n: sql<number>`count(*)::int` }).from(workPurchases).where(eq(workPurchases.makerId, userId)),
      db
        .select()
        .from(manaLedger)
        .where(and(eq(manaLedger.userId, userId), ne(manaLedger.reason, 'usage'), ne(manaLedger.delta, 0)))
        .orderBy(desc(manaLedger.createdAt))
        .limit(20),
    ]);
    const history: PouchHistoryRow[] = mana.map((r) => {
      const h = HISTORY[r.reason] ?? { kind: 'other' as const, label: r.delta > 0 ? 'ふえた' : 'つかった' };
      return { at: r.createdAt.toISOString(), kind: h.kind, yen: r.delta, label: h.label };
    });
    const market = this.market(u, now);
    const guardianConsent = !!st?.guardianConsentAt;
    return {
      on,
      yen: w?.manaBalance ?? 0,
      earningsYen: Number(w?.earningsBalanceJpy ?? 0),
      sales: Number(sold?.n ?? 0),
      buyConfirmed: !!st?.buyConfirmedAt,
      monthLeftYen: await this.monthLeft(db, u, now),
      chargeLeftYen: this.pay ? await this.pay.monthLeft(u, now) : null,
      cycleEndsAt: this.cycle(u, now).end.toISOString(),
      market,
      guardianConsent,
      canSell: pouchCanSell(market, guardianConsent),
      history,
    };
  }

  /** 〔チャージ〕 for testers: a gem's mana with no money (the real one is the existing checkout, later) */
  async testCharge(userId: string, gemId: string): Promise<PouchView> {
    const u = await this.guard(userId);
    if (!isTester(u)) throw apiError(HttpStatus.FORBIDDEN, 'POUCH_TEST_ONLY', 'テストのチャージはテスターだけ');
    const gem = findManaGem(gemId);
    if (!gem) throw apiError(HttpStatus.BAD_REQUEST, 'NO_GEM', 'no such gem');
    await this.db.write.transaction(async (tx) => {
      await this.ledger.applyMana(tx, { userId, delta: gem.mana, reason: 'demo_grant', idempotencyKey: `pouch-test:${userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`, refType: 'pouch_test', refId: gem.id });
    });
    return this.view(userId);
  }

  /** the maker puts their own public work on sale (WORK_PRICE_JPY) or makes it free again */
  async setPrice(userId: string, kind: PlanetWorkKind, workId: string, paid: boolean): Promise<{ price: number }> {
    const u = await this.guard(userId);
    if (paid) {
      // client 2026-12-13: no market under 13; junior high sells only after a guardian's yes
      const market = this.market(u);
      if (market === 'none') throw apiError(HttpStatus.FORBIDDEN, 'POUCH_NO_MARKET', POUCH_WORDS.noMarket);
      if (!pouchCanSell(market, await this.consent(userId))) throw apiError(HttpStatus.FORBIDDEN, 'POUCH_NEED_CONSENT', POUCH_WORDS.needConsent);
    }
    const [m] = await this.db.write
      .select({ userId: planetWorkMeta.userId, pub: sql<boolean>`${isPublicWork(kind, sql`${planetWorkMeta.workId}`)}` })
      .from(planetWorkMeta)
      .where(and(eq(planetWorkMeta.kind, kind), eq(planetWorkMeta.workId, workId)));
    if (!m || m.userId !== userId) throw apiError(HttpStatus.NOT_FOUND, 'NO_WORK', POUCH_WORDS.gone);
    if (paid && !m.pub) throw apiError(HttpStatus.CONFLICT, 'POUCH_NOT_PUBLIC', 'みんなに公開している作品だけ、売れるよ');
    const price = paid ? WORK_PRICE_JPY : 0;
    await this.db.write.update(planetWorkMeta).set({ priceJpy: price, updatedAt: new Date() }).where(and(eq(planetWorkMeta.kind, kind), eq(planetWorkMeta.workId, workId)));
    return { price };
  }

  /** the works of `ids` this member owns (bought, or their own) — the app plays those in full */
  async owned(userId: string, kind: PlanetWorkKind, ids: string[]): Promise<string[]> {
    if (!ids.length) return [];
    const rows = await this.db.read
      .select({ id: workPurchases.workId })
      .from(workPurchases)
      .where(and(eq(workPurchases.buyerId, userId), eq(workPurchases.kind, kind), inArray(workPurchases.workId, ids)));
    const mine = await this.db.read
      .select({ id: planetWorkMeta.workId })
      .from(planetWorkMeta)
      .where(and(eq(planetWorkMeta.userId, userId), eq(planetWorkMeta.kind, kind), inArray(planetWorkMeta.workId, ids)));
    return [...new Set([...rows.map((r) => r.id), ...mine.map((r) => r.id)])];
  }

  /** prices of works (0 = free) for this viewer: nothing is for sale while the pouch is off for them */
  async prices(viewer: U | null, kind: PlanetWorkKind, ids: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (!ids.length || !this.on(viewer)) return out;
    const rows = await this.db.read
      .select({ id: planetWorkMeta.workId, price: planetWorkMeta.priceJpy })
      .from(planetWorkMeta)
      .where(and(eq(planetWorkMeta.kind, kind), inArray(planetWorkMeta.workId, ids)));
    for (const r of rows) if (r.price > 0) out.set(r.id, r.price);
    return out;
  }

  /**
   * marks works for this viewer: `price` on the ones for sale (only while the pouch is on for them), `owned` on those they
   * bought or made. Lists stay the same objects (mutated in place) so a view can be decorated whole.
   */
  async decorate<W extends { id: string; kind: PlanetWorkKind; price?: number; owned?: boolean; noBuy?: boolean }>(viewerId: string, works: W[]): Promise<W[]> {
    if (!works.length) return works;
    const u = await this.user(viewerId).catch(() => null);
    if (!this.on(u)) return works;
    // client 2026-12-13: under 13 no market — a work for sale is marked noBuy (its 予告 only, never a buy button)
    const noMarket = this.market(u) === 'none';
    const byKind = new Map<PlanetWorkKind, string[]>();
    for (const w of works) byKind.set(w.kind, [...new Set([...(byKind.get(w.kind) ?? []), w.id])]);
    for (const [kind, ids] of byKind) {
      const [prices, owned] = await Promise.all([this.prices(u, kind, ids), this.owned(viewerId, kind, ids)]);
      const own = new Set(owned);
      for (const w of works) {
        if (w.kind !== kind) continue;
        const p = prices.get(w.id);
        if (p) w.price = p;
        if (p && own.has(w.id)) w.owned = true;
        else if (p && noMarket) w.noBuy = true;
      }
    }
    return works;
  }

  /**
   * for a trip (client 2026-12-13): under 13 works for sale never come at all — drops them from the lanes (call after
   * decorate). Everyone else keeps them.
   */
  async tripFilter<W extends { price?: number; owned?: boolean }>(viewerId: string, lists: W[][]): Promise<W[][]> {
    const u = await this.user(viewerId).catch(() => null);
    if (!this.on(u) || this.market(u) !== 'none') return lists;
    return lists.map((l) => l.filter((w) => !(w.price && w.price > 0) || w.owned));
  }

  /** testers only, until the real 「保護者の同意」 flow exists: set or clear one's own guardian consent */
  async testGuardian(userId: string, on: boolean, now = new Date()): Promise<PouchView> {
    const u = await this.guard(userId);
    if (!isTester(u)) throw apiError(HttpStatus.FORBIDDEN, 'POUCH_TEST_ONLY', 'テストの同意はテスターだけ');
    const at = on ? now : null;
    await this.db.write
      .insert(pouchState)
      .values({ userId, guardianConsentAt: at })
      .onConflictDoUpdate({ target: pouchState.userId, set: { guardianConsentAt: at, updatedAt: now } });
    return this.view(userId, now);
  }

  /**
   * 〔8円で観る〕: one tap. The first time the app asks once (confirm: true remembers the yes). Never twice, never your own,
   * POUCH_BUYS_PER_DAY a day, under 18 within the month's limit (monthlyPayCapOf), never under 13.
   */
  async buy(userId: string, kind: PlanetWorkKind, workId: string, opts: { confirm?: boolean } = {}, now = new Date()): Promise<PouchBuyResult> {
    const u = await this.guard(userId);
    if (this.market(u, now) === 'none') throw apiError(HttpStatus.FORBIDDEN, 'POUCH_NO_MARKET', POUCH_WORDS.noMarket);
    const fee = this.cfg.POUCH_FEE_BPS;
    let repeat = false;
    let sale: { makerId: string; first: boolean } | null = null;
    await this.db.write.transaction(async (tx) => {
      const [m] = await tx
        .select({ makerId: planetWorkMeta.userId, price: planetWorkMeta.priceJpy, pub: sql<boolean>`${isPublicWork(kind, sql`${planetWorkMeta.workId}`)}` })
        .from(planetWorkMeta)
        .where(and(eq(planetWorkMeta.kind, kind), eq(planetWorkMeta.workId, workId)));
      if (!m || !m.pub) throw apiError(HttpStatus.NOT_FOUND, 'NO_WORK', POUCH_WORDS.gone);
      if (m.makerId === userId) throw apiError(HttpStatus.CONFLICT, 'POUCH_OWN', POUCH_WORDS.own);
      // lock the buyer's wallet first: one purchase at a time per member
      const [w] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).for('update');
      const [had] = await tx
        .select({ k: workPurchases.kind })
        .from(workPurchases)
        .where(and(eq(workPurchases.buyerId, userId), eq(workPurchases.kind, kind), eq(workPurchases.workId, workId)));
      if (had) {
        repeat = true;
        return;
      }
      if (m.price <= 0) throw apiError(HttpStatus.CONFLICT, 'POUCH_NOT_FOR_SALE', POUCH_WORDS.notForSale);
      const [maker] = await tx.select({ deletedAt: users.deletedAt }).from(users).where(eq(users.id, m.makerId));
      if (!maker || maker.deletedAt) throw apiError(HttpStatus.NOT_FOUND, 'NO_WORK', POUCH_WORDS.gone);
      const [st] = await tx.select().from(pouchState).where(eq(pouchState.userId, userId));
      if (!st?.buyConfirmedAt && !opts.confirm) throw apiError(HttpStatus.CONFLICT, 'POUCH_CONFIRM', POUCH_WORDS.confirmFirst(m.price));
      const [day] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(workPurchases)
        .where(and(eq(workPurchases.buyerId, userId), gte(workPurchases.createdAt, new Date(now.getTime() - 24 * 3600_000))));
      if (Number(day?.n ?? 0) >= POUCH_BUYS_PER_DAY) throw apiError(HttpStatus.TOO_MANY_REQUESTS, 'POUCH_DAY_CAP', POUCH_WORDS.tooMany);
      const left = await this.monthLeft(tx, u, now);
      if (left !== null && left < m.price) throw apiError(HttpStatus.CONFLICT, 'POUCH_MONTH_CAP', POUCH_WORDS.monthCap);
      if ((w?.manaBalance ?? 0) < m.price) throw apiError(HttpStatus.PAYMENT_REQUIRED, 'POUCH_SHORT', POUCH_WORDS.short);

      const { creator } = splitRevenue(m.price, fee);
      const ref = `${kind}:${workId}`;
      await this.ledger.applyMana(tx, { userId, delta: -m.price, reason: 'work_purchase', idempotencyKey: `pouch-buy:${userId}:${ref}`, refType: 'work', refId: ref });
      await tx.insert(workPurchases).values({ buyerId: userId, kind, workId, makerId: m.makerId, priceJpy: m.price, makerJpy: creator, createdAt: now });
      if (creator > 0) await this.applyEarnings(tx, m.makerId, creator, `pouch-sale:${userId}:${ref}`, ref);
      if (opts.confirm && !st?.buyConfirmedAt) {
        await tx
          .insert(pouchState)
          .values({ userId, buyConfirmedAt: now })
          .onConflictDoUpdate({ target: pouchState.userId, set: { buyConfirmedAt: now, updatedAt: now } });
      }
      const [n] = await tx.select({ n: sql<number>`count(*)::int` }).from(workPurchases).where(eq(workPurchases.makerId, m.makerId));
      sale = { makerId: m.makerId, first: Number(n?.n ?? 0) === 1 };
    });
    if (sale) void this.noticeSale(sale, kind, workId);
    const [w] = await this.db.write.select({ bal: wallets.manaBalance }).from(wallets).where(eq(wallets.userId, userId));
    return { yen: w?.bal ?? 0, owned: true, repeat };
  }

  /** Ledger B: +jpy of 売上 (append-only, idempotent, the wallet row locked) */
  protected async applyEarnings(tx: Tx, userId: string, jpy: number, key: string, refId: string): Promise<void> {
    const [dupe] = await tx.select({ id: earningsLedger.id }).from(earningsLedger).where(eq(earningsLedger.idempotencyKey, key)).limit(1);
    if (dupe) return;
    await tx.insert(wallets).values({ userId }).onConflictDoNothing();
    const [w] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).for('update');
    const after = Number(w?.earningsBalanceJpy ?? 0) + jpy;
    await tx.update(wallets).set({ earningsBalanceJpy: after, updatedAt: new Date() }).where(eq(wallets.userId, userId));
    await tx.insert(earningsLedger).values({ userId, deltaJpy: jpy, balanceAfter: after, source: 'work_sale', refId, idempotencyKey: key });
  }

  /** a quiet, private notice to the maker (the first sale a little warmer) — never a count, never public */
  protected async noticeSale(sale: { makerId: string; first: boolean }, kind: PlanetWorkKind, workId: string): Promise<void> {
    if (!this.push) return;
    try {
      const title = (await this.titles(kind, [workId])).get(workId)?.title ?? '作品';
      const body = sale.first ? `『${short(title)}』がはじめて売れました。見つけてくれた人がいたよ` : `『${short(title)}』が売れました`;
      await this.push.notify(sale.makerId, { title: POUCH_WORDS.earnings, body, url: '/pouch/sales', tag: `pouch-sale-${sale.makerId}` });
    } catch (e) {
      this.log.warn(`sale notice not sent: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  protected async titles(kind: PlanetWorkKind, ids: string[]): Promise<Map<string, { title: string; thumb: string | null }>> {
    const out = new Map<string, { title: string; thumb: string | null }>();
    if (!ids.length) return out;
    const t = TITLE_SQL[kind];
    const list = sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `,
    );
    const res = (await this.db.read.execute(sql`SELECT id::text AS id, ${sql.raw(t.title)} AS title, ${sql.raw(t.thumb)} AS thumb FROM ${sql.raw(t.table)} WHERE id IN (${list})`)) as unknown as {
      rows: { id: string; title: string | null; thumb: string | null }[];
    };
    for (const r of res.rows) out.set(r.id, { title: (r.title ?? '').trim() || '作品', thumb: r.thumb ?? null });
    return out;
  }

  /** the maker's PRIVATE 売上 page: per work, this month and all time */
  async sales(userId: string, now = new Date()): Promise<PouchSalesView> {
    await this.guard(userId);
    const from = jstMonthStart(now);
    const rows = await this.db.read
      .select({
        kind: workPurchases.kind,
        workId: workPurchases.workId,
        sold: sql<number>`count(*)::int`,
        yen: sql<number>`coalesce(sum(${workPurchases.makerJpy}), 0)::int`,
        monthSold: sql<number>`count(*) filter (where ${workPurchases.createdAt} >= ${from})::int`,
        monthYen: sql<number>`coalesce(sum(${workPurchases.makerJpy}) filter (where ${workPurchases.createdAt} >= ${from}), 0)::int`,
        last: sql<Date>`max(${workPurchases.createdAt})`,
      })
      .from(workPurchases)
      .where(eq(workPurchases.makerId, userId))
      .groupBy(workPurchases.kind, workPurchases.workId)
      .orderBy(desc(sql`max(${workPurchases.createdAt})`));
    const byKind = new Map<PlanetWorkKind, string[]>();
    for (const r of rows) byKind.set(r.kind as PlanetWorkKind, [...(byKind.get(r.kind as PlanetWorkKind) ?? []), r.workId]);
    const names = new Map<string, { title: string; thumb: string | null }>();
    for (const [k, ids] of byKind) for (const [id, v] of await this.titles(k, ids)) names.set(`${k}:${id}`, v);
    const works: PouchSaleRow[] = rows.map((r) => {
      const n = names.get(`${r.kind}:${r.workId}`);
      return { kind: r.kind as PlanetWorkKind, workId: r.workId, title: n?.title ?? '作品', thumbUrl: n?.thumb ?? null, sold: Number(r.sold), yen: Number(r.yen), monthSold: Number(r.monthSold), monthYen: Number(r.monthYen) };
    });
    const [w] = await this.db.write.select({ e: wallets.earningsBalanceJpy }).from(wallets).where(eq(wallets.userId, userId));
    return {
      month: jstMonth(now),
      totalYen: works.reduce((s, x) => s + x.yen, 0),
      totalSold: works.reduce((s, x) => s + x.sold, 0),
      monthYen: works.reduce((s, x) => s + x.monthYen, 0),
      monthSold: works.reduce((s, x) => s + x.monthSold, 0),
      earningsYen: Number(w?.e ?? 0),
      works,
    };
  }
}

const short = (s: string) => (s.length > 18 ? `${s.slice(0, 17)}…` : s);
