import { coreRequest, type CoreRes } from './request';

/**
 * Member-issued invite links (「ともだちを よぶ」). The core exposes these routes only while INVITE_MEMBER_ENABLED is on; with it off every call is a 404 and the screen offers nothing.
 * The core derives the link from the invite, so a reload shows it again while it is open; it is never written to storage here.
 */
export type MemberInvite = { id: string; state: 'open' | 'used' | 'expired' | 'revoked'; createdAt: string; expiresAt: string | null; usedAt: string | null; link?: string };
export type MemberInvites = { items: MemberInvite[]; remaining: number; canMake: boolean };
type Net = { baseUrl?: string; fetchImpl?: typeof fetch };

export const memberInvites = {
  list: (net: Net = {}): Promise<CoreRes<MemberInvites>> => coreRequest('GET', '/v1/me/invites', undefined, net),
  make: (net: Net = {}): Promise<CoreRes<{ id: string; link: string; expiresAt: string }>> => coreRequest('POST', '/v1/me/invites', {}, net),
  revoke: (id: string, net: Net = {}): Promise<CoreRes<{ ok: true }>> => coreRequest('POST', `/v1/me/invites/${id}/revoke`, {}, net),
};

/** is the feature on for this core? (a 404 = off; a network failure is not "off", the caller keeps what it had) */
export const featureOff = (r: CoreRes<unknown>): boolean => !r.ok && r.error.status === 404;
export const INVITE_WORDS = { limit: 'もう つくれないよ', one_open: 'いまの リンクが のこってるよ', network: 'つながらないよ', other: 'うまく いかなかったよ' } as const;
export const makeWords = (r: CoreRes<unknown>): string => (r.ok ? '' : r.error.status === 0 ? INVITE_WORDS.network : r.error.reason === 'limit' ? INVITE_WORDS.limit : r.error.reason === 'one_open' ? INVITE_WORDS.one_open : INVITE_WORDS.other);
