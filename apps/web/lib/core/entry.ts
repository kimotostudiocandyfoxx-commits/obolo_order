/**
 * The new world's front door (stage 5A): where does a visitor of /lab/enter go? Pure (tested); the page only asks the browser and the core and feeds the answers in.
 *   - the core flag is off (no ?core=1 and nothing stored, or the build has no core URL) -> 'off': a quiet note, nothing is requested, the old app is untouched
 *   - not signed in -> 'login' (/lab/login: はじめて / おかえり), which comes back here
 *   - signed in, profile not complete -> 'profile' (the login page runs the profile flow for a signed-in incomplete account and comes back here)
 *   - signed in, profile complete -> 'plaza' (the 3D Moon with the real friend ring)
 *   - the core does not answer (network / 5xx) -> 'offline': a calm message and a retry, never a crash and never a dummy world
 */
export type EntryProbe = {
  active: boolean;
  signedIn: boolean;
  /** the answer of GET /v1/me/profile: null = not asked yet */
  profile: { ok: true; complete: boolean } | { ok: false; code: string } | null;
};
export type EntryRoute = 'off' | 'login' | 'profile' | 'plaza' | 'offline' | 'checking';

export function entryRoute(p: EntryProbe): EntryRoute {
  if (!p.active) return 'off';
  if (!p.signedIn) return 'login';
  if (!p.profile) return 'checking';
  if (p.profile.ok) return p.profile.complete ? 'plaza' : 'profile';
  return p.profile.code === 'UNAUTHENTICATED' ? 'login' : 'offline';
}

import { ROUTES } from './newWorld';
/** this page's own path: the login page's `next` takes a plain path (no query) and the core flag is kept for the browser session by the login */
export const ENTER_PATH = ROUTES.enter;
export const loginUrl = (): string => `${ROUTES.login}?next=${ENTER_PATH}`;

/** the places the front door's navigation leads to (all core-flagged pages of the lab; each has its own way back to the plaza) */
export const NAV_ITEMS = ['plaza', 'dachi', 'chat', 'bluena', 'profile', 'temple'] as const;
export type NavItem = (typeof NAV_ITEMS)[number];
export const NAV_LABEL: Record<NavItem, string> = { plaza: 'ひろば', dachi: 'ダチ', chat: 'チャット', bluena: 'ブルーナ', profile: 'プロフィール', temple: 'ほんぶへ' };
/** where an item goes by a page change (plaza / chat / bluena act inside the plaza and have no page) */
export const NAV_PAGE: Partial<Record<NavItem, string>> = { dachi: ROUTES.friends, temple: ROUTES.temple };
