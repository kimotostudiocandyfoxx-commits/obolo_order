import { coreRequest, type CoreRes } from './request';

/**
 * The member's mana (stage 6A): balance, history and the avatar's maximum price. Mana is shown in WHOLE mana with at most one decimal (the core counts tenths).
 * One request per call; nothing is cached or logged.
 */
type Net = { baseUrl?: string; fetchImpl?: typeof fetch; token?: () => string | null; devUser?: () => string | null };

export type ManaHistoryItem = { at: number; reason: string; bucket: string; deltaTenths: number; balanceAfterTenths: number; purpose?: string; capped?: boolean; /** mana that went back to the balance (a settle / a job that delivered nothing) */ returnedTenths?: number };
/** mana that ends on one Japan day. All numbers come from the core (its clock, its months); the web never counts months itself. */
export type ExpiryItem = { at: number; tenths: number; days: number; warn: number | null };
export type ExpiryInfo = { months: number; warnDays: number[]; now: number; soon: ExpiryItem[]; dates: number; warnTenths: number; warn: number | null };
export type ManaInfo = { totalTenths: number; heldTenths: number; giftTenths: number; gemTenths: number; monthlyTenths: number; operatorTenths: number; history: ManaHistoryItem[]; expiry?: ExpiryInfo };
export type AvatarPrice = { open: boolean; maxTenths: number; figureMaxTenths: number; head3dMaxTenths: number; marginBps: number; balanceTenths: number; enough: boolean; note?: string; expiry?: ExpiryInfo };
export type ManaHistoryPage = { items: ManaHistoryItem[]; total: number; hasMore: boolean; heldTenths: number; totalTenths: number };

export const getMana = (net: Net = {}): Promise<CoreRes<ManaInfo>> => coreRequest('GET', '/v1/me/mana', undefined, net);
export const getAvatarPrice = (net: Net = {}): Promise<CoreRes<AvatarPrice>> => coreRequest('GET', '/v1/me/avatar/price', undefined, net);
export const getManaHistory = (o: { limit?: number; offset?: number } = {}, net: Net = {}): Promise<CoreRes<ManaHistoryPage>> => coreRequest('GET', `/v1/me/mana/history?limit=${o.limit ?? 30}&offset=${o.offset ?? 0}`, undefined, net);
export const getManaExpiry = (net: Net = {}): Promise<CoreRes<ExpiryInfo & { items: ExpiryItem[] }>> => coreRequest('GET', '/v1/me/mana/expiry', undefined, net);

/** 880 -> "88", 823 -> "82.3" */
export const manaText = (tenths: number): string => {
  const v = Math.round(tenths) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
};

const AVATAR_PARTS: Record<string, string> = { avatar_figure: '（絵）', avatar_head: '（3D）' };
/** the reason of one history row, in simple Japanese (no jargon) */
export function reasonJa(h: Pick<ManaHistoryItem, 'reason' | 'purpose'>): string {
  const part = h.purpose ? AVATAR_PARTS[h.purpose] : undefined;
  switch (h.reason) {
    case 'invite_gift': return 'しょうたいで もらった';
    case 'operator_grant': return 'うんえいから もらった';
    case 'gem_purchase': return 'かった';
    case 'monthly_grant': case 'test_grant': return 'もらった';
    case 'settle': return part ? `アバターを つくった${part}` : 'つかった';
    case 'hold_release': return part ? 'つくれなかった（もどった）' : 'できなかった（もどった）';
    case 'making': return 'つかった';
    case 'storage': return 'ほぞんに つかった';
    case 'work_purchase': return 'さくひんに つかった';
    case 'making_refund': case 'seller_leaves': case 'refund': return 'もどった';
    case 'order_refund': return 'はらいもどし';
    case 'expire': case 'expiry_reset': return 'なくなった';
    default: return 'マナの うごき';
  }
}
/** +88 / −5.7 / 0 (full-width sign like the rest of the app) */
export const amountText = (tenths: number): string => (tenths === 0 ? '0' : `${tenths > 0 ? '＋' : '−'}${manaText(Math.abs(tenths))}`);

const jst = (ms: number) => new Date(ms + 9 * 3_600_000);
/** 「1がつ 5にち」 in Japan time */
export const dateJa = (ms: number): string => { const d = jst(ms); return `${d.getUTCMonth() + 1}がつ ${d.getUTCDate()}にち`; };
/** short date and time for a row: 「1/5 21:04」 in Japan time */
export const dateTimeShort = (ms: number): string => { const d = jst(ms); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };

export type RowView = { title: string; amount: string; when: string; balance: string; note: string | null; plus: boolean };
/** one history row as the screen draws it */
export function rowView(h: ManaHistoryItem): RowView {
  const back = h.returnedTenths && h.returnedTenths > 0 ? `${manaText(h.returnedTenths)} マナは もどったよ` : null;
  return { title: reasonJa(h), amount: amountText(h.deltaTenths), when: dateTimeShort(h.at), balance: `のこり ${manaText(h.balanceAfterTenths)}`, note: h.reason === 'settle' || h.reason === 'hold_release' ? back : h.capped ? 'さいだいまで' : null, plus: h.deltaTenths > 0 };
}

/** 「このぶん 20 マナは 1がつ 5にち に なくなるよ」 */
export const expiryLine = (e: Pick<ExpiryItem, 'at' | 'tenths'>): string => `このぶん ${manaText(e.tenths)} マナは ${dateJa(e.at)} に なくなるよ`;
/** the standing note under every place that talks about mana; the months come from the core */
export const expiryNote = (months: number): string => `マナは かった（もらった）ひから ${months}かげつで なくなるよ`;

/** the quiet one-line banner: shown when something ends within the widest warning step (14 / 7 / 3 / 1 days) and this step was not dismissed yet. `dismissed` = the keys already closed. */
export function bannerFor(e: ExpiryInfo | undefined, dismissed: ReadonlySet<string>): { key: string; text: string } | null {
  if (!e || e.warn === null) return null;
  const near = e.soon.filter((s) => s.warn !== null);
  if (near.length === 0) return null;
  const first = near[0];
  const key = `${first.at}:${e.warn}`;
  if (dismissed.has(key)) return null;
  const n = manaText(e.warnTenths);
  const text = first.days <= 0 ? `${n} マナが きょう なくなるよ` : first.days === 1 ? `${n} マナが あした（${dateJa(first.at)}）に なくなるよ` : `${n} マナが ${dateJa(first.at)} に なくなるよ（あと ${first.days}にち）`;
  return { key, text };
}
const DISMISS_KEY = 'obolo.mana.expiry.dismissed';
export function readDismissed(): Set<string> { try { return new Set(JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '[]') as string[]); } catch { return new Set(); } }
export function dismiss(key: string): void { try { const s = readDismissed(); s.add(key); localStorage.setItem(DISMISS_KEY, JSON.stringify([...s].slice(-40))); } catch { /* storage may be off */ } }

/** a short history word (kept for the older lines of the chip detail) */
export function historyLine(h: ManaHistoryItem): string {
  return `${reasonJa(h)} ${amountText(h.deltaTenths)}`;
}

/**
 * The avatar's settle lines for the balance chip's detail (stage 6A): what was really charged for the figure / the 3D head and what went back to the balance (the maximum that was held minus the charge).
 * A hold is never shown; only a finished settle is. `maxOf` gives each part's held maximum (the price DTO's figure / head numbers); unknown = no "back" figure.
 */
export type SettleLine = { key: string; label: string; chargedTenths: number; backTenths: number | null; balanceAfterTenths: number };
export function settleLines(history: ManaHistoryItem[], maxOf: { figure: number; head: number }): SettleLine[] {
  return history
    .filter((h) => h.reason === 'settle' && h.deltaTenths < 0)
    .map((h) => {
      const part = h.purpose === 'avatar_head' ? 'head' : h.purpose === 'avatar_figure' ? 'figure' : null;
      const max = part ? maxOf[part] : 0;
      const charged = -h.deltaTenths;
      return { key: `${h.at}:${h.purpose ?? ''}`, label: part === 'head' ? 'アバター（3D）' : part === 'figure' ? 'アバター（絵）' : 'つかった', chargedTenths: charged, backTenths: part && max >= charged ? max - charged : null, balanceAfterTenths: h.balanceAfterTenths };
    });
}
/** the balance screens say "short" when the maximum is not covered (the price card's own `enough`) */
export const isShort = (p: Pick<AvatarPrice, 'open' | 'enough'> | null | undefined): boolean => !!p && p.open && !p.enough;
