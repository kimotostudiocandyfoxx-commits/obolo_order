/**
 * THE switch (stage 5A): is the new world (the 3D Moon plaza on the real core) the front door of the site?
 *   NEXT_PUBLIC_NEW_WORLD=1 (a BUILD-time env of the web project, default unset = off). It is read in exactly one place, here.
 * Off (default): the old app is the front door; the new world is reachable only with ?core=1 at /enter, /friends, /chat, /me (and the lab pages).
 * On: the core flag is on for everyone (still needs NEXT_PUBLIC_CORE_URL; ?core=0 still turns it off for a browser session), `/` and `/moon` send visitors to /enter.
 * Rollback = unset the env var and redeploy the web (see design/spec/moon-core/ENTRY.md).
 */
export const NEW_WORLD: boolean = process.env.NEXT_PUBLIC_NEW_WORLD === '1';

/** the members' own addresses of the new world (no "lab" in them) */
export const ROUTES = { enter: '/enter', friends: '/friends', chat: '/chat', me: '/me', login: '/login', temple: '/temple' } as const;
