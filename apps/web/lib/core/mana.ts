import { coreRequest, type CoreRes } from './request';

/**
 * The member's mana (stage 6A): balance, history and the avatar's maximum price. Mana is shown in WHOLE mana with at most one decimal (the core counts tenths).
 * One request per call; nothing is cached or logged.
 */
type Net = { baseUrl?: string; fetchImpl?: typeof fetch; token?: () => string | null; devUser?: () => string | null };

export type ManaHistoryItem = { at: number; reason: string; bucket: string; deltaTenths: number; balanceAfterTenths: number; purpose?: string; capped?: boolean };
export type ManaInfo = { totalTenths: number; heldTenths: number; giftTenths: number; gemTenths: number; monthlyTenths: number; operatorTenths: number; history: ManaHistoryItem[] };
export type AvatarPrice = { open: boolean; maxTenths: number; figureMaxTenths: number; head3dMaxTenths: number; marginBps: number; balanceTenths: number; enough: boolean };

export const getMana = (net: Net = {}): Promise<CoreRes<ManaInfo>> => coreRequest('GET', '/v1/me/mana', undefined, net);
export const getAvatarPrice = (net: Net = {}): Promise<CoreRes<AvatarPrice>> => coreRequest('GET', '/v1/me/avatar/price', undefined, net);

/** 880 -> "88", 823 -> "82.3" */
export const manaText = (tenths: number): string => {
  const v = Math.round(tenths) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
};

/** one history row in the app's own words */
export function historyLine(h: ManaHistoryItem): string {
  const n = `${h.deltaTenths > 0 ? '＋' : '−'}${manaText(Math.abs(h.deltaTenths))}`;
  if (h.reason === 'invite_gift') return `しょうたいの ギフト ${n}`;
  if (h.reason === 'settle') return `${h.purpose === 'avatar_head' ? 'アバター（3D）' : h.purpose === 'avatar_figure' ? 'アバター（絵）' : 'つかった'} ${n}${h.capped ? '（さいだいまで）' : ''}`;
  if (h.reason === 'operator_grant') return `プレゼント ${n}`;
  if (h.reason === 'gem_purchase') return `マナジェム ${n}`;
  return `マナ ${n}`;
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
