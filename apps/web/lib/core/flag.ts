/**
 * The core switch. Default OFF: with it off nothing in lib/core runs, no request is made and the lab is exactly what it was.
 *  - NEXT_PUBLIC_CORE_URL (build time) says where the core is; empty = the core does not exist for this build (always off).
 *  - ?core=1 turns it on for this browser session (sessionStorage keeps it across the lab's own navigations); ?core=0 turns it off and wins.
 *  - ?coreUser=<uuid> (test environment only; the core ignores it anywhere else) names the seeded test viewer for the dev login.
 */
import { newWorldArea } from './newWorldAreas';
export const CORE_URL: string = (process.env.NEXT_PUBLIC_CORE_URL ?? '').replace(/\/+$/, '');
export const CORE_DEV_USER_ENV: string = process.env.NEXT_PUBLIC_CORE_DEV_USER ?? '';
const FLAG_KEY = 'obolo.core';
const USER_KEY = 'obolo.coreUser';

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const safe = <T>(f: () => T, d: T): T => {
  try {
    return f();
  } catch {
    return d;
  }
};
const browserStore = (): Store | null => safe(() => (typeof sessionStorage === 'undefined' ? null : sessionStorage), null);

/** pure: is the core on for this URL query, build URL and stored choice? (also returns what to store) */
export function resolveFlag(o: { url: string; search: string; stored: string | null; newWorld?: boolean }): { on: boolean; store: '1' | '0' | null } {
  if (!o.url) return { on: false, store: null };
  const v = new URLSearchParams(o.search).get('core');
  if (v === '0') return { on: false, store: '0' };
  if (v === '1') return { on: true, store: '1' };
  // the cutover switch (lib/core/newWorld.ts): the new world is the default for everyone; only an explicit ?core=0 (above) or a stored '0' turns it off
  if (o.newWorld ?? newWorldArea('friendsChat3d')) return { on: o.stored !== '0', store: null };
  return { on: o.stored === '1', store: null };
}

/** the flag for the page being shown (reads ?core= once per page load and keeps the choice for the session) */
export function coreActive(o: { url?: string; search?: string; store?: Store | null } = {}): boolean {
  const url = o.url ?? CORE_URL;
  if (!url) return false;
  const store = o.store === undefined ? browserStore() : o.store;
  const search = o.search ?? (typeof window === 'undefined' ? '' : window.location.search);
  const r = resolveFlag({ url, search, stored: store ? safe(() => store.getItem(FLAG_KEY), null) : null });
  if (r.store && store) safe(() => store.setItem(FLAG_KEY, r.store as string), undefined);
  return r.on;
}

/** the test viewer's id for the core's dev login (only ever honoured by a CORE_ENV=test core with dev auth on) */
export function coreDevUser(o: { search?: string; store?: Store | null } = {}): string | null {
  const store = o.store === undefined ? browserStore() : o.store;
  const search = o.search ?? (typeof window === 'undefined' ? '' : window.location.search);
  const q = new URLSearchParams(search).get('coreUser');
  if (q && /^[0-9a-f-]{36}$/i.test(q)) {
    if (store) safe(() => store.setItem(USER_KEY, q), undefined);
    return q;
  }
  const s = store ? safe(() => store.getItem(USER_KEY), null) : null;
  return s ?? (CORE_DEV_USER_ENV || null);
}

/** turns the core on for this browser session (the login page does this, so the chat pages that follow need no `?core=1`); does nothing when the build has no core URL */
export function setCoreFlag(on: boolean, store: Store | null = browserStore()): void {
  if (!CORE_URL || !store) return;
  safe(() => store.setItem(FLAG_KEY, on ? '1' : '0'), undefined);
}
