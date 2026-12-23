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
