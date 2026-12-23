import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CoreError } from '../src/errors';
import { checkPreset } from '../src/media/preset';
import { parseFfprobe, R2MediaBackend } from '../src/media/r2';

const SECRET = 'SUPER-SECRET-ACCESS-KEY-VALUE';
interface Seen { method: string; url: string; headers: Record<string, string>; body: number }

/** an in-memory S3: path-style /<bucket>/<key>; remembers what it was sent */
function fakeS3(status: Record<string, number> = {}) {
  const store = new Map<string, { bytes: Buffer; type: string }>();
  const seen: Seen[] = [];
  const f = (async (url: string, init: RequestInit) => {
    const u = new URL(url);
    const key = decodeURIComponent(u.pathname.replace(/^\/[^/]+\//, ''));
    const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>));
    const body = init.body ? Buffer.from(init.body as Uint8Array) : Buffer.alloc(0);
    seen.push({ method: init.method ?? 'GET', url, headers, body: body.length });
    const forced = status[init.method ?? 'GET'];
    if (forced) return new Response('denied', { status: forced });
    if (init.method === 'PUT') {
      store.set(key, { bytes: body, type: headers['content-type'] ?? '' });
      return new Response(null, { status: 200 });
    }
    const hit = store.get(key);
    if (!hit) return new Response('nope', { status: 404 });
    if (init.method === 'DELETE') return (store.delete(key), new Response(null, { status: 204 }));
    const range = headers.range?.match(/^bytes=(\d+)-(\d+)$/);
    const out = range ? hit.bytes.subarray(Number(range[1]), Number(range[2]) + 1) : hit.bytes;
    return new Response(init.method === 'HEAD' ? null : new Uint8Array(out), { status: 200, headers: { 'content-length': String(hit.bytes.length), 'content-type': hit.type } });
  }) as unknown as typeof fetch;
  return { f, store, seen };
}
const backend = (s: ReturnType<typeof fakeS3>, extra: Partial<ConstructorParameters<typeof R2MediaBackend>[0]> = {}) =>
  new R2MediaBackend({ accountId: 'acct123', bucket: 'obolo-core-media', accessKeyId: 'AKID', secretAccessKey: SECRET, fetchImpl: s.f, now: () => new Date('2026-12-23T00:00:00Z'), ...extra });

describe('R2MediaBackend: putObject / remove', () => {
  it('writes a signed PUT to <account>.r2.cloudflarestorage.com/<bucket>/<key> with type and immutable cache header', async () => {
    const s = fakeS3();
    await backend(s).putObject('h/ab/abcd/1/fig.webp', Buffer.from('hello'), 'image/webp');
    expect(s.seen[0].method).toBe('PUT');
    expect(s.seen[0].url).toBe('https://acct123.r2.cloudflarestorage.com/obolo-core-media/h/ab/abcd/1/fig.webp');
    expect(s.seen[0].headers['content-type']).toBe('image/webp');
    expect(s.seen[0].headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(s.seen[0].headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKID\/20261223\/auto\/s3\/aws4_request, SignedHeaders=.*cache-control;content-type;host;x-amz-content-sha256;x-amz-date/);
    expect(JSON.stringify(s.seen)).not.toContain(SECRET);
    expect(s.store.get('h/ab/abcd/1/fig.webp')?.bytes.toString()).toBe('hello');
  });
  it('a failed write throws (the figure job then records `internal`) and the message carries no secret', async () => {
    const s = fakeS3({ PUT: 403 });
    const err = await backend(s).putObject('k', Buffer.from('x'), 'image/webp').catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect(String((err as Error).message)).toBe('R2 put failed: 403');
  });
  it('keys with odd characters are encoded once', async () => {
    const s = fakeS3();
    await backend(s).putObject('m/ab/a b/ü+.webp', Buffer.from('x'), 'image/webp');
    expect(s.seen[0].url).toBe('https://acct123.r2.cloudflarestorage.com/obolo-core-media/m/ab/a%20b/%C3%BC%2B.webp');
    expect(s.store.has('m/ab/a b/ü+.webp')).toBe(true);
  });
  it('remove deletes, ignores a missing object, throws on a real error', async () => {
    const s = fakeS3();
    const b = backend(s);
    await b.putObject('k', Buffer.from('x'), 'image/webp');
    await b.remove('k');
    expect(s.store.has('k')).toBe(false);
    await b.remove('k'); // 404 is fine
    await expect(backend(fakeS3({ DELETE: 500 })).remove('k')).rejects.toThrow(/500/);
  });
});

describe('R2MediaBackend: presignPut', () => {
  it('a URL on the account endpoint with the content type signed and a 15 minute expiry', async () => {
    const url = new URL(await backend(fakeS3()).presignPut('m/ab/abcd/id.webp', 'image/webp', 1234));
    expect(url.origin + url.pathname).toBe('https://acct123.r2.cloudflarestorage.com/obolo-core-media/m/ab/abcd/id.webp');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-type;host');
    expect(url.searchParams.get('X-Amz-Credential')).toBe('AKID/20261223/auto/s3/aws4_request');
    expect(url.toString()).not.toContain(SECRET);
  });
});

describe('R2MediaBackend: probe', () => {
  it('nothing uploaded -> null', async () => {
    expect(await backend(fakeS3()).probe('nope', 'image')).toBeNull();
  });
  it('storage errors are 503, not "nothing uploaded"', async () => {
    const e = await backend(fakeS3({ HEAD: 500 })).probe('k', 'image').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(CoreError);
    expect((e as CoreError).code).toBe('UPSTREAM_UNAVAILABLE');
  });
  it('an image: type, size and EXIF come from the file itself, not from what the client said', async () => {
    const s = fakeS3();
    const clean = await sharp({ create: { width: 320, height: 200, channels: 3, background: '#c33' } }).webp().toBuffer();
    s.store.set('clean.webp', { bytes: clean, type: 'image/jpeg' }); // lying content-type
    const r = await backend(s).probe('clean.webp', 'image');
    expect(r).toEqual({ bytes: clean.length, meta: { mime: 'image/webp', width: 320, height: 200, hasExif: false } });
    expect(checkPreset('image', r!.meta)).toEqual({ ok: true });

    const withExif = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#369' } }).withExif({ IFD0: { Copyright: 'x' } }).jpeg().toBuffer();
    s.store.set('exif.jpg', { bytes: withExif, type: 'image/jpeg' });
    const e = await backend(s).probe('exif.jpg', 'image');
    expect(e!.meta.hasExif).toBe(true);
    expect(checkPreset('image', e!.meta)).toMatchObject({ ok: false, field: 'exif' });
  });
  it('a png or a non-picture fails the image preset by type', async () => {
    const s = fakeS3();
    s.store.set('p.png', { bytes: await sharp({ create: { width: 8, height: 8, channels: 3, background: '#000' } }).png().toBuffer(), type: 'image/webp' });
    s.store.set('t.txt', { bytes: Buffer.from('not a picture'), type: 'image/webp' });
    expect(checkPreset('image', (await backend(s).probe('p.png', 'image'))!.meta)).toMatchObject({ ok: false, field: 'mime' });
    expect(checkPreset('image', (await backend(s).probe('t.txt', 'image'))!.meta)).toMatchObject({ ok: false, field: 'mime' });
  });
  it('an object over the probe limit is reported by size and not read', async () => {
    const s = fakeS3();
    s.store.set('big', { bytes: Buffer.alloc(5000), type: 'image/webp' });
    const r = await backend(s, { maxProbeBytes: 1000 }).probe('big', 'image');
    expect(r!.bytes).toBe(5000);
    expect(s.seen.map((x) => x.method)).toEqual(['HEAD']);
  });
  it('a model is accepted only with the glb magic', async () => {
    const s = fakeS3();
    const glb = Buffer.concat([Buffer.from('glTF'), Buffer.alloc(40)]);
    s.store.set('a.glb', { bytes: glb, type: 'application/octet-stream' });
    s.store.set('b.glb', { bytes: Buffer.from('<html>not a model at all</html>'), type: 'model/gltf-binary' });
    expect((await backend(s).probe('a.glb', 'model'))!.meta.mime).toBe('model/gltf-binary');
    expect(checkPreset('model', (await backend(s).probe('b.glb', 'model'))!.meta)).toMatchObject({ ok: false });
  });
  it('audio / video use ffprobe on a short-lived signed URL; without ffprobe it is a clear 503', async () => {
    const s = fakeS3();
    s.store.set('v.mp4', { bytes: Buffer.alloc(100), type: 'video/mp4' });
    let asked = '';
    const ff = JSON.stringify({ format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '12.5' }, streams: [{ codec_type: 'video', codec_name: 'h264', width: 720, height: 1280, pix_fmt: 'yuv420p', bit_rate: '1200000', avg_frame_rate: '30/1' }, { codec_type: 'audio', codec_name: 'aac', bit_rate: '96000' }] });
    const ok = await backend(s, { runFfprobe: async (u) => ((asked = u), ff) }).probe('v.mp4', 'video');
    expect(new URL(asked).searchParams.get('X-Amz-Expires')).toBe('120');
    expect(checkPreset('video', ok!.meta)).toEqual({ ok: true });
    const noBin = backend(s, { runFfprobe: async () => Promise.reject(Object.assign(new Error('x'), { code: 'ENOENT' })) });
    await expect(noBin.probe('v.mp4', 'video')).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
    const unreadable = backend(s, { runFfprobe: async () => Promise.reject(new Error('Invalid data')) });
    expect(checkPreset('video', (await unreadable.probe('v.mp4', 'video'))!.meta)).toMatchObject({ ok: false, field: 'mime' });
  });
});

describe('parseFfprobe', () => {
  it('audio containers map to the accepted mime types; a video stream in an audio upload is refused', () => {
    expect(parseFfprobe(JSON.stringify({ format: { format_name: 'mp3', duration: '61' }, streams: [{ codec_type: 'audio', codec_name: 'mp3', bit_rate: '128000' }] }), 'audio')).toMatchObject({ mime: 'audio/mpeg', seconds: 61, audioBitrate: 128000 });
    expect(parseFfprobe(JSON.stringify({ format: { format_name: 'mov,mp4,m4a' }, streams: [{ codec_type: 'audio' }] }), 'audio').mime).toBe('audio/mp4');
    expect(parseFfprobe(JSON.stringify({ format: { format_name: 'mov,mp4,m4a' }, streams: [{ codec_type: 'video' }, { codec_type: 'audio' }] }), 'audio').mime).toBe('application/octet-stream');
    expect(parseFfprobe('not json', 'video').mime).toBe('application/octet-stream');
  });
});

import { corsXml, DEFAULT_FILE_ORIGINS, putBucketCors } from '../src/media/bucketCors';
describe('bucket CORS rules', () => {
  it('lists our origins only, never a bare star, and allows GET/HEAD/PUT with content-type', () => {
    const x = corsXml(DEFAULT_FILE_ORIGINS);
    expect(x).toContain('<AllowedOrigin>https://obolo.life</AllowedOrigin>');
    expect(x).toContain('<AllowedOrigin>https://www.obolo.life</AllowedOrigin>');
    expect(x).not.toContain('<AllowedOrigin>*</AllowedOrigin>');
    expect(x).toContain('<AllowedMethod>PUT</AllowedMethod>');
    expect(() => corsXml(['*'])).toThrow(/not an allowed origin/);
    expect(() => corsXml(['https://x*.vercel.app'])).toThrow(/not an allowed origin/);
    expect(() => corsXml(['https://a.example/<x>'])).toThrow();
    expect(() => corsXml([])).toThrow();
  });
  it('putBucketCors signs a PUT ?cors with the md5 of the body and returns the status', async () => {
    const s = fakeS3();
    const st = await putBucketCors({ accountId: 'acct123', bucket: 'obolo-core-media', accessKeyId: 'AKID', secretAccessKey: SECRET, origins: DEFAULT_FILE_ORIGINS, fetchImpl: s.f });
    expect(st).toBe(200);
    expect(s.seen[0].url).toBe('https://acct123.r2.cloudflarestorage.com/obolo-core-media?cors=');
    expect(s.seen[0].headers['content-md5']).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(JSON.stringify(s.seen)).not.toContain(SECRET);
  });
});

import { makeWorld } from './setup';
describe('upload flow through the real backend (register -> PUT to the presigned URL -> complete)', () => {
  it('a clean webp is accepted, a lying file is rejected and removed from the bucket', async () => {
    const s = fakeS3();
    const w = await makeWorld({ backend: backend(s) });
    const me = await w.user('uploader');
    const h = { 'x-dev-user': me };
    const call = (url: string, payload: object) => w.app.inject({ method: 'POST', url, payload, headers: h });
    const { createHash } = await import('node:crypto');
    const put = (uploadUrl: string, bytes: Buffer, type: string) => {
      const key = decodeURIComponent(new URL(uploadUrl).pathname.replace(/^\/[^/]+\//, ''));
      s.store.set(key, { bytes, type });
      return key;
    };

    const good = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64'); // a valid 1x1 webp
    const r1 = (await call('/v1/media', { kind: 'image', mime: 'image/webp', bytes: good.length, sha256: createHash('sha256').update(good).digest('hex') })).json();
    expect(r1.uploadUrl).toContain('acct123.r2.cloudflarestorage.com/obolo-core-media/m/');
    put(r1.uploadUrl, good, 'image/webp');
    const done = await call(`/v1/media/${r1.mediaId}/complete`, {});
    expect(done.statusCode).toBe(200);
    expect(done.json()).toMatchObject({ state: 'ready', bytes: good.length, meta: { mime: 'image/webp', width: 1, height: 1, hasExif: false } });

    const bad = Buffer.from('this is not a picture at all');
    const r2 = (await call('/v1/media', { kind: 'image', mime: 'image/webp', bytes: bad.length, sha256: createHash('sha256').update(bad).digest('hex') })).json();
    const badKey = put(r2.uploadUrl, bad, 'image/webp');
    const refused = await call(`/v1/media/${r2.mediaId}/complete`, {});
    expect(refused.statusCode).toBe(422);
    expect(refused.json().code).toBe('BAD_MEDIA_PRESET');
    expect(s.store.has(badKey)).toBe(false); // removed from the bucket
    await w.app.close();
  });
});
