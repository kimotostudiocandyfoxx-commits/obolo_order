import type { CoreConfig } from './config';

/**
 * CORS: the web (a different origin from the core) calls with a bearer token in the `authorization` header, so there are no cookies and
 * `access-control-allow-credentials` is never sent. Only origins on the list get any CORS header at all (anything else: the browser blocks).
 *  - always: https://obolo.life, https://www.obolo.life, the Vercel previews of the web project (oboloorder-web*.vercel.app)
 *  - CORE_ENV=test only: http://localhost:<port> and http://127.0.0.1:<port> (the local lab and the iPad on the LAN is NOT included)
 *  - CORS_ORIGINS (comma list) adds exact origins, or `https://*.example.com` (one wildcard label group, https/http as written)
 */
export const BUILTIN_ORIGINS = ['https://obolo.life', 'https://www.obolo.life'];
const PREVIEW_RE = /^https:\/\/oboloorder-web(-[a-z0-9-]+)?\.vercel\.app$/;
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

const escape = (s: string) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
/** `https://*.example.com` -> a regex for one or more DNS labels in place of the star */
function wildcard(p: string): RegExp {
  return new RegExp(`^${p.split('*').map(escape).join('[a-z0-9-]+(\\.[a-z0-9-]+)*')}$`);
}

export interface CorsPolicy {
  allows(origin: string | undefined): boolean;
  readonly methods: string;
  readonly headers: string;
}

export function corsPolicy(cfg: Pick<CoreConfig, 'CORE_ENV' | 'CORS_ORIGINS' | 'devAuth'>): CorsPolicy {
  const extra = cfg.CORS_ORIGINS.split(',').map((x) => x.trim()).filter(Boolean);
  const exact = new Set([...BUILTIN_ORIGINS, ...extra.filter((x) => !x.includes('*'))]);
  const patterns = extra.filter((x) => x.includes('*')).map(wildcard);
  return {
    allows(origin) {
      if (!origin || origin === 'null') return false;
      if (exact.has(origin) || PREVIEW_RE.test(origin) || patterns.some((r) => r.test(origin))) return true;
      return cfg.CORE_ENV === 'test' && LOCAL_RE.test(origin);
    },
    methods: 'GET, POST, PUT, PATCH, DELETE, OPTIONS', // DELETE: unsend, remove a friend, unblock, leave; found missing in stage 4A (a browser preflight refused them)
    headers: ['authorization', 'content-type', 'if-match', 'if-none-match', 'idempotency-key', 'x-request-id', 'x-admin-token', ...(cfg.devAuth ? ['x-dev-user'] : [])].join(', '),
  };
}
