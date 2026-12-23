import { coreRequest, type CoreFail } from '@/lib/core/request';
import type { CoreWork, CoreWorksPage } from '@/lib/core/types';
import type { NewWork, WRes, WorkFail, WorkFailCode, WorksStore } from './store';

/** The works store over the core's HTTP API (apps/core/src/routes/works-create.ts, media.ts). The member's bearer token comes from lib/core/session.ts. */
type Fetcher = { fetchImpl?: typeof fetch; baseUrl?: string; token?: () => string | null; devUser?: () => string | null; /** where a presigned upload goes (default: fetch); tests and the local lab pass their own */ putImpl?: typeof fetch };
const KNOWN: WorkFailCode[] = ['UNAUTHENTICATED', 'MANA_SHORT', 'BAD_MEDIA_PRESET', 'FILE_TOO_LARGE', 'QUOTA_EXCEEDED', 'IDEMPOTENCY_CONFLICT', 'NOT_FOUND', 'PLANET_NOT_OPEN', 'BAD_REQUEST'];
export function mapWorkFail(e: CoreFail): WorkFail {
  if (e.status === 0 || e.code === 'UPSTREAM_UNAVAILABLE') return { code: 'NETWORK', status: 0 };
  return { code: (KNOWN as string[]).includes(e.code) ? (e.code as WorkFailCode) : 'OTHER', status: e.status };
}
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

export function createCoreWorksStore(o: Fetcher = {}): WorksStore {
  const call = async <T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, headers?: Record<string, string>): Promise<WRes<T>> => {
    const r = await coreRequest<T>(method, path, body, { ...o, headers });
    return r.ok ? { ok: true, value: r.value } : { ok: false, error: mapWorkFail(r.error) };
  };
  return {
    list: () => call<CoreWorksPage>('GET', '/v1/me/works?state=all&limit=88'),
    create: async (b: NewWork, key) => {
      // 201 = a new work, 200 = the same key came again and the core returned the first work
      const r = await coreRequest<CoreWork>('POST', '/v1/works', b, { ...o, headers: { 'idempotency-key': key } });
      return r.ok ? { ok: true, value: { work: r.value, created: r.status !== 200 } } : { ok: false, error: mapWorkFail(r.error) };
    },
    remove: (id) => call<void>('DELETE', `/v1/works/${id}`),
    uploadFile: async (f) => {
      const sha = hex(await crypto.subtle.digest('SHA-256', f.bytes as unknown as BufferSource));
      const reg = await call<{ mediaId: string; state: string; uploadUrl: string | null }>('POST', '/v1/media', { kind: f.kind, mime: f.mime, bytes: f.bytes.byteLength, sha256: sha });
      if (!reg.ok) return reg;
      if (reg.value.state !== 'ready' && reg.value.uploadUrl) {
        try {
          const put = await (o.putImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a)))(reg.value.uploadUrl, { method: 'PUT', headers: { 'content-type': f.mime }, body: f.bytes as unknown as BodyInit });
          if (!put.ok) return { ok: false, error: { code: 'NETWORK', status: put.status } };
        } catch { return { ok: false, error: { code: 'NETWORK', status: 0 } }; }
        const done = await call<{ mediaId: string }>('POST', `/v1/media/${reg.value.mediaId}/complete`);
        if (!done.ok) return done;
      }
      return { ok: true, value: { mediaId: reg.value.mediaId } };
    },
  };
}
