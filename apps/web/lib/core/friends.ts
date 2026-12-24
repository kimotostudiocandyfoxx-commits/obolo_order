import { coreRequest, type CoreFail, type CoreRes } from './request';

/**
 * Becoming ダチ through the core (stage 4A; FRIENDS.md): I show a one-time code, my friend types it, both are friends at once. Every call is one request; nothing is cached or logged.
 * The ring (my friends) is the chat client's `ring()`; blocking is the chat client's `block()`.
 */
type Net = { baseUrl?: string; fetchImpl?: typeof fetch; token?: () => string | null; devUser?: () => string | null };

export const FRIEND_CODE_LEN = 8;
/** what the person typed -> the characters a code can have (no spaces / hyphen / look-alikes); the core does the real check */
export const cleanFriendCode = (s: string): string => s.normalize('NFKC').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').slice(0, FRIEND_CODE_LEN);
export const showFriendCode = (c: string): string => { const x = cleanFriendCode(c); return x.length > 4 ? `${x.slice(0, 4)}-${x.slice(4)}` : x; };
export const friendCodeComplete = (s: string): boolean => /^[0-9A-HJKMNP-TV-Z]{8}$/.test(cleanFriendCode(s));
/** the code inside a friend LINK is 12 characters; the typed code is 8. `cleanAnyFriendCode` keeps either (the core decides) */
export const FRIEND_LINK_LEN = 12;
export const cleanAnyFriendCode = (s: string): string => s.normalize('NFKC').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').slice(0, FRIEND_LINK_LEN);
export const friendCodeShape = (s: string): boolean => /^(?:[0-9A-HJKMNP-TV-Z]{8}|[0-9A-HJKMNP-TV-Z]{12})$/.test(cleanAnyFriendCode(s));

export const makeFriendCode = (net: Net = {}): Promise<CoreRes<{ code: string; expiresAt: string }>> => coreRequest('POST', '/v1/me/friend-code', {}, net);
export type Redeemed = { friend: { userId: string; displayName: string }; already: boolean };
export const redeemFriendCode = (code: string, net: Net = {}): Promise<CoreRes<Redeemed>> => coreRequest('POST', '/v1/friends/redeem', { code: cleanAnyFriendCode(code) }, net);
export const removeFriend = (userId: string, net: Net = {}): Promise<CoreRes<void>> => coreRequest('DELETE', `/v1/friends/${userId}`, undefined, net);

export type FriendReason = 'invalid' | 'wait' | 'network' | 'login' | 'other';
/** the one short reason a screen words itself */
export function friendReason(e: CoreFail): FriendReason {
  if (e.status === 0 || e.code === 'UPSTREAM_UNAVAILABLE') return 'network';
  if (e.code === 'RATE_LIMITED') return 'wait';
  if (e.code === 'UNAUTHENTICATED') return 'login';
  if (e.code === 'NOT_FOUND' || e.reason === 'invalid_code') return 'invalid';
  return 'other';
}
export const FRIEND_WORDS: Record<FriendReason, string> = {
  invalid: 'コードが ちがうよ',
  wait: 'すこし まってね',
  network: 'つながらないよ',
  login: 'ログインしてね',
  other: 'うまく いかなかったよ',
};

/** seconds / hours left of a code, for the one quiet line under it */
export function leftJa(expiresAt: string, now: number = Date.now()): string {
  const m = Math.max(0, Math.round((Date.parse(expiresAt) - now) / 60_000));
  return m >= 90 ? `あと ${Math.round(m / 60)}じかん` : `あと ${m}ふん`;
}
