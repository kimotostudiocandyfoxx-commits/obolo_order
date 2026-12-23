import { coreRequest, type CoreRes } from '../request';

/**
 * A picture into a core chat (stage 4A): register (the core says whether this file is new), PUT to the presigned store URL, complete (the core reads the stored file and accepts it only
 * if it fits the preset), then the caller sends the chat message with the media id. EVERY step can be repeated: the same file (same sha-256) registers to the same media id, a PUT
 * of the same bytes overwrites itself, and completing a finished file is a no-op, so a retry after any failure is safe.
 * The core's image preset: image/jpeg or image/webp, long side <= 1600 px, no EXIF. The browser part (`prepareJpeg`) re-draws the picture through a canvas, which drops EXIF/GPS.
 */
export const CORE_IMAGE_LONG_EDGE = 1600;
export const CORE_IMAGE_MIME = 'image/jpeg';

type Net = { baseUrl?: string; fetchImpl?: typeof fetch };
export type UploadResult = { ok: true; mediaId: string } | { ok: false; code: string; status: number };

export const hex = (b: ArrayBuffer): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export async function sha256Hex(blob: Blob): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
}

/** the scale that brings the long edge to <= 1600 (never enlarges) */
export const coreScale = (w: number, h: number): { w: number; h: number } => {
  const k = Math.min(1, CORE_IMAGE_LONG_EDGE / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
};

/** a blob (any picture the tray prepared) as a JPEG of at most 1600 px on the long edge, redrawn through a canvas (no EXIF) */
export async function prepareJpeg(src: Blob): Promise<Blob> {
  const bm = await createImageBitmap(src);
  const d = coreScale(bm.width, bm.height);
  const cv = document.createElement('canvas');
  cv.width = d.w;
  cv.height = d.h;
  const g = cv.getContext('2d');
  if (!g) throw new Error('canvas');
  g.drawImage(bm, 0, 0, d.w, d.h);
  bm.close?.();
  const out = await new Promise<Blob | null>((ok) => cv.toBlob(ok, CORE_IMAGE_MIME, 0.86));
  if (!out) throw new Error('encode');
  return out;
}

const fail = (e: { code: string; status: number }): UploadResult => ({ ok: false, code: e.code, status: e.status });

/** register -> PUT -> complete for one prepared JPEG. `put` is injectable for tests. */
export async function uploadChatImage(jpeg: Blob, net: Net = {}): Promise<UploadResult> {
  const doFetch = net.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const sha256 = await sha256Hex(jpeg);
  const reg = await coreRequest<{ mediaId: string; state: 'pending' | 'ready'; uploadUrl: string | null }>('POST', '/v1/media', { kind: 'image', mime: CORE_IMAGE_MIME, bytes: jpeg.size, sha256 }, net);
  if (!reg.ok) return fail(reg.error);
  if (reg.value.state === 'pending' && reg.value.uploadUrl) {
    let res: Response;
    try {
      res = await doFetch(reg.value.uploadUrl, { method: 'PUT', headers: { 'content-type': CORE_IMAGE_MIME }, body: jpeg });
    } catch {
      return { ok: false, code: 'UPSTREAM_UNAVAILABLE', status: 0 };
    }
    if (!res.ok) return { ok: false, code: 'UPLOAD_REFUSED', status: res.status };
  }
  const done = await coreRequest<{ mediaId: string; state: string }>('POST', `/v1/media/${reg.value.mediaId}/complete`, {}, net);
  if (!done.ok) return fail(done.error);
  return { ok: true, mediaId: reg.value.mediaId };
}

/** the one short note for a failed upload (the screen shows nothing more) */
export function uploadNoteJa(r: Extract<UploadResult, { ok: false }>): string {
  if (r.status === 0) return 'つながっていません。つながったら もういちど';
  if (r.code === 'FILE_TOO_LARGE' || r.code === 'QUOTA_EXCEEDED') return 'おおきすぎる よ';
  if (r.code === 'BAD_MEDIA_PRESET') return 'この しゃしんは おくれないよ';
  if (r.code === 'MANA_SHORT') return 'いまは おくれません';
  return 'うまく おくれなかったよ';
}

/** does this core accept chat pictures right now? (GET /v1/me/capabilities; false on any doubt, so nothing is offered that would fail) */
export async function chatImageOpen(net: Net = {}): Promise<boolean> {
  const r = await coreRequest<{ chatImage?: boolean }>('GET', '/v1/me/capabilities', undefined, net);
  return r.ok && r.value.chatImage === true;
}
