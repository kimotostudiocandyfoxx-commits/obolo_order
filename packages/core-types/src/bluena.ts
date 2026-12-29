import { z } from 'zod';

/**
 * Bluena in the core (stage 3A, COLLECT-FOLDERS.md). The member's shelf = two fixed rows computed at read time ('made' = own works, 'collected' = what they kept)
 * plus their own folders. Limits are the owner's decision of 2026-12-20; the web mirrors them in lib/moon3d/collectionModel.ts (a test pins the two).
 */
export const BLUENA_LIMITS = { folderMax: 888, savedMax: 8888, folderItemsMax: 8888, folderTitleMax: 12 } as const;
export const MADE_ROW_ID = 'made';
export const COLLECTED_ROW_ID = 'collected';

/** one thing on the shelf, as the dome browser draws it (`id` is the work id for the member's own works and the collect id for kept ones) */
export const BluenaItemDto = z.object({
  id: z.guid(),
  source: z.enum(['made', 'collected']),
  kind: z.enum(['art', 'song', 'voice']),
  title: z.string(),
  imageUrl: z.string().optional(),
  audioUrl: z.string().optional(),
  author: z.string(),
  authorId: z.guid().nullable(),
  /** where it came from: 'jupiter' | 'mercury' | 'saturn' for works, 'moon' for a picture received in a chat */
  planet: z.string(),
  bytes: z.number().int().nonnegative(),
  /** ms since the epoch: when it was made / kept */
  at: z.number(),
  /** the chat message a kept copy came from (null for the member's own works and public works kept from a planet) */
  fromMessage: z.guid().nullable(),
  /** the member's OWN works only: 'ready' = never flown (can still be flown to its planet), 'posted' = flown (flying or inside), 'back' = taken back (cannot be flown again). Absent on kept items. */
  fly: z.enum(['ready', 'posted', 'back']).optional(),
});
export type BluenaItemDto = z.infer<typeof BluenaItemDto>;

export const BluenaFolderDto = z.object({
  id: z.guid(),
  title: z.string(),
  position: z.number().int(),
  version: z.number().int(),
  /** the entries in the folder's order (ids of BluenaItemDto) */
  items: z.array(z.guid()),
});
export type BluenaFolderDto = z.infer<typeof BluenaFolderDto>;

/** GET /v1/me/bluena: the whole shelf in one answer (the web builds its CollectionSource from it) */
export const BluenaDto = z.object({
  made: z.array(BluenaItemDto),
  collected: z.array(BluenaItemDto),
  folders: z.array(BluenaFolderDto),
  listVersion: z.number().int(),
  /** the bag: true when the member's storage bill is unpaid, so nothing more can be kept (the UI says 「いっぱいです」) */
  bagFull: z.boolean(),
  savedCount: z.number().int(),
});
export type BluenaDto = z.infer<typeof BluenaDto>;

/** POST /v1/me/collects: keep a received chat item (messageId) or a friend's public work (workId) — exactly one */
export const CollectBody = z
  .object({ messageId: z.guid().optional(), workId: z.guid().optional() })
  .strict()
  .refine((b) => (b.messageId ? 1 : 0) + (b.workId ? 1 : 0) === 1, { message: 'messageId or workId (one of them)' });
export type CollectBody = z.infer<typeof CollectBody>;
export const CollectResult = z.object({ item: BluenaItemDto, already: z.boolean() });
export type CollectResult = z.infer<typeof CollectResult>;

export const FolderCreateBody = z.object({ title: z.string().trim().min(1).max(BLUENA_LIMITS.folderTitleMax) }).strict();
export const FolderRenameBody = FolderCreateBody;
export const FolderOrderBody = z.object({ ids: z.array(z.guid()).max(BLUENA_LIMITS.folderMax) }).strict();
/** an entry is the member's own work or one of their collects: the id says which */
export const FolderItemBody = z.object({ itemId: z.guid(), at: z.number().int().min(0).optional() }).strict();
