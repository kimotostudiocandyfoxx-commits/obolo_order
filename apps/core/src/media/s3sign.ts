/**
 * AWS Signature V4 for S3-compatible stores (Cloudflare R2), on node:crypto only: no SDK, no dependency. The same small signer the old API's
 * packages/media uses, plus the query-string form (a presigned URL). Pure functions: the clock is a parameter, so the tests pin it against
 * the examples published in the AWS documentation.
 */
import { createHash, createHmac } from 'node:crypto';

export const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
export const UNSIGNED_PAYLOAD = 'UNSIGNED-PAYLOAD';
export const sha256Hex = (data: string | Uint8Array): string => createHash('sha256').update(data).digest('hex');
const hmac = (key: string | Buffer, data: string): Buffer => createHmac('sha256', key).update(data).digest();

/** RFC 3986 encoding of one path segment / query part, as S3 canonical requests want it */
export function encodeSegment(s: string): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}
export const encodeKey = (key: string): string => key.split('/').map(encodeSegment).join('/');

export interface Credentials {
  accessKeyId: string;
  secretAccessKey: string;
  /** R2 always uses 'auto' */
  region: string;
}
const SERVICE = 's3';
const stamp = (now: Date): { amzDate: string; day: string } => {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return { amzDate, day: amzDate.slice(0, 8) };
};
const signingKey = (c: Credentials, day: string): Buffer => hmac(hmac(hmac(hmac(`AWS4${c.secretAccessKey}`, day), c.region), SERVICE), 'aws4_request');
const canonicalQuery = (u: URL): string =>
  [...u.searchParams.entries()]
    .map(([k, v]) => [encodeSegment(k), encodeSegment(v)] as const)
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : x > y ? 1 : 0) : a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
const normHeaders = (h: Record<string, string>, host: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) out[k.toLowerCase()] = String(v).trim().replace(/\s+/g, ' ');
  out.host = host;
  return out;
};

export interface SignInput extends Credentials {
  method: string;
  /** the full URL, path already encoded once (the canonical URI is its pathname as it is) */
  url: string;
  headers?: Record<string, string>;
  /** hex SHA-256 of the body (default: of an empty body) */
  payloadHash?: string;
  now?: Date;
}

/** header form: returns the headers to send (`host` left out: fetch sets it), `authorization` included */
export function signHeaders(i: SignInput): Record<string, string> {
  const u = new URL(i.url);
  const { amzDate, day } = stamp(i.now ?? new Date());
  const payloadHash = i.payloadHash ?? EMPTY_SHA256;
  const headers = normHeaders(i.headers ?? {}, u.host);
  headers['x-amz-content-sha256'] = payloadHash;
  headers['x-amz-date'] = amzDate;
  const names = Object.keys(headers).sort();
  const canonical = [i.method.toUpperCase(), u.pathname || '/', canonicalQuery(u), names.map((n) => `${n}:${headers[n]}\n`).join(''), names.join(';'), payloadHash].join('\n');
  const scope = `${day}/${i.region}/${SERVICE}/aws4_request`;
  const signature = createHmac('sha256', signingKey(i, day)).update(['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonical)].join('\n')).digest('hex');
  const out = { ...headers };
  delete out.host;
  out.authorization = `AWS4-HMAC-SHA256 Credential=${i.accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`;
  return out;
}

export interface PresignInput extends Credentials {
  method: 'GET' | 'PUT';
  url: string;
  /** seconds the URL stays valid (1 - 604800) */
  expiresSeconds: number;
  /** headers the caller MUST send unchanged (e.g. content-type for a PUT); `host` is always signed */
  signedHeaders?: Record<string, string>;
  now?: Date;
}

/** query form: a URL that carries its own signature (the body is not signed, UNSIGNED-PAYLOAD) */
export function presignUrl(i: PresignInput): string {
  const u = new URL(i.url);
  const { amzDate, day } = stamp(i.now ?? new Date());
  const headers = normHeaders(i.signedHeaders ?? {}, u.host);
  const names = Object.keys(headers).sort();
  const scope = `${day}/${i.region}/${SERVICE}/aws4_request`;
  u.searchParams.set('X-Amz-Algorithm', 'AWS4-HMAC-SHA256');
  u.searchParams.set('X-Amz-Credential', `${i.accessKeyId}/${scope}`);
  u.searchParams.set('X-Amz-Date', amzDate);
  u.searchParams.set('X-Amz-Expires', String(Math.max(1, Math.min(604_800, Math.floor(i.expiresSeconds)))));
  u.searchParams.set('X-Amz-SignedHeaders', names.join(';'));
  const canonical = [i.method, u.pathname || '/', canonicalQuery(u), names.map((n) => `${n}:${headers[n]}\n`).join(''), names.join(';'), UNSIGNED_PAYLOAD].join('\n');
  const signature = createHmac('sha256', signingKey(i, day)).update(['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonical)].join('\n')).digest('hex');
  u.searchParams.set('X-Amz-Signature', signature);
  return u.toString();
}
