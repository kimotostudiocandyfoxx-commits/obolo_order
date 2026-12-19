import { forwardRef, HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { head3dKey, HEAD3D_TIER_MIME, mediaKey, MediaKind, rewriteUrl, urlPrefixes, writeBackend, type Head3dTier, type MediaBackend, type MediaBackends } from '@obolo/media';
import { MEDIA_POLICY, VOICE_MAX_BYTES, VOICE_MIME_TYPES } from '@obolo/shared';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { AppConfig, CONFIG } from '../config';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { mediaObjects, users } from '../db/schema';
import { clipView } from './clip-view';
import type { ClipFile } from '@obolo/shared';
import { probe, squareVideo, transcodePhoto, transcodeVideo, videoPoster } from './transcode';
import { writeFile } from 'node:fs/promises';
import { StorageService } from '../storage/storage.service';
import { mediaBackends } from './backends';

/**
 * Spec §5: the quota without the storage service (scripts, tests): 1 GB. R18: the real room is StorageService's —
 * STORAGE_MEMBER_GB (5) for a member, STORAGE_FREE_GB (1) for everyone else, + 保存の魔法; every stored file counts.
 */
export const STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024;

@Injectable()
export class MediaService {
  private readonly log = new Logger('Media');
  constructor(
    @Inject(CONFIG) private readonly cfg: AppConfig,
    private readonly db: Database,
    @Optional() @Inject(forwardRef(() => StorageService)) private readonly storage?: StorageService,
  ) {}

  /** R2 (new files) and Bunny (the files from before) — docs/media.md */
  private get backends(): MediaBackends {
    return mediaBackends(this.cfg);
  }

  /** a file's URL as asked, and its R2 form when it is an old Bunny URL (a page loaded before the switch still sends it) */
  private sameFile(url: string): string[] {
    const c = this.cfg;
    if (!c.BUNNY_CDN_HOST || !this.backends.r2 || !c.R2_PUBLIC_BASE) return [url];
    const r2 = rewriteUrl(url, urlPrefixes({ cdnHost: c.BUNNY_CDN_HOST }, { publicBase: c.R2_PUBLIC_BASE }));
    return r2 === url ? [url] : [url, r2];
  }

  async uploadVoice(userId: string, mimeHeader: string | undefined, body: unknown, requestOrigin: string) {
    const mime = (mimeHeader ?? '').split(';')[0].trim().toLowerCase();
    if (!(VOICE_MIME_TYPES as readonly string[]).includes(mime)) {
      throw apiError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'UNSUPPORTED_AUDIO', `Unsupported audio type: ${mime || 'none'}`);
    }
    if (!Buffer.isBuffer(body) || body.length === 0) throw apiError(HttpStatus.BAD_REQUEST, 'EMPTY_UPLOAD', 'No audio received');
    if (body.length > VOICE_MAX_BYTES) throw apiError(HttpStatus.PAYLOAD_TOO_LARGE, 'TOO_LARGE', 'Audio file too large');
    return this.store(userId, 'voice', mime, body, requestOrigin);
  }

  /** A Venus radio show's recording, kept as it was recorded (opus / aac from the booth). */
  async uploadShow(userId: string, mimeHeader: string | undefined, file: string, requestOrigin: string) {
    const mime = (mimeHeader ?? '').split(';')[0].trim().toLowerCase();
    if (!(VOICE_MIME_TYPES as readonly string[]).includes(mime)) {
      throw apiError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'UNSUPPORTED_AUDIO', `Unsupported audio type: ${mime || 'none'}`);
    }
    return this.store(userId, 'show', mime, await readFile(file), requestOrigin);
  }

  /** A photo (Jupiter roots etc.): re-encoded to WebP ≤ 1600 px before it is stored. */
  async uploadPhoto(userId: string, mimeHeader: string | undefined, file: string, requestOrigin: string) {
    const mime = (mimeHeader ?? '').split(';')[0].trim().toLowerCase();
    if (!mime.startsWith('image/')) throw apiError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'UNSUPPORTED_IMAGE', `Unsupported image type: ${mime || 'none'}`);
    let out: Awaited<ReturnType<typeof transcodePhoto>>;
    try {
      out = await transcodePhoto(await readFile(file));
    } catch {
      throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'BAD_IMAGE', 'Could not read this image');
    }
    const m = await this.store(userId, 'photo', 'image/webp', out.data, requestOrigin);
    return { ...m, width: out.width, height: out.height };
  }

  /**
   * A video (Jupiter 8 s posts, Mars …): re-encoded to 720p / ~1.5 Mbps MP4 and trimmed to
   * `maxSeconds`, plus a small WebP poster for lists.
   */
  async uploadVideo(userId: string, mimeHeader: string | undefined, file: string, maxSeconds: number, requestOrigin: string) {
    const mime = (mimeHeader ?? '').split(';')[0].trim().toLowerCase();
    if (!mime.startsWith('video/')) throw apiError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'UNSUPPORTED_VIDEO', `Unsupported video type: ${mime || 'none'}`);
    const limit = Math.max(1, Math.min(MEDIA_POLICY.video.maxSeconds, Math.floor(maxSeconds) || MEDIA_POLICY.video.maxSeconds));
    const dir = await mkdtemp(join(tmpdir(), 'obolo-v-'));
    try {
      const info = await probe(file).catch(() => null);
      if (!info?.hasVideo) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'BAD_VIDEO', 'Could not read this video');
      const outFile = join(dir, 'out.mp4');
      try {
        await transcodeVideo(file, outFile, limit);
      } catch (e) {
        this.log.warn(`transcode failed: ${e instanceof Error ? e.message : String(e)}`);
        throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'BAD_VIDEO', 'Could not convert this video');
      }
      const out = await probe(outFile);
      const poster = await videoPoster(outFile, join(dir, 'poster.png'));
      const p = await this.store(userId, 'poster', 'image/webp', poster, requestOrigin);
      const v = await this.store(userId, 'video', 'video/mp4', await readFile(outFile), requestOrigin);
      return { ...v, posterUrl: p.url, seconds: Math.round(out.seconds * 10) / 10, width: out.width, height: out.height };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  /** Generated audio (Mercury instrumentals, later vocals / mixes). */
  storeAudio(userId: string, mime: string, data: Buffer, requestOrigin: string) {
    return this.store(userId, 'audio', mime, data, requestOrigin);
  }

  /** client 2026-11-27: a ダチ voice message made ready on the server (the cleaned voice, its mix): a voice like an upload */
  storeVoice(userId: string, mime: string, data: Buffer, requestOrigin: string) {
    return this.store(userId, 'voice', mime, data, requestOrigin);
  }

  /** Generated images (NEO look, Bati). */
  storeImage(userId: string, kind: MediaKind, mime: string, data: Buffer, requestOrigin: string) {
    return this.store(userId, kind, mime, data, requestOrigin);
  }

  /** Bluena's 📎: a private file (kind 'file') with what it is in `meta`; `id` chosen by the caller (a film and its poster) */
  storeFile(userId: string, mime: string, data: Buffer, meta: Record<string, unknown>, requestOrigin: string, id?: string) {
    return this.store(userId, 'file', mime, data, requestOrigin, { meta, id });
  }

  /**
   * One tier of a member's 3D head (design/spec/user-head-pipeline.md §4): kind 'head3d', key head3d/<shard>/<user>/<v>/<tier>
   * (one folder per head version: immutable, a new head = new paths). Owner 2026-12-19: head files are NOT counted in the
   * member's storage quota (system-made, small) but kept strictly apart per member and version, with their own accounting
   * line (head3dUsage) and their own removal (removeHead3d) — never mixed with the member's uploads.
   */
  storeHead3d(userId: string, version: string, tier: Head3dTier, data: Buffer, requestOrigin: string) {
    return this.store(userId, 'head3d', HEAD3D_TIER_MIME[tier], data, requestOrigin, { key: head3dKey(userId, version, tier), meta: { head3d: version, tier } });
  }

  private async store(userId: string, kind: MediaKind, mime: string, data: Buffer, requestOrigin: string, opts: { meta?: Record<string, unknown>; id?: string; key?: string } = {}) {
    const own = kind !== 'head3d'; // head3d: its own accounting line, outside the member's quota (owner 2026-12-19)
    if (!own) {
      /* no room check, no storage_usage_bytes: see head3dUsage */
    } else if (this.storage) {
      // R18: every file the member owns counts (uploads, works, versions, stems …); over the room nothing new is stored
      await this.storage.assertRoom(userId, data.length);
    } else {
      const [u] = await this.db.write.select({ used: users.storageUsageBytes }).from(users).where(eq(users.id, userId));
      if ((u?.used ?? 0) + data.length > STORAGE_QUOTA_BYTES) throw apiError(HttpStatus.PAYLOAD_TOO_LARGE, 'STORAGE_QUOTA', 'Storage quota exceeded');
    }
    const id = opts.id ?? crypto.randomUUID();
    const key = opts.key ?? mediaKey(kind, userId, mime, id);
    const backend = writeBackend(this.backends);
    let url: string;
    let storage: 'r2' | 'bunny' | 'db';
    if (backend) {
      url = await backend.put(key, data, mime);
      storage = backend.name;
    } else {
      // Dev / preview fallback only (P-MEDIA-1). Production always has R2 (or Bunny).
      url = `${(this.cfg.PUBLIC_API_URL ?? requestOrigin).replace(/\/$/, '')}/media/${id}`;
      storage = 'db';
    }
    await this.db.write.transaction(async (tx) => {
      await tx.insert(mediaObjects).values({
        id,
        userId,
        kind,
        mime,
        sizeBytes: data.length,
        storage,
        key,
        url,
        data: storage === 'db' ? data : null,
        ...(opts.meta ? { meta: opts.meta } : {}),
      });
      if (own)
        await tx
          .update(users)
          .set({ storageUsageBytes: sql`${users.storageUsageBytes} + ${data.length}` })
          .where(eq(users.id, userId));
    });
    return { id, url, mime, sizeBytes: data.length };
  }

  /** Keep a file the server made for the user (an MV, its poster…). */
  storeGenerated(userId: string, kind: MediaKind, mime: string, data: Buffer, requestOrigin: string) {
    return this.store(userId, kind, mime, data, requestOrigin);
  }

  /** The bytes of one of the user's own files, found by its URL (MV materials, a song to put under it). */
  async bytesByUrl(userId: string, url: string): Promise<Buffer | null> {
    const [m] = await this.db.write
      .select({ data: mediaObjects.data, url: mediaObjects.url })
      .from(mediaObjects)
      .where(and(inArray(mediaObjects.url, this.sameFile(url)), eq(mediaObjects.userId, userId), isNull(mediaObjects.deletedAt)));
    if (!m) return null;
    if (m.data) return m.data;
    const res = await fetch(m.url, { signal: AbortSignal.timeout(120_000) });
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }

  /** One of the user's files by id (any kind): its URL. */
  async ownedAny(userId: string, id: string) {
    const [m] = await this.db.write
      .select({ id: mediaObjects.id, url: mediaObjects.url, kind: mediaObjects.kind })
      .from(mediaObjects)
      .where(and(eq(mediaObjects.id, id), eq(mediaObjects.userId, userId), isNull(mediaObjects.deletedAt)));
    return m ?? null;
  }

  /** one of the user's 📎 files, as Bluena shows it (a film's poster is not one) */
  async getOwnedFile(userId: string, id: string): Promise<ClipFile | null> {
    const [m] = await this.db.write
      .select()
      .from(mediaObjects)
      .where(and(eq(mediaObjects.id, id), eq(mediaObjects.userId, userId), eq(mediaObjects.kind, 'file'), isNull(mediaObjects.deletedAt)));
    const v = m ? clipView(m) : null;
    return v;
  }

  async getOwned(userId: string, id: string, kind: MediaKind) {
    const [m] = await this.db.write
      .select({ id: mediaObjects.id, url: mediaObjects.url })
      .from(mediaObjects)
      .where(and(eq(mediaObjects.id, id), eq(mediaObjects.userId, userId), eq(mediaObjects.kind, kind), isNull(mediaObjects.deletedAt)));
    return m ?? null;
  }

  async readDbBlob(id: string) {
    const [m] = await this.db.read
      .select({ mime: mediaObjects.mime, data: mediaObjects.data })
      .from(mediaObjects)
      // Bluena's 📎 files are private: never here (GET /media/files/:id checks who asks)
      .where(and(eq(mediaObjects.id, id), eq(mediaObjects.storage, 'db'), ne(mediaObjects.kind, 'file'), isNull(mediaObjects.deletedAt)));
    return m?.data ? m : null;
  }

  /** Delete one of the user's files by its URL (an old mix after an edit): the stored object (R2 / Bunny), row, quota. */
  async removeByUrl(userId: string, url: string): Promise<void> {
    const [m] = await this.db.write
      .update(mediaObjects)
      .set({ deletedAt: new Date(), data: null })
      .where(and(inArray(mediaObjects.url, this.sameFile(url)), eq(mediaObjects.userId, userId), isNull(mediaObjects.deletedAt)))
      .returning({ key: mediaObjects.key, storage: mediaObjects.storage, moveState: mediaObjects.moveState, size: mediaObjects.sizeBytes, kind: mediaObjects.kind });
    if (!m) return;
    if (m.kind !== 'head3d')
      await this.db.write
      .update(users)
      .set({ storageUsageBytes: sql`GREATEST(${users.storageUsageBytes} - ${m.size}, 0)` })
      .where(eq(users.id, userId));
    await Promise.all(holdersOf(this.backends, m.storage, m.moveState).map((b) => b.delete(m.key).catch(() => undefined)));
  }

  /** the member's 3D head files: their own accounting line (bytes, files), outside the storage quota (owner 2026-12-19) */
  async head3dUsage(userId: string): Promise<{ bytes: number; files: number }> {
    const [r] = await this.db.write
      .select({ bytes: sql<number>`COALESCE(SUM(${mediaObjects.sizeBytes}), 0)`, files: sql<number>`COUNT(*)` })
      .from(mediaObjects)
      .where(and(eq(mediaObjects.userId, userId), eq(mediaObjects.kind, 'head3d'), isNull(mediaObjects.deletedAt)));
    return { bytes: Number(r?.bytes ?? 0), files: Number(r?.files ?? 0) };
  }

  /**
   * Remove the member's 3D head files: one version (`version`), or every version (none given). Only the member's own
   * head3d rows (key head3d/<shard>/<userId>/<version>/…); the stored objects go from R2 / Bunny. Returns how many files went.
   */
  async removeHead3d(userId: string, version?: string): Promise<number> {
    const like = `head3d/%/${userId}/${version ? `${version}/` : ''}%`;
    const gone = await this.db.write
      .update(mediaObjects)
      .set({ deletedAt: new Date(), data: null })
      .where(and(eq(mediaObjects.userId, userId), eq(mediaObjects.kind, 'head3d'), isNull(mediaObjects.deletedAt), sql`${mediaObjects.key} LIKE ${like}`))
      .returning({ key: mediaObjects.key, storage: mediaObjects.storage, moveState: mediaObjects.moveState });
    await Promise.all(gone.flatMap((m) => holdersOf(this.backends, m.storage, m.moveState).map((b) => b.delete(m.key).catch(() => undefined))));
    return gone.length;
  }

  /**
   * client 2026-12-09 (アカウントをけす): every file the member owns — the rows marked deleted (bytes dropped) and the
   * stored objects removed from R2 / Bunny, in pages. Returns how many files went.
   */
  async removeAllOf(userId: string, page = 200): Promise<number> {
    let total = 0;
    for (;;) {
      const rows = await this.db.write
        .select({ id: mediaObjects.id })
        .from(mediaObjects)
        .where(and(eq(mediaObjects.userId, userId), isNull(mediaObjects.deletedAt)))
        .limit(page);
      if (!rows.length) break;
      const gone = await this.db.write
        .update(mediaObjects)
        .set({ deletedAt: new Date(), data: null })
        .where(inArray(mediaObjects.id, rows.map((r) => r.id)))
        .returning({ key: mediaObjects.key, storage: mediaObjects.storage, moveState: mediaObjects.moveState });
      await Promise.all(gone.flatMap((m) => holdersOf(this.backends, m.storage, m.moveState).map((b) => b.delete(m.key).catch(() => undefined))));
      total += gone.length;
      if (rows.length < page) break;
    }
    await this.db.write.update(users).set({ storageUsageBytes: 0 }).where(eq(users.id, userId));
    return total;
  }

  /** The bytes of one of the user's own generated audio files, found by its URL (e.g. an instrumental to sing over). */
  async audioByUrl(userId: string, url: string): Promise<Buffer | null> {
    const [m] = await this.db.write
      .select({ data: mediaObjects.data, url: mediaObjects.url })
      .from(mediaObjects)
      .where(and(inArray(mediaObjects.url, this.sameFile(url)), eq(mediaObjects.userId, userId), eq(mediaObjects.kind, 'audio'), isNull(mediaObjects.deletedAt)));
    if (!m) return null;
    if (m.data) return m.data;
    const res = await fetch(m.url, { signal: AbortSignal.timeout(60_000) });
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }

  /**
   * A square copy of one of the user's videos (Mars posts are square): centre-cropped, with a
   * poster. The original stays as it is in the 裏スタジオ.
   */
  async squareCopy(userId: string, url: string, maxSeconds: number, requestOrigin: string) {
    const [m] = await this.db.write
      .select({ data: mediaObjects.data, url: mediaObjects.url })
      .from(mediaObjects)
      .where(and(inArray(mediaObjects.url, this.sameFile(url)), eq(mediaObjects.userId, userId), eq(mediaObjects.kind, 'video'), isNull(mediaObjects.deletedAt)));
    if (!m) throw apiError(HttpStatus.NOT_FOUND, 'MEDIA_NOT_FOUND', 'Video not found');
    const bytes = m.data ?? (await fetch(m.url, { signal: AbortSignal.timeout(120_000) }).then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null)));
    if (!bytes) throw apiError(HttpStatus.BAD_GATEWAY, 'MEDIA_UNAVAILABLE', 'Could not read the video');
    const dir = await mkdtemp(join(tmpdir(), 'obolo-sq-'));
    try {
      await writeFile(join(dir, 'in'), bytes);
      const out = join(dir, 'square.mp4');
      try {
        await squareVideo(join(dir, 'in'), out, maxSeconds);
      } catch (e) {
        this.log.warn(`square crop failed: ${e instanceof Error ? e.message : String(e)}`);
        throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'BAD_VIDEO', 'Could not convert this video');
      }
      const info = await probe(out);
      const poster = await videoPoster(out, join(dir, 'poster.png'));
      const p = await this.store(userId, 'poster', 'image/webp', poster, requestOrigin);
      const v = await this.store(userId, 'video', 'video/mp4', await readFile(out), requestOrigin);
      return { url: v.url, posterUrl: p.url, seconds: Math.round(info.seconds * 10) / 10 };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  /** The bytes of one of the user's generated images (to edit it). */
  async imageData(userId: string, id: string, kind: MediaKind): Promise<{ data: Buffer; mime: string } | null> {
    const [m] = await this.db.write
      .select({ mime: mediaObjects.mime, data: mediaObjects.data, url: mediaObjects.url, storage: mediaObjects.storage })
      .from(mediaObjects)
      .where(and(eq(mediaObjects.id, id), eq(mediaObjects.userId, userId), eq(mediaObjects.kind, kind), isNull(mediaObjects.deletedAt)));
    if (!m) return null;
    if (m.data) return { data: m.data, mime: m.mime };
    const res = await fetch(m.url);
    if (!res.ok) return null;
    return { data: Buffer.from(await res.arrayBuffer()), mime: m.mime };
  }
}

/**
 * Every backend that may hold a copy of a stored file, so a delete removes them all: its own one, plus R2 for a Bunny
 * file (a copy may be there, even one a stopped copy left half-way), plus Bunny for an R2 file that was moved from it
 * (its original stays until Bunny is cancelled). 'db' rows have none.
 */
export function holdersOf(b: MediaBackends, storage: string, moveState: string | null): MediaBackend[] {
  const out: MediaBackend[] = [];
  if (b.r2 && (storage === 'r2' || storage === 'bunny')) out.push(b.r2);
  if (b.bunny && (storage === 'bunny' || (storage === 'r2' && moveState !== null))) out.push(b.bunny);
  return out;
}
