import { execFile } from 'node:child_process';
import { CoreError } from '../errors';
import type { MediaBackend, ProbeMeta, ProbeResult } from './backend';
import { encodeKey, encodeSegment, EMPTY_SHA256, presignUrl, sha256Hex, signHeaders } from './s3sign';

/**
 * The real media backend: Cloudflare R2 over its S3 API (SigV4, node:crypto, fetch). The core's OWN bucket (never the old API's bucket).
 *  - presignPut: a URL the client PUTs the file to (content-type is part of the signature)
 *  - probe: HEAD, then reads what the object really IS (never converts, never trusts the declared type): images with `sharp`
 *    (type, size, EXIF present?), models by the glb magic, audio / video with `ffprobe` when it exists in the image
 *  - putObject / remove: the server's own writes (generated figures) and the clean-up of a rejected upload
 * Public reads are NOT here: files are read from the bucket's public domain (MEDIA_PUBLIC_BASE) and need the bucket's CORS (scripts/r2-cors.ts).
 */
export interface R2Options {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** default https://<accountId>.r2.cloudflarestorage.com (tests / a local S3 override it) */
  endpoint?: string;
  /** the uploaded file is read into memory to be probed, up to this many bytes (images are small by preset) */
  maxProbeBytes?: number;
  presignSeconds?: number;
  /** loads `sharp` on first use (so a process that never probes an image never loads the native module) */
  loadSharp?: () => Promise<SharpLike>;
  /** runs ffprobe on a presigned GET url; the default execs the `ffprobe` binary */
  runFfprobe?: (url: string) => Promise<string>;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
}
export type SharpLike = (input: Buffer) => { metadata(): Promise<{ format?: string; width?: number; height?: number; exif?: Buffer; orientation?: number }> };

const GLB_MAGIC = 0x46546c67; // "glTF", little endian
const IMAGE_MIME: Record<string, string> = { webp: 'image/webp', jpeg: 'image/jpeg', jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', heif: 'image/heif', avif: 'image/avif', tiff: 'image/tiff' };

export const CACHE_IMMUTABLE = 'public, max-age=31536000, immutable';

export function defaultFfprobe(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', url], { timeout: 30_000, maxBuffer: 4_000_000 }, (err, stdout) => {
      if (err) reject(err);
      else resolve(stdout);
    });
  });
}

export class R2MediaBackend implements MediaBackend {
  private readonly endpoint: string;
  private readonly f: typeof fetch;
  constructor(private readonly o: R2Options) {
    this.endpoint = (o.endpoint ?? `https://${o.accountId}.r2.cloudflarestorage.com`).replace(/\/+$/, '');
    this.f = o.fetchImpl ?? fetch;
  }
  private urlOf(key: string): string {
    return `${this.endpoint}/${encodeSegment(this.o.bucket)}/${encodeKey(key)}`;
  }
  private cred() {
    return { accessKeyId: this.o.accessKeyId, secretAccessKey: this.o.secretAccessKey, region: 'auto', now: (this.o.now ?? (() => new Date()))() };
  }
  private request(method: string, key: string, x: { body?: Buffer; headers?: Record<string, string> } = {}): Promise<Response> {
    const url = this.urlOf(key);
    const headers = signHeaders({ method, url, headers: x.headers, payloadHash: x.body ? sha256Hex(x.body) : EMPTY_SHA256, ...this.cred() });
    return this.f(url, { method, headers, body: x.body ? new Uint8Array(x.body) : undefined, signal: AbortSignal.timeout(this.o.timeoutMs ?? 30_000) });
  }

  async presignPut(key: string, mime: string, _bytes?: number): Promise<string> {
    return presignUrl({ method: 'PUT', url: this.urlOf(key), expiresSeconds: this.o.presignSeconds ?? 900, signedHeaders: { 'content-type': mime }, ...this.cred() });
  }

  async putObject(key: string, bytes: Buffer, mime: string): Promise<void> {
    const res = await this.request('PUT', key, { body: bytes, headers: { 'content-type': mime, 'cache-control': CACHE_IMMUTABLE } });
    if (!res.ok) throw new Error(`R2 put failed: ${res.status}`); // never the body (it may echo a key or a request id only, but keep logs minimal)
  }

  async getObject(key: string): Promise<Buffer | null> {
    const res = await this.request('GET', key, {});
    if (res.status === 404) return null;
    if (!res.ok) throw new CoreError('UPSTREAM_UNAVAILABLE', 'Media storage did not answer');
    return Buffer.from(await res.arrayBuffer());
  }
  async remove(key: string): Promise<void> {
    const res = await this.request('DELETE', key).catch(() => null);
    if (res && !res.ok && res.status !== 404) throw new Error(`R2 delete failed: ${res.status}`);
  }

  async probe(key: string, kind: string): Promise<ProbeResult | null> {
    const head = await this.request('HEAD', key);
    if (head.status === 404) return null;
    if (!head.ok) throw new CoreError('UPSTREAM_UNAVAILABLE', 'Media storage did not answer');
    const bytes = Number(head.headers.get('content-length'));
    if (!Number.isFinite(bytes)) throw new CoreError('UPSTREAM_UNAVAILABLE', 'Media storage did not answer');
    const declared = (head.headers.get('content-type') ?? 'application/octet-stream').split(';')[0].trim();
    // too big to be accepted anyway: report the size, read nothing (the service rejects it by size before it looks at the meta)
    if (bytes > (this.o.maxProbeBytes ?? 25_000_000) && kind !== 'model') return { bytes, meta: { mime: declared } };
    if (kind === 'image') return { bytes, meta: await this.probeImage(key) };
    if (kind === 'model') return { bytes, meta: await this.probeModel(key, declared) };
    if (kind === 'audio' || kind === 'video') return { bytes, meta: await this.probeAv(key, kind) };
    return { bytes, meta: { mime: declared } };
  }

  private async read(key: string, range?: string): Promise<Buffer> {
    const res = await this.request('GET', key, { headers: range ? { range } : undefined });
    if (!res.ok) throw new CoreError('UPSTREAM_UNAVAILABLE', 'Media storage did not answer');
    return Buffer.from(await res.arrayBuffer());
  }

  private async probeImage(key: string): Promise<ProbeMeta> {
    const buf = await this.read(key);
    const sharp = await (this.o.loadSharp ?? defaultSharp)();
    try {
      const m = await sharp(buf).metadata();
      return { mime: IMAGE_MIME[m.format ?? ''] ?? `image/${m.format ?? 'unknown'}`, ...(m.width ? { width: m.width } : {}), ...(m.height ? { height: m.height } : {}), hasExif: !!m.exif };
    } catch {
      return { mime: 'application/octet-stream' }; // not a picture sharp can read: the preset check rejects it by type
    }
  }

  private async probeModel(key: string, declared: string): Promise<ProbeMeta> {
    const head = await this.read(key, 'bytes=0-11');
    return head.length >= 4 && head.readUInt32LE(0) === GLB_MAGIC ? { mime: 'model/gltf-binary' } : { mime: declared === 'model/gltf-binary' ? 'application/octet-stream' : declared };
  }

  private async probeAv(key: string, kind: 'audio' | 'video'): Promise<ProbeMeta> {
    const url = presignUrl({ method: 'GET', url: this.urlOf(key), expiresSeconds: 120, ...this.cred() });
    let out: string;
    try {
      out = await (this.o.runFfprobe ?? defaultFfprobe)(url);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new CoreError('UPSTREAM_UNAVAILABLE', `${kind} uploads need ffprobe, which is not installed in this image`);
      return { mime: 'application/octet-stream' }; // ffprobe could not read it: not a media file
    }
    return parseFfprobe(out, kind);
  }
}

async function defaultSharp(): Promise<SharpLike> {
  const m = (await import('sharp')) as unknown as { default?: SharpLike } & SharpLike;
  return (m.default ?? m) as SharpLike;
}

interface FfStream { codec_type?: string; codec_name?: string; width?: number; height?: number; pix_fmt?: string; bit_rate?: string; avg_frame_rate?: string; duration?: string }
const num = (s: string | undefined): number | undefined => (s !== undefined && Number.isFinite(Number(s)) && Number(s) > 0 ? Number(s) : undefined);

/** ffprobe JSON -> the meta the preset checks. The mime comes from the container, never from what the client said. */
export function parseFfprobe(json: string, kind: 'audio' | 'video'): ProbeMeta {
  let j: { format?: { format_name?: string; duration?: string; bit_rate?: string }; streams?: FfStream[] };
  try {
    j = JSON.parse(json);
  } catch {
    return { mime: 'application/octet-stream' };
  }
  const names = (j.format?.format_name ?? '').split(',');
  const v = j.streams?.find((s) => s.codec_type === 'video');
  const a = j.streams?.find((s) => s.codec_type === 'audio');
  const isMp4 = names.includes('mp4') || names.includes('mov') || names.includes('m4a');
  let mime = 'application/octet-stream';
  if (kind === 'video' && isMp4 && v) mime = 'video/mp4';
  else if (kind === 'audio' && !v) mime = isMp4 ? 'audio/mp4' : names.includes('mp3') ? 'audio/mpeg' : names.includes('aac') ? 'audio/aac' : names.includes('ogg') ? 'audio/ogg' : mime;
  const [n, d] = (v?.avg_frame_rate ?? '').split('/').map(Number);
  const fps = n && d ? Math.round((n / d) * 100) / 100 : undefined;
  const seconds = num(j.format?.duration) ?? num(v?.duration) ?? num(a?.duration);
  return {
    mime,
    ...(v?.width ? { width: v.width } : {}),
    ...(v?.height ? { height: v.height } : {}),
    ...(seconds !== undefined ? { seconds } : {}),
    ...(num(v?.bit_rate) ? { videoBitrate: num(v?.bit_rate) } : {}),
    ...(num(a?.bit_rate) ? { audioBitrate: num(a?.bit_rate) } : {}),
    ...(fps ? { fps } : {}),
    ...(v?.codec_name ? { videoCodec: v.codec_name } : {}),
    ...(a?.codec_name ? { audioCodec: a.codec_name } : {}),
    ...(v?.pix_fmt ? { pixFmt: v.pix_fmt } : {}),
  };
}
