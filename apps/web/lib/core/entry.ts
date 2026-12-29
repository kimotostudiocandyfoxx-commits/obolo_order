/**
 * The new world's front door (stage 5A): where does a visitor of /lab/enter go? Pure (tested); the page only asks the browser and the core and feeds the answers in.
 *   - the core flag is off (no ?core=1 and nothing stored, or the build has no core URL) -> 'off': a quiet note, nothing is requested, the old app is untouched
 *   - not signed in -> 'login' (/lab/login: はじめて / おかえり), which comes back here
 *   - signed in, profile not complete (a new account), OR complete but the start story was left unfinished on this device (`resume`) -> 'start' (the temple start, /temple/start: gate, MONBAN's reception, fitting room, rocket; lib/temple/fp/entry.ts)
 *   - signed in, profile complete -> 'plaza' (the 3D Moon with the real friend ring)
 *   - the core does not answer (network / 5xx) -> 'offline': a calm message and a retry, never a crash and never a dummy world
 */
export type EntryProbe = {
  active: boolean;
  signedIn: boolean;
  /** the answer of GET /v1/me/profile: null = not asked yet */
  profile: { ok: true; complete: boolean; /** the start story of this member was left unfinished on this device (entryDecision) */ resume?: boolean } | { ok: false; code: string } | null;
};
export type EntryRoute = 'off' | 'login' | 'start' | 'plaza' | 'offline' | 'checking';

export function entryRoute(p: EntryProbe): EntryRoute {
  if (!p.active) return 'off';
  if (!p.signedIn) return 'login';
  if (!p.profile) return 'checking';
  if (p.profile.ok) return p.profile.complete && !p.profile.resume ? 'plaza' : 'start';
  return p.profile.code === 'UNAUTHENTICATED' ? 'login' : 'offline';
}

import { ROUTES } from './newWorld';
/** this page's own path: the login page's `next` takes a plain path (no query) and the core flag is kept for the browser session by the login */
export const ENTER_PATH = ROUTES.enter;
export const loginUrl = (): string => `${ROUTES.login}?next=${ENTER_PATH}`;
/** the temple start (new members, resume, and the 「きがえる」 revisit with ?revisit=1) */
export const START_PATH = '/temple/start';

/** the places the front door's navigation leads to (all core-flagged pages of the lab; each has its own way back to the plaza) */
export const NAV_ITEMS = ['plaza', 'dachi', 'chat', 'bluena', 'profile', 'temple'] as const;
export type NavItem = (typeof NAV_ITEMS)[number];
export const NAV_LABEL: Record<NavItem, string> = { plaza: 'ひろば', dachi: 'ダチ', chat: 'チャット', bluena: 'ブルーナ', profile: 'プロフィール', temple: 'ほんぶへ' };
/** where an item goes by a page change (plaza / chat / bluena act inside the plaza and have no page) */
export const NAV_PAGE: Partial<Record<NavItem, string>> = { dachi: ROUTES.friends, temple: ROUTES.temple };
