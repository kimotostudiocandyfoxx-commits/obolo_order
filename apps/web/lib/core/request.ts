import { CORE_URL, coreDevUser } from './flag';
import { coreSession } from './session';

/** a core answer that was not 2xx, or no answer at all (status 0). `field` / `reason` come from the core's `details`; `message` is never shown. */
export type CoreFail = { status: number; code: string; field?: string; reason?: string; retryAfter?: number };
export type CoreRes<T> = { ok: true; value: T; /** the HTTP status (200 / 201 / 204) */ status?: number } | { ok: false; error: CoreFail };

type Opts = { baseUrl?: string; fetchImpl?: typeof fetch; token?: () => string | null; timeoutMs?: number; devUser?: () => string | null; /** extra request headers (Idempotency-Key, If-Match) */ headers?: Record<string, string> };

/** one JSON request to the core with the member's bearer token. A 401 on a request that carried a token drops the stored session (it is gone or expired). Never logs the token or the body. */
export async function coreRequest<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, o: Opts = {}): Promise<CoreRes<T>> {
  const base = (o.baseUrl ?? CORE_URL).replace(/\/+$/, '');
  if (!base) return { ok: false, error: { status: 0, code: 'UPSTREAM_UNAVAILABLE' } };
  const doFetch = o.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const headers: Record<string, string> = { accept: 'application/json' };
  const token = (o.token ?? (() => coreSession.token()))();
  if (token) headers.authorization = `Bearer ${token}`;
  // the test viewer's dev login (?coreUser=, honoured only by a CORE_ENV=test core with dev auth on) when the caller names no other
  const dev = (o.devUser ?? (() => coreDevUser()))();
  if (dev) headers['x-dev-user'] = dev;
  if (o.headers) Object.assign(headers, o.headers);
  if (body !== undefined) headers['content-type'] = 'application/json';
  let res: Response;
  try {
    res = await doFetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(o.timeoutMs ?? 12_000) : undefined });
  } catch {
    return { ok: false, error: { status: 0, code: 'UPSTREAM_UNAVAILABLE' } };
  }
  if (res.ok) {
    if (res.status === 204) return { ok: true, value: undefined as T, status: 204 }; // DELETE: no body
    try { return { ok: true, value: (await res.json()) as T, status: res.status }; } catch { return { ok: false, error: { status: res.status, code: 'INTERNAL' } }; }
  }
  let b: { code?: unknown; details?: { field?: unknown; reason?: unknown } } = {};
  try { b = (await res.json()) as typeof b; } catch { /* a proxy page */ }
  const retry = Number(res.headers.get('retry-after'));
  const error: CoreFail = {
    status: res.status,
    code: typeof b.code === 'string' ? b.code : res.status >= 500 ? 'INTERNAL' : res.status === 401 ? 'UNAUTHENTICATED' : 'BAD_REQUEST',
    field: typeof b.details?.field === 'string' ? b.details.field : undefined,
    reason: typeof b.details?.reason === 'string' ? b.details.reason : undefined,
    retryAfter: Number.isFinite(retry) && retry > 0 ? retry : undefined,
  };
  if (res.status === 401 && token && !o.token) coreSession.clear();
  return { ok: false, error };
}
