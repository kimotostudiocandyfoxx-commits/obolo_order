import { CORE_URL } from '@/lib/core/flag';
import { coreSession } from '@/lib/core/session';
import { coreRequest } from '@/lib/core/request';
import type { PhotoState } from './stage';

/**
 * The face-photo -> figure job over the core's HTTP API (POST / GET /v1/me/profile/face-photo; contract in PROFILE-CONTRACT.md). The photo is sent as raw bytes
 * once, from memory, and dropped by the caller right after; nothing here stores it. Statuses map to the stage's `photo.state` (idle / captured / generating / ready / failed).
 */
export type FigureStatus = {
  state: 'idle' | 'generating' | 'ready' | 'failed';
  jobId: string | null;
  figureUrl: string | null;
  figureThumbUrl: string | null;
  figureVersion: number | null;
  /** when failed: a stable code (upstream | quality | timeout | budget | bad_photo | internal) */
  errorCode: string | null;
  remainingToday: number;
};
export type FigureFail = { code: string; reason?: string; status: number };
export type FigureRes = { ok: true; value: FigureStatus } | { ok: false; error: FigureFail };
type Opts = { baseUrl?: string; fetchImpl?: typeof fetch; token?: () => string | null; idempotencyKey?: string };

/** the job state (+ whether a picture is in the mirror) -> the stage's photo state */
export function photoStateOf(job: Pick<FigureStatus, 'state'> | null, hasPhoto: boolean): PhotoState {
  if (job?.state === 'generating') return 'generating';
  if (job?.state === 'ready') return 'ready';
  if (job?.state === 'failed') return 'failed';
  return hasPhoto ? 'captured' : 'idle';
}

export interface FigureApi {
  /** send the photo (raw bytes) and start the job; the answer is the first status (generating) */
  start(photo: Blob, o?: { idempotencyKey?: string }): Promise<FigureRes>;
  status(): Promise<FigureRes>;
}

/** a key for one attempt: the same key sent twice never starts (or pays for) a second generation */
export const newIdempotencyKey = (): string => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2)}`);

export function createCoreFigureApi(o: Opts = {}): FigureApi {
  return {
    async start(photo, x = {}) {
      const base = (o.baseUrl ?? CORE_URL).replace(/\/+$/, '');
      if (!base) return { ok: false, error: { code: 'UPSTREAM_UNAVAILABLE', status: 0 } };
      const headers: Record<string, string> = { accept: 'application/json', 'content-type': photo.type || 'application/octet-stream', 'idempotency-key': x.idempotencyKey ?? o.idempotencyKey ?? newIdempotencyKey() };
      const token = (o.token ?? (() => coreSession.token()))();
      if (token) headers.authorization = `Bearer ${token}`;
      let res: Response;
      try {
        res = await (o.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a)))(`${base}/v1/me/profile/face-photo`, { method: 'POST', headers, body: photo, signal: AbortSignal.timeout(60_000) });
      } catch {
        return { ok: false, error: { code: 'UPSTREAM_UNAVAILABLE', status: 0 } };
      }
      const b = (await res.json().catch(() => ({}))) as Partial<FigureStatus> & { code?: string; details?: { reason?: string } };
      if (res.ok) return { ok: true, value: b as FigureStatus };
      return { ok: false, error: { code: typeof b.code === 'string' ? b.code : 'BAD_REQUEST', reason: b.details?.reason, status: res.status } };
    },
    async status() {
      const r = await coreRequest<FigureStatus>('GET', '/v1/me/profile/face-photo', undefined, o);
      return r.ok ? { ok: true, value: r.value } : { ok: false, error: { code: r.error.code, reason: r.error.reason, status: r.error.status } };
    },
  };
}

/** the photo as it should travel: JPEG, longest side <= 1280 px, EXIF dropped by the canvas re-encode (browser only; falls back to the file itself) */
export async function shrinkPhoto(file: Blob, maxSide = 1280): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.9));
  } catch {
    return file;
  }
}

/**
 * After the profile is confirmed: asks the core for the ONE-TIME repaint of the figure's robe in the confirmed colour + style (flag-off in the core = 403, ignored). Fire and forget: nothing
 * waits for it (about 20-30 s in the background); the plaza uses the repainted picture once `robeFigureUrl` is on the profile, until then the code recolour shows.
 */
export async function requestRobeFigure(color: string, style: string, o: Opts = {}): Promise<void> {
  if (!CORE_URL && !o.baseUrl) return;
  try { await coreRequest('POST', '/v1/me/profile/robe-figure', { color, style }, { ...(o.baseUrl ? { baseUrl: o.baseUrl } : {}), ...(o.fetchImpl ? { fetchImpl: o.fetchImpl } : {}), ...(o.token ? { token: o.token } : {}) }); } catch { /* the code recolour stays */ }
}
