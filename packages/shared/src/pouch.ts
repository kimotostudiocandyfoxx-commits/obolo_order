/**
 * Client 2026-12-13 (design/pouch/DESIGN.md): the ポーチ — one place for a member's money, and the 8-yen market.
 *
 *  - The pouch IS the mana wallet (wallets.mana_balance, Ledger A): 1 mana = 1 yen already (MANA_GEMS), so the pouch shows
 *    one number in 円 and its チャージ are the gems. Making spends it as マナ; buying a work spends 8 of it. Nothing new is
 *    money-like: the same 自家型前払式支払手段, never cash, never to another member (@obolo/ledger §3.2).
 *  - Every public work can be put on sale by its maker at ONE fixed price, WORK_PRICE_JPY. No other price exists.
 *  - The maker's 売上 is Ledger B (earnings, JPY), credited by OBOLO as 'work_sale' — a separate balance from the pouch.
 *    Paying 売上 out is not built yet (needs the lawyer / tax checks in the design).
 *  - 売上 are PRIVATE (client 2026-12-13): nobody but the maker ever sees how many bought a work — not on works, shelves,
 *    trips or profiles. A sale is a quiet private notice (「『〇〇』が売れました」); no fanfare.
 *  - Behind a switch: POUCH=on (everyone) or a tester's own 〔ポーチ〕 (sys.pouch). Off: no prices, nothing for sale.
 */
import { z } from 'zod';
import { PLANET_WORK_KINDS, type PlanetWorkKind } from './flying';

/** the one price of every work for sale (yen = mana). Change it here only. */
export const WORK_PRICE_JPY = 8;
/**
 * OBOLO's share of a sale in basis points. Client 2026-12-13: 0 — the maker gets all 8 yen. Configurable: POUCH_FEE_BPS
 * in the API's config.
 */
export const POUCH_FEE_BPS_DEFAULT = 0;
/** a work for sale not bought plays this many seconds as its 予告 (trailer), then stops on 〔8円で観る〕 */
export const POUCH_TRAILER_SECONDS = 15;
/** purchases a day per member (abuse guard; a real member never comes near it) */
export const POUCH_BUYS_PER_DAY = 88;
/**
 * Client 2026-12-13, by age (birth year, the same year-difference the app uses everywhere):
 *  - under POUCH_MARKET_MIN_AGE (elementary school): NO market at all — can't buy, can't sell, never sees 8円 buttons; works
 *    for sale never come to them on trips, and a theater shows such a work's 予告 only.
 *  - POUCH_MARKET_MIN_AGE..POUCH_JUNIOR_MAX_AGE (junior high): may buy, and may SELL only after a guardian said yes
 *    (pouch_state.guardian_consent_at; the real flow comes later).
 *  - older (or no birth year yet): the whole market.
 * Monthly limits by school age (client 2026-12-13, monthlyPayCapOf in ./pay): 888 yen junior high and younger, 8,888 high
 * school, none for adults — on チャージ (paying in) and on spending from the pouch (works + mana for making) alike, over
 * each member's OWN monthly cycle (capCycle: their mana refill day — the Eclipse renewal, else the account's first day;
 * never the calendar month), so an older balance can't get round it. Incoming 売上 are never capped.
 */
export const POUCH_MARKET_MIN_AGE = 13;
export const POUCH_JUNIOR_MAX_AGE = 15;
/** what of the market a member may use: 'none' (under 13), 'junior' (13–15), 'open' */
export type PouchMarket = 'none' | 'junior' | 'open';
export function pouchMarketOf(birthYear: number | null | undefined, now = new Date()): PouchMarket {
  if (!birthYear) return 'open';
  const age = now.getFullYear() - birthYear;
  if (age < POUCH_MARKET_MIN_AGE) return 'none';
  if (age <= POUCH_JUNIOR_MAX_AGE) return 'junior';
  return 'open';
}
/** may this member put works on sale? (junior high: only with a guardian's yes) */
export function pouchCanSell(market: PouchMarket, guardianConsent: boolean): boolean {
  return market === 'open' || (market === 'junior' && guardianConsent);
}
/** the per-account tester switch (kept in onboarding JSON, like sys.acPersona) */
export const POUCH_SWITCH_KEY = 'sys.pouch';

/** is the pouch on for this member? the server's switch, or a tester's own */
export function pouchOn(o: { tester: boolean; flag: string | null | undefined }, server: 'on' | 'off' | undefined): boolean {
  if (server === 'on') return true;
  return o.tester && o.flag === '1';
}

export const PouchBuyBody = z.object({ kind: z.enum(PLANET_WORK_KINDS), workId: z.string().uuid(), /** the first time: the member said yes to buying from the pouch (remembered) */ confirm: z.boolean().optional() });
export type PouchBuyBody = z.infer<typeof PouchBuyBody>;
export const PouchPriceBody = z.object({ kind: z.enum(PLANET_WORK_KINDS), workId: z.string().uuid(), paid: z.boolean() });
export type PouchPriceBody = z.infer<typeof PouchPriceBody>;
/** the test charge (testers only, no money): one of the gem ids */
/** testers only, until the real 「保護者の同意」 flow exists: set or clear one's own guardian consent */
export const PouchGuardianBody = z.object({ on: z.boolean() });
export type PouchGuardianBody = z.infer<typeof PouchGuardianBody>;
export const PouchTestChargeBody = z.object({ gem: z.enum(['gem88', 'gem888', 'gem8888']) });
export type PouchTestChargeBody = z.infer<typeof PouchTestChargeBody>;

export type PouchHistoryKind = 'charge' | 'buy' | 'make' | 'gift' | 'sale' | 'other';
export interface PouchHistoryRow {
  at: string;
  kind: PouchHistoryKind;
  /** + into the pouch / − out of it (yen); a sale's row is the 売上 side */
  yen: number;
  /** what it was, in a few words (a work's title when it is one) */
  label: string;
}

export interface PouchView {
  on: boolean;
  /** what is in the pouch (yen = mana) */
  yen: number;
  /** 売上: what your works earned (Ledger B), not in the pouch — PRIVATE, only ever shown to you */
  earningsYen: number;
  /** works of yours sold, all told (private) */
  sales: number;
  /** this member has said yes to buying from the pouch once (then one tap) */
  buyConfirmed: boolean;
  /** under 18: what is left of this month's spending from the pouch (works + making; null = no cap — adults) */
  monthLeftYen: number | null;
  /** under 18: what is left of this month's チャージ (null = no cap) */
  chargeLeftYen: number | null;
  /** client 2026-12-13: when this member's monthly cycle ends (their next mana refill) — ISO; the limits run on it */
  cycleEndsAt: string;
  /** what of the market this member may use (client 2026-12-13): 'none' under 13, 'junior' 13–15, 'open' */
  market: PouchMarket;
  /** a guardian said yes (junior high: needed to sell) */
  guardianConsent: boolean;
  /** may put works on sale now */
  canSell: boolean;
  history: PouchHistoryRow[];
}

/** one work on the maker's PRIVATE 売上 page */
export interface PouchSaleRow {
  kind: PlanetWorkKind;
  workId: string;
  title: string;
  thumbUrl: string | null;
  sold: number;
  yen: number;
  monthSold: number;
  monthYen: number;
}
/** the maker's PRIVATE 売上 page: this month and all time, per work */
export interface PouchSalesView {
  /** 'YYYY-MM' (Japan time) */
  month: string;
  totalYen: number;
  totalSold: number;
  monthYen: number;
  monthSold: number;
  /** 売上 still held (Ledger B balance) */
  earningsYen: number;
  works: PouchSaleRow[];
}

export interface PouchBuyResult {
  yen: number;
  owned: true;
  /** already yours (bought before): nothing was taken */
  repeat: boolean;
}

/** the app's words (easy Japanese, PROVISIONAL wording) */
export const POUCH_WORDS = {
  name: 'ポーチ',
  charge: 'チャージ',
  earnings: '売上',
  thisMonth: '今月',
  allTime: 'これまで',
  sold: (n: number) => `${n}回売れた`,
  buy: (yen: number = WORK_PRICE_JPY) => `${yen}円で観る`,
  trailer: '予告',
  short: 'ポーチのお金が足りないよ。チャージしてね',
  own: '自分の作品は買えないよ',
  notForSale: 'この作品は売っていないよ',
  gone: 'この作品は今は観られないよ',
  tooMany: '今日はもう買えないよ。また明日ね',
  monthCap: 'この1か月に使えるのは、ここまでだよ。次にマナがふえる日になったら、また使えるよ',
  /** the limit left until the member's next refill day: 「〇月〇日までに あと〇〇円」 */
  monthLeft: (yen: number = 0, until?: string) => {
    const d = until ? new Date(until) : null;
    const day = d ? `${new Date(d.getTime() + 9 * 3600_000).getUTCMonth() + 1}月${new Date(d.getTime() + 9 * 3600_000).getUTCDate()}日までに ` : '次にふえる日まで ';
    return `${day}あと${yen.toLocaleString('ja-JP')}円`;
  },
  noMarket: '作品の売り買いは、中学生になってからできるよ',
  needConsent: '作品を売るには、保護者の同意が必要だよ',
  consentStep: '保護者の同意',
  consentSoon: '保護者の同意は、もうすぐここからできるようになるよ',
  consentDone: '保護者の同意ずみ。作品を売れるよ',
  trailerOnly: 'この作品は予告だけ観られるよ',
  off: 'ポーチはまだ準備中だよ',
  confirmFirst: (yen: number = WORK_PRICE_JPY) => `ポーチから${yen}円を使って観るよ。次からはワンタップで買えるよ`,
} as const;
