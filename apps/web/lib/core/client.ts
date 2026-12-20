import { tokenStore } from '@/lib/api/token';
import type { CoreErrorBody } from './types';

/** an answer the core refused (its body is `{ code, message }`, NOT the old API's `{ error: { code, message } }`) or a failed connection (status 0) */
export class CoreApiError extends Error {
  constructor(readonly code: string, message: string, readonly status: number, readonly requestId: string | null) {
    super(message);
    this.name = 'CoreApiError';
  }
}

export interface CoreClient {
  get<T>(path: string): Promise<T>;
}
export interface ClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  token?: () => string | null;
  devUser?: () => string | null;
  timeoutMs?: number;
  newId?: () => string;
}

const rid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`);

/** reads the core's error body; anything else becomes a plain code from the status */
export async function readError(res: Response): Promise<CoreApiError> {
  const requestId = res.headers.get('x-request-id');
  let body: Partial<CoreErrorBody> = {};
  try {
    body = (await res.json()) as Partial<CoreErrorBody>;
  } catch {
    /* not JSON (a proxy page): fall through */
  }
  const code = typeof body.code === 'string' ? body.code : res.status >= 500 ? 'INTERNAL' : 'BAD_REQUEST';
  return new CoreApiError(code, typeof body.message === 'string' ? body.message : `HTTP ${res.status}`, res.status, requestId);
}

export function createCoreClient(o: ClientOptions): CoreClient {
  const base = o.baseUrl.replace(/\/+$/, '');
  const doFetch = o.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  return {
    async get<T>(path: string): Promise<T> {
      const headers: Record<string, string> = { accept: 'application/json', 'x-request-id': (o.newId ?? rid)() };
      const dev = o.devUser?.();
      const token = (o.token ?? (() => tokenStore.get()))();
      // both are sent when both exist: a test core with dev login on takes the dev viewer, any other core ignores that header and reads the token
      if (dev) headers['x-dev-user'] = dev;
      if (token) headers.authorization = `Bearer ${token}`;
      let res: Response;
      try {
        res = await doFetch(`${base}${path}`, { method: 'GET', headers, signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(o.timeoutMs ?? 10_000) : undefined });
      } catch {
        throw new CoreApiError('UPSTREAM_UNAVAILABLE', 'The core is not reachable', 0, null);
      }
      if (!res.ok) throw await readError(res);
      return (await res.json()) as T;
    },
  };
}
