const KEY = 'obolo.token';

/** Session token (opaque, server-side session in Redis). localStorage keeps it working in PWA + future native shells. */
export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  set(t: string) {
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* private mode */
    }
  },
  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  },
  /**
   * The server answered 401 to a call that carried a token: the session is gone (R22 playtest 2026-11-29 — the screen
   * went silently back to the look panel). The token is dropped and the page is told once, so it can ask to log in
   * again (components/SessionLostHost) instead of looping.
   */
  lost() {
    const had = this.get();
    this.clear();
    if (had && typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_LOST));
  },
};

export const SESSION_LOST = 'obolo:session-lost';
