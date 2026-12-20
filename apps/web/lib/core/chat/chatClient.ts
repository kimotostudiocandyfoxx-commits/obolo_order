import { tokenStore } from '@/lib/api/token';
import { CoreApiError, readError } from '../client';
import type { ChatApi, ChatChanges, ChatMessage, ChatPage, ChatRing, ChatThread, ChatThreadList } from './types';

export interface ChatClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  token?: () => string | null;
  devUser?: () => string | null;
  timeoutMs?: number;
  newKey?: () => string;
}

const rid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 12)}`);
const qs = (o: Record<string, string | number | boolean | undefined>): string => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

/**
 * The thin chat adapter over the core's HTTP API (src/chat/routes.ts). No state, no cache: every call is one request. It only exists
 * behind the core flag (?core=1) and nothing in the shipped screens imports it. Errors are CoreApiError with the core's stable `code`.
 */
export function createChatClient(o: ChatClientOptions): ChatApi {
  const base = o.baseUrl.replace(/\/+$/, '');
  const doFetch = o.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const newKey = o.newKey ?? rid;

  async function raw(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<Response> {
    const headers: Record<string, string> = { accept: 'application/json', 'x-request-id': rid(), ...extra };
    const dev = o.devUser?.();
    const token = (o.token ?? (() => tokenStore.get()))();
    if (dev) headers['x-dev-user'] = dev;
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(o.timeoutMs ?? 10_000) : undefined,
      });
    } catch {
      throw new CoreApiError('UPSTREAM_UNAVAILABLE', 'The core is not reachable', 0, null);
    }
    if (!res.ok && res.status !== 304) throw await readError(res);
    return res;
  }
  const json = async <T>(method: string, path: string, body?: unknown, extra?: Record<string, string>): Promise<T> => (await (await raw(method, path, body, extra)).json()) as T;
  const none = async (method: string, path: string, body?: unknown): Promise<void> => void (await raw(method, path, body));
  const post = <T>(path: string, body: unknown) => json<T>('POST', path, body);

  return {
    ring: (x = {}) => json<ChatRing>('GET', `/v1/me/moon/friends${qs({ cursor: x.cursor, limit: x.limit })}`),
    threads: (x = {}) => json<ChatThreadList>('GET', `/v1/me/threads${qs({ q: x.q, unread: x.unread ? '1' : undefined, type: x.type, cursor: x.cursor, limit: x.limit })}`),
    changes: (since) => json<ChatChanges>('GET', `/v1/me/threads/changes${qs({ since })}`),
    openDm: (friendId) => post<ChatThread>('/v1/threads/dm', { friendId }),
    openBati: (topic) => post<ChatThread>('/v1/threads/bati', topic ? { topic } : {}),
    createGroup: (name, memberIds) => post<ChatThread>('/v1/threads/group', { name, memberIds }),
    thread: (id) => json<ChatThread>('GET', `/v1/threads/${id}`),
    renameGroup: (id, name) => json<ChatThread>('PATCH', `/v1/threads/${id}`, { name }),
    messages: (id, x = {}) => json<ChatPage>('GET', `/v1/threads/${id}/messages${qs({ before: x.before, after: x.after, limit: x.limit })}`),
    async pollMessages(id, x) {
      const res = await raw('GET', `/v1/threads/${id}/messages${qs({ after: x.after, limit: x.limit })}`, undefined, x.etag ? { 'if-none-match': x.etag } : {});
      const etag = res.headers.get('etag');
      if (res.status === 304) return { page: null, etag: etag ?? x.etag ?? null };
      return { page: (await res.json()) as ChatPage, etag };
    },
    async send(id, body, key) {
      const res = await raw('POST', `/v1/threads/${id}/messages`, body, { 'idempotency-key': key ?? newKey() });
      return { message: (await res.json()) as ChatMessage, replay: res.status === 200 };
    },
    deleteMessage: (id, messageId) => none('DELETE', `/v1/threads/${id}/messages/${messageId}`),
    markRead: (id, upTo) => post(`/v1/threads/${id}/read`, upTo ? { upTo } : {}),
    mute: (id, muted) => json<{ muted: boolean }>('PUT', `/v1/threads/${id}/mute`, { muted }).then(() => undefined),
    addMembers: (id, userIds) => post<ChatThread>(`/v1/threads/${id}/members`, { userIds }),
    removeMember: (id, userId) => none('DELETE', `/v1/threads/${id}/members/${userId}`),
    leave: (id) => none('POST', `/v1/threads/${id}/leave`, {}),
    report: (body) => post('/v1/reports', body),
    block: (userId) => none('POST', '/v1/blocks', { userId }),
    unblock: (userId) => none('DELETE', `/v1/blocks/${userId}`),
    blocks: () => json('GET', '/v1/me/blocks'),
  };
}
