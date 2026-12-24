import { coreRequest, type CoreFail, type CoreRes } from './request';
import { cleanAnyFriendCode, friendCodeShape } from './friends';
import type { MemberLookInput } from './memberLook';

/**
 * Friend LINKS (the default way two members become ダチ; design/spec/moon-core/FRIENDS.md): https://<web>/f/<token>. Opening the link only LOOKS (the core's preview never spends it);
 * the one confirm button spends it. This file: the link text rules (pure, tested), the member's own link calls, the look, and the small remembered target for the sign-in round trip.
 */
type Net = { baseUrl?: string; fetchImpl?: typeof fetch; token?: () => string | null; devUser?: () => string | null };

export const FRIEND_PAGE = '/f';
export const FRIEND_NEW_PATH = '/friends/new';
export const friendPagePath = (token: string): string => `${FRIEND_PAGE}/${cleanAnyFriendCode(token)}`;

/**
 * What a person pasted or what the address holds -> the code inside it, or null. Takes a whole link (any host, with or without a query, inside a longer message), a path (/f/XXXX...),
 * or a bare code (any case, with or without hyphens / spaces; 12 characters of a link or the 8 of a typed code).
 */
export function friendTokenFrom(input: string): string | null {
  const t = (input ?? '').normalize('NFKC').trim();
  if (!t) return null;
  const m = /\/f\/([0-9A-Za-z-]{8,20})(?![0-9A-Za-z-])/.exec(t);
  const raw = m ? m[1] : /^[0-9A-Za-z\s-]{8,24}$/.test(t) ? t : '';
  if (!raw) return null;
  const c = raw.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^(?:[0-9A-HJKMNP-TV-Z]{8}|[0-9A-HJKMNP-TV-Z]{12})$/.test(c) ? c : null;
}

/** the path the sign-in page may return to (its `next` takes a plain path) */
export const isFriendPath = (p: string | null | undefined): boolean => /^\/f\/[0-9A-Z]{8,12}$/.test(p ?? '');

export type LinkOwner = MemberLookInput & { userId: string; displayName: string };
export type LinkPreview = { valid: boolean; self: boolean; alreadyFriends: boolean; owner: LinkOwner | null };
export type MyLink = { link: string | null; expiresAt: string | null };

export const friendLinks = {
  mine: (net: Net = {}): Promise<CoreRes<MyLink>> => coreRequest('GET', '/v1/me/friend-link', undefined, net),
  make: (net: Net = {}): Promise<CoreRes<{ link: string; expiresAt: string }>> => coreRequest('POST', '/v1/me/friend-link', {}, net),
  /** a look only: the code travels in the body (never in an address that a server logs) */
  look: (code: string, net: Net = {}): Promise<CoreRes<LinkPreview>> => coreRequest('POST', '/v1/friends/preview', { code: cleanAnyFriendCode(code) }, net),
};

export type LinkScreen = 'confirm' | 'self' | 'already' | 'invalid' | 'wait' | 'offline' | 'login';
/** which calm screen a look leads to (blocked, spent, expired, unknown and malformed are all 'invalid' by design) */
export function screenOf(r: CoreRes<LinkPreview>): LinkScreen {
  if (!r.ok) return linkFail(r.error);
  const v = r.value;
  if (v.self) return 'self';
  if (!v.valid || !v.owner) return 'invalid';
  return v.alreadyFriends ? 'already' : 'confirm';
}
export function linkFail(e: CoreFail): LinkScreen {
  if (e.status === 0 || e.code === 'UPSTREAM_UNAVAILABLE' || e.status >= 500) return 'offline';
  if (e.code === 'UNAUTHENTICATED' || e.status === 401) return 'login';
  if (e.code === 'RATE_LIMITED' || e.status === 429) return 'wait';
  return 'invalid';
}

const KEY = 'obolo.friendlink.pending';
const LIFE = 30 * 60_000;
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const ss = (): Store | null => { try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; } };
/** the link a not-yet-signed-in member opened: kept in this tab for 30 minutes so the sign-in round trip (and a reload of it) comes back to the same page. The address (?next=) is the main way; this is the second. */
export const pendingFriend = {
  set(token: string, now: number = Date.now(), store: Store | null = ss()): void { try { store?.setItem(KEY, JSON.stringify({ t: cleanAnyFriendCode(token), at: now })); } catch { /* private mode */ } },
  get(now: number = Date.now(), store: Store | null = ss()): string | null {
    try { const v = JSON.parse(store?.getItem(KEY) ?? 'null') as { t?: string; at?: number } | null; return v && typeof v.t === 'string' && typeof v.at === 'number' && now - v.at < LIFE && friendCodeShape(v.t) ? cleanAnyFriendCode(v.t) : null; } catch { return null; }
  },
  clear(store: Store | null = ss()): void { try { store?.removeItem(KEY); } catch { /* private mode */ } },
};
