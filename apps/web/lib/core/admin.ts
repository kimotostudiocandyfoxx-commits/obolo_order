import { CORE_URL } from './flag';

/**
 * The owner's admin client (stage 5C). The admin token is kept in MEMORY only: it is never put in localStorage, a cookie, a URL or a log, and it is gone
 * when the page is closed or reloaded. It is sent as the header x-admin-token to the core's /v1/admin/*, never to anything else. Independent of the member session.
 */
export type AdminFail = { status: number; code: string };
export type AdminRes<T> = { ok: true; value: T } | { ok: false; error: AdminFail };
type Net = { baseUrl?: string; fetchImpl?: typeof fetch };

export function createAdminClient(token: string, net: Net = {}) {
  const base = (net.baseUrl ?? CORE_URL).replace(/\/+$/, '');
  const doFetch = net.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<AdminRes<T>> {
    if (!base) return { ok: false, error: { status: 0, code: 'UPSTREAM_UNAVAILABLE' } };
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, { method, headers: { accept: 'application/json', 'x-admin-token': token, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined, signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(15_000) : undefined });
    } catch {
      return { ok: false, error: { status: 0, code: 'UPSTREAM_UNAVAILABLE' } };
    }
    let json: { code?: unknown } = {};
    try { json = (await res.json()) as typeof json; } catch { /* no body */ }
    if (res.ok) return { ok: true, value: json as T };
    return { ok: false, error: { status: res.status, code: typeof json.code === 'string' ? json.code : res.status === 401 ? 'UNAUTHENTICATED' : res.status === 404 ? 'NOT_FOUND' : 'INTERNAL' } };
  }
  return {
    stats: () => call<AdminStats>('GET', '/v1/admin/stats'),
    mint: (count: number, days?: number, note?: string, mana?: number) => call<{ codes: string[]; links: string[] }>('POST', '/v1/admin/invites', { count, ...(days ? { days } : {}), ...(note ? { note } : {}), ...(mana !== undefined ? { mana } : {}) }),
    invites: (state?: string) => call<{ items: AdminInvite[] }>('GET', `/v1/admin/invites${state ? `?state=${state}` : ''}`),
    revokeInvite: (id: string) => call<{ ok: true }>('POST', `/v1/admin/invites/${id}/revoke`),
    reports: (state = 'open') => call<{ items: AdminReport[] }>('GET', `/v1/admin/reports?state=${state}`),
    markReport: (id: string, state: 'reviewed' | 'actioned' | 'dismissed') => call<{ ok: true }>('POST', `/v1/admin/reports/${id}`, { state }),
    hideMessage: (id: string) => call<{ ok: true }>('POST', `/v1/admin/messages/${id}/hide`),
    hideWork: (id: string, hide: boolean) => call<{ ok: true }>('POST', `/v1/admin/works/${id}/${hide ? 'hide' : 'unhide'}`),
    suspend: (id: string, suspend: boolean, note?: string) => call<{ ok: true }>('POST', `/v1/admin/accounts/${id}/${suspend ? 'suspend' : 'unsuspend'}`, note ? { note } : {}),
    recoveries: () => call<{ items: AdminRecovery[] }>('GET', '/v1/admin/recoveries'),
    decideRecovery: (id: string, approve: boolean) => call<{ ok: true }>('POST', `/v1/admin/recoveries/${id}/${approve ? 'approve' : 'reject'}`),
    lookup: (email: string) => call<{ id: string; displayName: string; status: string; createdAt: string; emailHint: string | null }>('POST', '/v1/admin/accounts/lookup', { email }),
    audit: () => call<{ items: { id: string; at: string; action: string; targetType: string | null; targetId: string | null }[] }>('GET', '/v1/admin/audit?limit=30'),
    purge: () => call<{ done: number; waiting: number }>('POST', '/v1/admin/purge'),
  };
}
export type AdminClient = ReturnType<typeof createAdminClient>;

export type AdminStats = { members: number; signedUpToday: number; suspended: number; deletionPending: number; invitesOpen: number; invitesUsed: number; reportsOpen: number; recoveriesWaiting: number };
export type AdminInvite = { id: string; status: 'open' | 'used' | 'expired' | 'revoked'; note: string | null; createdAt: string; expiresAt: string | null; usedAt: string | null };
export type AdminReport = {
  id: string; kind: 'message' | 'work' | 'user'; reason: string; detail: string | null; state: string; createdAt: string; reportsAboutThisPerson: number;
  target: { userId: string; displayName: string | null; status: string | null } | null;
  message: { id: string; kind: string | null; text: string | null; hidden: boolean } | null;
  work: { id: string; kind: string | null; title: string | null; hidden: boolean } | null;
};
export type AdminRecovery = { id: string; state: string; userId: string; displayName: string; oldHint: string | null; newHint: string | null; requestedAt: string; verifiedAt: string | null };
export const ADMIN_FAIL_WORDS = (e: AdminFail): string =>
  e.status === 0 ? 'つながらないよ' : e.code === 'UNAUTHENTICATED' ? 'トークンが ちがうよ' : e.code === 'NOT_FOUND' ? 'この せつぞくさきでは ひらけないよ (トークン みせってい)' : e.code === 'RATE_LIMITED' ? 'しっぱいが おおいよ。10ぷん まってね' : 'うまく いかなかったよ';
