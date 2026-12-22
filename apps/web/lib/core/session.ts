/**
 * The core login session on this device.
 *
 * STORAGE CHOICE (stage 1, local): the bearer token lives in localStorage under its OWN key (`obolo.core.session`), never the old API's `obolo.token`.
 * Why not an httpOnly cookie: the core is a different origin in dev (127.0.0.1:8081 vs localhost:<web port>) and sets no cookies (it speaks `Authorization: Bearer`),
 * and a cross-site cookie would need SameSite=None + Secure + CORS credentials, which a local http setup cannot do. Why not memory only: a reload would log the member out.
 * What this costs: script running on the page can read it (XSS). Mitigations: the lab pages ship no third-party script, the token is a 30-day opaque session the core can revoke
 * (POST /v1/auth/logout does), it is dropped on logout, on a 401 and when it has expired, and it is never written to a log, a URL or an error message.
 * Later (deployed): serve web and core under one site and move the token to an httpOnly SameSite=Lax cookie set by the core; only this module and the request helper change.
 */
export type CoreSession = { token: string; expiresAt: string; userId: string };
const KEY = 'obolo.core.session';
export const CORE_SESSION_CHANGED = 'obolo:core-session';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const browser = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
const notify = () => { try { if (typeof window !== 'undefined') window.dispatchEvent(new Event(CORE_SESSION_CHANGED)); } catch { /* */ } };

/** pure: parse a stored value; null when it is missing, malformed or past `expiresAt` */
export function parseSession(raw: string | null, now: number = Date.now()): CoreSession | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<CoreSession>;
    if (typeof v.token !== 'string' || v.token.length < 16 || typeof v.userId !== 'string' || typeof v.expiresAt !== 'string') return null;
    const t = Date.parse(v.expiresAt);
    if (!Number.isFinite(t) || t <= now) return null;
    return { token: v.token, expiresAt: v.expiresAt, userId: v.userId };
  } catch { return null; }
}

export const coreSession = {
  get(store: Store | null = browser(), now: number = Date.now()): CoreSession | null {
    if (!store) return null;
    try { const s = parseSession(store.getItem(KEY), now); if (!s && store.getItem(KEY)) store.removeItem(KEY); return s; } catch { return null; }
  },
  token(): string | null { return this.get()?.token ?? null; },
  set(s: CoreSession, store: Store | null = browser()): void { try { store?.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: the login lasts until reload only if the page keeps it */ } notify(); },
  clear(store: Store | null = browser()): void { try { store?.removeItem(KEY); } catch { /* */ } notify(); },
};
