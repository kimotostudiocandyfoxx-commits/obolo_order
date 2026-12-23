import { coreRequest, type CoreFail, type CoreRes } from './request';

/**
 * Account lifecycle through the core (stage 5C): my account, sessions, re-confirmation, change of login address, delete figure, delete account, report a work.
 * One request per call; nothing is cached or logged. A WRONG code is a 400 (never a 401), so a typo does not drop the login.
 */
type Net = { baseUrl?: string; fetchImpl?: typeof fetch; token?: () => string | null; devUser?: () => string | null };

export type AccountInfo = { emailHint: string | null; createdAt: string; hasFigure: boolean; canConfirm: boolean };
export type SessionItem = { id: string; device: string | null; createdAt: string; lastUsedAt: string | null; current: boolean };
export const REPORT_REASONS = ['spam', 'harassment', 'sexual', 'violence', 'self_harm', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_REASON_JA: Record<ReportReason, string> = { spam: 'めいわくな とうこう', harassment: 'いやな きもちに なる', sexual: 'せいてきな もの', violence: 'ぼうりょく', self_harm: 'じぶんを きずつける', other: 'そのほか' };

export const getAccount = (net: Net = {}): Promise<CoreRes<AccountInfo>> => coreRequest('GET', '/v1/me/account', undefined, net);
export const listSessions = (net: Net = {}): Promise<CoreRes<{ items: SessionItem[] }>> => coreRequest('GET', '/v1/me/sessions', undefined, net);
export const revokeSession = (id: string, net: Net = {}): Promise<CoreRes<void>> => coreRequest('DELETE', `/v1/me/sessions/${id}`, undefined, net);
export const revokeOtherSessions = (net: Net = {}): Promise<CoreRes<{ revoked: number }>> => coreRequest('POST', '/v1/me/sessions/revoke-others', {}, net);
export const logoutEverywhere = (net: Net = {}): Promise<CoreRes<{ revoked: number }>> => coreRequest('POST', '/v1/me/logout-all', {}, net);
export const reauthRequest = (email: string, net: Net = {}): Promise<CoreRes<{ ok: true }>> => coreRequest('POST', '/v1/me/reauth/request', { email: email.trim() }, net);
export const reauthVerify = (email: string, code: string, net: Net = {}): Promise<CoreRes<{ ok: true; validForSeconds: number }>> => coreRequest('POST', '/v1/me/reauth/verify', { email: email.trim(), code: cleanCode(code) }, net);
export const changeEmailRequest = (newEmail: string, net: Net = {}): Promise<CoreRes<{ ok: true }>> => coreRequest('POST', '/v1/me/email/change/request', { newEmail: newEmail.trim() }, net);
export const changeEmailVerify = (newEmail: string, code: string, net: Net = {}): Promise<CoreRes<{ ok: true; emailHint: string; otherSessionsEnded: number }>> => coreRequest('POST', '/v1/me/email/change/verify', { newEmail: newEmail.trim(), code: cleanCode(code) }, net);
export const deleteMyFigure = (net: Net = {}): Promise<CoreRes<{ ok: true; hadFigure: boolean }>> => coreRequest('POST', '/v1/me/figure/delete', {}, net);
export const deleteMyAccount = (net: Net = {}): Promise<CoreRes<{ ok: true; purged: boolean }>> => coreRequest('POST', '/v1/me/delete', { confirm: true }, net);
export const reportWork = (workId: string, reason: ReportReason, detail?: string, alsoBlock?: boolean, net: Net = {}): Promise<CoreRes<{ id: string; blocked: boolean }>> =>
  coreRequest('POST', '/v1/reports/work', { workId, reason, ...(detail?.trim() ? { detail: detail.trim().slice(0, 500) } : {}), ...(alsoBlock ? { alsoBlock: true } : {}) }, net);

export const cleanCode = (s: string): string => s.replace(/\D/g, '').slice(0, 6);
export const isEmailLike = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export type AccountReason = 'confirm' | 'code' | 'wait' | 'busy' | 'network' | 'login' | 'other';
/** the one short reason a screen words itself */
export function accountReason(e: CoreFail): AccountReason {
  if (e.status === 0 || e.code === 'UPSTREAM_UNAVAILABLE') return 'network';
  if (e.code === 'RATE_LIMITED') return 'wait';
  if (e.code === 'UNAUTHENTICATED' || e.code === 'ACCOUNT_DELETED') return 'login';
  if (e.reason === 'reauth_required') return 'confirm';
  if (e.reason === 'invalid_code') return 'code';
  if (e.reason === 'job_running') return 'busy';
  return 'other';
}
export const ACCOUNT_WORDS: Record<AccountReason, string> = {
  confirm: 'もういちど メールを かくにんしてね',
  code: 'コードが ちがうよ',
  wait: 'すこし まってね',
  busy: 'いま つくっている さいちゅうだよ',
  network: 'つながらないよ',
  login: 'ログインしてね',
  other: 'うまく いかなかったよ',
};

/** lost e-mail recovery (not logged in): old address + new address, a code to the NEW one, then the admin decides */
export const recoveryRequest = (oldEmail: string, newEmail: string, net: Net = {}): Promise<CoreRes<{ ok: true }>> => coreRequest('POST', '/v1/auth/recovery/request', { oldEmail: oldEmail.trim(), newEmail: newEmail.trim() }, { ...net, token: () => null });
export const recoveryVerify = (oldEmail: string, newEmail: string, code: string, net: Net = {}): Promise<CoreRes<{ ok: true; next: 'wait_for_admin' }>> => coreRequest('POST', '/v1/auth/recovery/verify', { oldEmail: oldEmail.trim(), newEmail: newEmail.trim(), code: cleanCode(code) }, { ...net, token: () => null });
