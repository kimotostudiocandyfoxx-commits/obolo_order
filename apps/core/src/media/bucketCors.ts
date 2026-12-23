import { createHash } from 'node:crypto';
import { BUILTIN_ORIGINS } from '../cors';
import { encodeSegment, sha256Hex, signHeaders } from './s3sign';

/**
 * The bucket's CORS rules. The web draws a generated figure on a canvas (it reads the pixels to recolour the robe) and loads pictures as
 * 3D textures: both need `Access-Control-Allow-Origin` on the FILE, which only the bucket can send (the core is not in the path). Uploads
 * from the browser PUT to a presigned URL, so PUT and content-type are allowed too. Only our origins, never `*`: with a fixed list the store
 * answers with `Vary: Origin`, which keeps a CDN from handing a response without the header to a page that needs it.
 */
/** exact origins only: Cloudflare R2 does not take a partial wildcard like https://x*.vercel.app (unverified from here), so a Vercel preview is added by its full address (CORS_ORIGINS) */
export const DEFAULT_FILE_ORIGINS = [...BUILTIN_ORIGINS];

export function corsXml(origins: string[]): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const list = origins.map((o) => o.trim()).filter(Boolean);
  if (!list.length) throw new Error('at least one origin is needed');
  for (const o of list) if (o === '*' || !/^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/.test(o)) throw new Error(`not an allowed origin: ${o}`);
  return (
    '<?xml version="1.0" encoding="UTF-8"?><CORSConfiguration><CORSRule>' +
    list.map((o) => `<AllowedOrigin>${esc(o)}</AllowedOrigin>`).join('') +
    '<AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedMethod>PUT</AllowedMethod>' +
    '<AllowedHeader>content-type</AllowedHeader><AllowedHeader>range</AllowedHeader>' +
    '<ExposeHeader>etag</ExposeHeader><ExposeHeader>content-length</ExposeHeader><MaxAgeSeconds>86400</MaxAgeSeconds>' +
    '</CORSRule></CORSConfiguration>'
  );
}

/** PUT ?cors on the bucket (S3 PutBucketCors; needs an R2 API token that may edit bucket settings). Returns the HTTP status. */
export async function putBucketCors(o: { accountId: string; bucket: string; accessKeyId: string; secretAccessKey: string; origins: string[]; endpoint?: string; fetchImpl?: typeof fetch; now?: Date }): Promise<number> {
  const body = Buffer.from(corsXml(o.origins));
  const url = `${(o.endpoint ?? `https://${o.accountId}.r2.cloudflarestorage.com`).replace(/\/+$/, '')}/${encodeSegment(o.bucket)}?cors=`;
  const headers = signHeaders({
    method: 'PUT',
    url,
    headers: { 'content-type': 'application/xml', 'content-md5': createHash('md5').update(body).digest('base64') },
    payloadHash: sha256Hex(body),
    accessKeyId: o.accessKeyId,
    secretAccessKey: o.secretAccessKey,
    region: 'auto',
    ...(o.now ? { now: o.now } : {}),
  });
  const res = await (o.fetchImpl ?? fetch)(url, { method: 'PUT', headers, body: new Uint8Array(body), signal: AbortSignal.timeout(30_000) });
  return res.status;
}
