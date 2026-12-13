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
 * OBOLO's share of a sale in basis points (the 92/8 rule of @obolo/ledger, PLATFORM_FEE_BPS). The platform share is
 * floored, so of 8 yen it is 0 — the maker gets all 8. Configurable: POUCH_FEE_BPS in the API's config.
 */
export const POUCH_FEE_BPS_DEFAULT = 800;
/** a work for sale not bought plays this many seconds as its 予告 (trailer), then stops on 〔8円で観る〕 */
export const POUCH_TRAILER_SECONDS = 15;
/** purchases a day per member (abuse guard; a real member never comes near it) */
export const POUCH_BUYS_PER_DAY = 88;
/** under 15 (by birth year): at most this much of the pouch on works a calendar month (Japan time) */
export const POUCH_UNDER15_MONTHLY_BUY_MAX_JPY = 888;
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
  /** under 15: what is left of this month's work buying (null = no cap) */
  monthLeftYen: number | null;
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
  under15Cap: `15さい未満の人は、1か月に${POUCH_UNDER15_MONTHLY_BUY_MAX_JPY}円分までしか買えないよ。来月になったら、また買えるよ`,
  off: 'ポーチはまだ準備中だよ',
  confirmFirst: (yen: number = WORK_PRICE_JPY) => `ポーチから${yen}円を使って観るよ。次からはワンタップで買えるよ`,
} as const;
