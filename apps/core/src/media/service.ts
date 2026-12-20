import { and, eq, ne, sql } from 'drizzle-orm';
import type { MediaKind, MediaRegisterDto } from '@obolo/core-types';
import { media } from '../db/schema';
import { CoreError } from '../errors';
import { uuidv7 } from '../ids';
import type { MoneyConfig } from '../money/context';
import { lockUserMoney, type Q } from '../money/ledger';
import { assertMayMake } from '../money/storage';
import type { MediaBackend } from './backend';
import { checkPreset, EXT_OF_MIME } from './preset';

type MediaRow = typeof media.$inferSelect;

/** the key always contains the owner id (deleting a user = deleting the prefix) */
export const storageKeyOf = (ownerId: string, mediaId: string, mime: string): string => `m/${ownerId.slice(0, 2)}/${ownerId}/${mediaId}.${EXT_OF_MIME[mime] ?? 'bin'}`;

const KIND_OF_MIME = (mime: string): MediaKind | null => (mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'audio' : mime.startsWith('video/') ? 'video' : mime.startsWith('model/') ? 'model' : null);

/**
 * POST /v1/media: registers an upload. Refused while a storage bill is unpaid (`MANA_SHORT`), over the hidden per-file cap (`FILE_TOO_LARGE`) or
 * over the hidden total cap (`QUOTA_EXCEEDED`). MEDIA IS STORED ONCE: the same file (same owner, same sha256) that is already pending or ready
 * returns the same media id and nothing new to upload or pay for.
 */
export async function registerMedia(q: Q, m: MoneyConfig, backend: MediaBackend, o: { userId: string; kind: MediaKind; mime: string; bytes: number; sha256: string; now: Date }): Promise<MediaRegisterDto> {
  if (KIND_OF_MIME(o.mime) !== o.kind) throw new CoreError('BAD_MEDIA_PRESET', 'mime does not match the kind');
  if (!(o.mime in EXT_OF_MIME)) throw new CoreError('BAD_MEDIA_PRESET', 'mime: this type is not accepted');
  if (o.bytes > m.maxFileBytes) throw new CoreError('FILE_TOO_LARGE', 'File too large');
  const row = await q.transaction(async (tx) => {
    await lockUserMoney(tx, o.userId, m.test, o.now); // one registration at a time per user: no double rows for one file
    const [same] = await tx.select().from(media).where(and(eq(media.ownerId, o.userId), eq(media.sha256, o.sha256), ne(media.state, 'deleted'))).limit(1);
    if (same) return { row: same, existing: true };
    await assertMayMake(tx, m, o.userId, o.now);
    const used = await usedIncludingPending(tx, o.userId);
    if (used + o.bytes > m.totalQuotaBytes) throw new CoreError('QUOTA_EXCEEDED', 'Storage limit reached');
    const id = uuidv7(o.now.getTime());
    const [made] = await tx
      .insert(media)
      .values({ id, ownerId: o.userId, kind: o.kind, mime: o.mime, bytes: o.bytes, sha256: o.sha256, storageKey: storageKeyOf(o.userId, id, o.mime), state: 'pending', meta: {}, test: m.test, createdAt: o.now })
      .returning();
    return { row: made, existing: false };
  });
  const ready = row.row.state === 'ready';
  return {
    mediaId: row.row.id,
    state: ready ? 'ready' : 'pending',
    existing: row.existing,
    uploadUrl: ready ? null : await backend.presignPut(row.row.storageKey, row.row.mime, row.row.bytes),
    storageKey: row.row.storageKey,
  };
}

async function usedIncludingPending(q: Q, userId: string): Promise<number> {
  const [r] = await q.select({ n: sql<string>`coalesce(sum(${media.bytes}), 0)::text` }).from(media).where(and(eq(media.ownerId, userId), ne(media.state, 'deleted')));
  return Number(r?.n ?? 0);
}

/**
 * POST /v1/media/:id/complete: the file is in the store; read it (probe, never convert) and accept it only if it fits the preset. A rejected
 * file is marked deleted and removed from the store. Accepting again is a no-op. The stored size is the size of the object that was uploaded.
 */
export async function completeMedia(q: Q, m: MoneyConfig, backend: MediaBackend, o: { userId: string; mediaId: string; now: Date }): Promise<MediaRow> {
  const [row] = await q.select().from(media).where(and(eq(media.id, o.mediaId), eq(media.ownerId, o.userId))).limit(1);
  if (!row || row.state === 'deleted') throw new CoreError('NOT_FOUND', 'Media not found');
  if (row.state === 'ready') return row;
  const reject = async (err: CoreError): Promise<never> => {
    await q.update(media).set({ state: 'deleted' }).where(and(eq(media.id, row.id), eq(media.state, 'pending')));
    await backend.remove(row.storageKey);
    throw err;
  };
  const probed = await backend.probe(row.storageKey, row.kind);
  if (!probed) throw new CoreError('BAD_REQUEST', 'Nothing was uploaded for this media yet');
  if (probed.bytes > m.maxFileBytes) return reject(new CoreError('FILE_TOO_LARGE', 'File too large'));
  const verdict = checkPreset(row.kind as MediaKind, probed.meta);
  if (!verdict.ok) return reject(new CoreError('BAD_MEDIA_PRESET', `${verdict.field}: ${verdict.reason}`));
  if (probed.bytes !== row.bytes) return reject(new CoreError('BAD_MEDIA_PRESET', 'bytes: the uploaded size differs from the registered size'));
  const used = (await usedIncludingPending(q, o.userId)) - row.bytes;
  if (used + probed.bytes > m.totalQuotaBytes) return reject(new CoreError('QUOTA_EXCEEDED', 'Storage limit reached'));
  const [done] = await q.update(media).set({ state: 'ready', bytes: probed.bytes, meta: { ...probed.meta } }).where(and(eq(media.id, row.id), eq(media.state, 'pending'))).returning();
  if (!done) {
    const [again] = await q.select().from(media).where(eq(media.id, row.id)).limit(1);
    return again;
  }
  return done;
}
