import { createHash } from 'node:crypto';
import { z } from 'zod';
import { CoreError } from '../errors';

/**
 * Token bridge to the old login (CORE-DESIGN §0.4, §14.1). The old API keeps the sessions (Redis `sess:<token>`); core never reads that
 * store. It asks the old API's own route `GET /me` ("who am I", guarded by the old AuthGuard, which also checks suspended / deleted) with
 * the same bearer token and trusts the answer for AUTH_CACHE_SECONDS. This is a READ of the old API: nothing in apps/api is changed.
 * Confirmed in M1 T3 from apps/api/src/users/users.controller.ts (`@Controller('me')` + `@Get()` -> UsersService.getMe -> toMe) and
 * apps/api/src/auth/auth.guard.ts (401 UNAUTHENTICATED / ACCOUNT_DELETED, 403 ACCOUNT_SUSPENDED, body `{ error: { code, message } }`).
 * Known side effect on the old side: GET /me also runs its normal "catch up an Order pass" step, exactly as when the app opens.
 */
export interface WhoAmI {
  id: string;
  displayName: string;
  handle: string | null;
  birthYear: number | null;
}

/** the part of the old `Me` that core reads (everything else, e-mail included, is ignored and never stored) */
const OldMe = z.object({
  id: z.guid(),
  displayName: z.string().min(1),
  handle: z.string().nullish(),
  birthYear: z.number().int().nullish(),
});

export interface BridgeOptions {
  baseUrl: string;
  timeoutMs: number;
  cacheSeconds: number;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const NEGATIVE_CACHE_MS = 10_000;
const MAX_ENTRIES = 5000;
type Entry = { until: number; value: WhoAmI } | { until: number; error: { code: 'UNAUTHENTICATED' | 'ACCOUNT_DELETED' | 'ACCOUNT_SUSPENDED'; message: string } };

export class OldApiBridge {
  private readonly cache = new Map<string, Entry>();
  private readonly inflight = new Map<string, Promise<WhoAmI>>();
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  constructor(private readonly o: BridgeOptions) {
    this.fetchImpl = o.fetchImpl ?? fetch;
    this.now = o.now ?? Date.now;
  }

  /** who owns this bearer token? throws CoreError UNAUTHENTICATED / ACCOUNT_DELETED / ACCOUNT_SUSPENDED / UPSTREAM_UNAVAILABLE */
  async whoAmI(token: string, requestId?: string): Promise<WhoAmI> {
    const key = createHash('sha256').update(token).digest('hex'); // the raw token is never kept as a key
    const hit = this.cache.get(key);
    if (hit && hit.until > this.now()) {
      if ('error' in hit) throw new CoreError(hit.error.code, hit.error.message);
      return hit.value;
    }
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const p = this.ask(token, key, requestId).finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  private remember(key: string, e: Entry) {
    if (this.cache.size >= MAX_ENTRIES) {
      for (const [k, v] of this.cache) if (v.until <= this.now()) this.cache.delete(k);
      if (this.cache.size >= MAX_ENTRIES) this.cache.delete(this.cache.keys().next().value as string);
    }
    this.cache.set(key, e);
  }

  private async ask(token: string, key: string, requestId?: string): Promise<WhoAmI> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.o.baseUrl.replace(/\/$/, '')}/me`, {
        // the same request id goes to the old API, so one user action can be followed across both logs
        headers: { authorization: `Bearer ${token}`, accept: 'application/json', ...(requestId ? { 'x-request-id': requestId } : {}) },
        signal: AbortSignal.timeout(this.o.timeoutMs),
      });
    } catch {
      throw new CoreError('UPSTREAM_UNAVAILABLE', 'Login service is not reachable');
    }
    if (res.status === 401 || res.status === 403) {
      let code: 'UNAUTHENTICATED' | 'ACCOUNT_DELETED' | 'ACCOUNT_SUSPENDED' = 'UNAUTHENTICATED';
      try {
        const body = (await res.json()) as { error?: { code?: string } };
        if (body.error?.code === 'ACCOUNT_DELETED') code = 'ACCOUNT_DELETED';
        else if (body.error?.code === 'ACCOUNT_SUSPENDED') code = 'ACCOUNT_SUSPENDED';
      } catch {
        /* a body we cannot read is just a plain refusal */
      }
      const error = { code, message: code === 'UNAUTHENTICATED' ? 'Login required' : code === 'ACCOUNT_DELETED' ? 'This account was deleted' : 'This account is suspended' } as const;
      this.remember(key, { until: this.now() + NEGATIVE_CACHE_MS, error });
      throw new CoreError(error.code, error.message);
    }
    if (!res.ok) throw new CoreError('UPSTREAM_UNAVAILABLE', 'Login service answered with an error');
    const parsed = OldMe.safeParse(await res.json().catch(() => null));
    if (!parsed.success) throw new CoreError('UPSTREAM_UNAVAILABLE', 'Login service answered with an unexpected shape');
    const value: WhoAmI = {
      id: parsed.data.id.toLowerCase(),
      displayName: parsed.data.displayName,
      handle: parsed.data.handle ?? null,
      birthYear: parsed.data.birthYear ?? null,
    };
    if (this.o.cacheSeconds > 0) this.remember(key, { until: this.now() + this.o.cacheSeconds * 1000, value });
    return value;
  }
}
