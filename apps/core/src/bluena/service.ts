import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { BLUENA_LIMITS, planetOfKind, type BluenaDto, type BluenaFolderDto, type BluenaItemDto, type CollectResult, type WorkKind } from '@obolo/core-types';
import type { Db } from '../db/db';
import { media, users, works, workVersions } from '../db/schema';
import { messages } from '../db/schema-chat';
import { collectFolderItems, collectFolders, collectLists, collects } from '../db/schema-collect';
import { CoreError, notFound } from '../errors';
import { uuidv7 } from '../ids';
import { storageStanding } from '../money/storage';
import { accessThread } from '../chat/service';
import { assertMayEnter, loadOwner } from '../plazas/service';
import { mediaUrl } from '../works/mapping';

/**
 * Bluena in the core (stage 3A step 2, design: COLLECT-FOLDERS.md + ATTACHMENTS.md). What is stored: `collects` (kept items of other people), the member's own folders and
 * their entries. What is computed: the two fixed rows ('made' = the member's own works, 'collected' = their collects, newest first). Keeping is final: there is no
 * un-collect; a copy goes only when the sender unsends the message it came from (policy A) or when the work / the file is gone. Reads skip anything whose work is
 * deleted or whose file is not ready, so nothing broken is ever shown (the nightly sweep of orphans is NOT built yet).
 */
export interface BluenaCtx {
  db: Db;
  clock: () => Date;
  mediaBase: string;
  graceDays: number;
}
type CollectRow = typeof collects.$inferSelect;
type WorkRow = typeof works.$inferSelect;
type MediaRow = typeof media.$inferSelect;
/** the kinds a member can keep (voice joins with Saturn: a voice can only exist once Saturn is open, so this list is safe to keep ahead of the flag) */
const RELEASED: WorkKind[] = ['art', 'song', 'voice'];

// ---- reading the shelf -------------------------------------------------------------------------------------------------------------

async function mediaMap(db: Db, ids: string[]): Promise<Map<string, MediaRow>> {
  const m = new Map<string, MediaRow>();
  if (ids.length) for (const r of await db.select().from(media).where(and(inArray(media.id, [...new Set(ids)]), eq(media.state, 'ready')))) m.set(r.id, r);
  return m;
}
async function authorNames(db: Db, ids: (string | null)[]): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  const list = [...new Set(ids.filter((x): x is string => !!x))];
  if (list.length) for (const u of await db.select({ id: users.id, n: users.displayName }).from(users).where(inArray(users.id, list))) m.set(u.id, u.n);
  return m;
}
interface WorkBits {
  main?: MediaRow;
  cover?: MediaRow;
  bytes: number;
}
/** a work's main file / cover / total bytes from its current version (only ready files count) */
async function workBits(db: Db, rows: WorkRow[]): Promise<Map<string, WorkBits>> {
  const out = new Map<string, WorkBits>();
  if (!rows.length) return out;
  const vs = await db.select().from(workVersions).where(inArray(workVersions.workId, rows.map((r) => r.id)));
  const byKey = new Map(vs.map((v) => [`${v.workId}:${v.version}`, v]));
  const ids: string[] = [];
  for (const r of rows) {
    if (r.coverMediaId) ids.push(r.coverMediaId);
    for (const ref of byKey.get(`${r.id}:${r.currentVersion}`)?.mediaRefs ?? []) ids.push(ref.mediaId);
  }
  const mm = await mediaMap(db, ids);
  for (const r of rows) {
    const refs = byKey.get(`${r.id}:${r.currentVersion}`)?.mediaRefs ?? [];
    const mainRole = r.kind === 'song' || r.kind === 'voice' ? 'audio' : 'main';
    const main = refs.find((x) => x.role === mainRole);
    const cov = r.coverMediaId ?? refs.find((x) => x.role === 'cover')?.mediaId;
    const mainRow = main ? mm.get(main.mediaId) : undefined;
    const coverRow = cov ? mm.get(cov) : undefined;
    const sum = new Set([mainRow?.id, coverRow?.id].filter((x): x is string => !!x));
    out.set(r.id, { main: mainRow, cover: coverRow, bytes: [...sum].reduce((a, id) => a + (mm.get(id)?.bytes ?? 0), 0) });
  }
  return out;
}

function workItem(base: string, w: WorkRow, bits: WorkBits | undefined, o: { id: string; source: 'made' | 'collected'; author: string; at: Date; fromMessage: string | null }): BluenaItemDto | null {
  if (!bits?.main) return null;
  const kind = w.kind as 'art' | 'song' | 'voice';
  const url = (m: MediaRow | undefined) => (m ? mediaUrl(base, m.storageKey) : undefined);
  return {
    id: o.id, source: o.source, kind, title: w.title,
    imageUrl: kind === 'art' ? url(bits.main) : url(bits.cover ?? undefined),
    ...(kind === 'song' || kind === 'voice' ? { audioUrl: url(bits.main) } : {}),
    author: o.author, authorId: w.ownerId, planet: planetOfKind[kind], bytes: bits.bytes, at: o.at.getTime(), fromMessage: o.fromMessage,
    ...(o.source === 'made' ? { fly: w.takenBackAt ? ('back' as const) : w.postedAt ? ('posted' as const) : ('ready' as const) } : {}),
  };
}

/** the member's own works as the 'made' row (newest first) */
async function madeItems(c: BluenaCtx, userId: string, limit: number): Promise<BluenaItemDto[]> {
  const rows = await c.db.select().from(works).where(and(eq(works.ownerId, userId), isNull(works.deletedAt), inArray(works.kind, RELEASED))).orderBy(desc(works.createdAt), desc(works.id)).limit(limit);
  const bits = await workBits(c.db, rows);
  const names = await authorNames(c.db, [userId]);
  return rows.map((w) => workItem(c.mediaBase, w, bits.get(w.id), { id: w.id, source: 'made', author: names.get(userId) ?? '', at: w.createdAt, fromMessage: null })).filter((x): x is BluenaItemDto => !!x);
}

/** the member's collects as the 'collected' row (newest first); a collect whose work is deleted or whose file is gone is skipped */
async function collectedItems(c: BluenaCtx, userId: string, limit: number): Promise<BluenaItemDto[]> {
  const rows = await c.db.select().from(collects).where(eq(collects.userId, userId)).orderBy(desc(collects.collectedAt), desc(collects.id)).limit(limit);
  const wids = rows.map((r) => r.workId).filter((x): x is string => !!x);
  const wrows = wids.length ? await c.db.select().from(works).where(and(inArray(works.id, wids), isNull(works.deletedAt))).then((a) => new Map(a.map((w) => [w.id, w]))) : new Map<string, WorkRow>();
  const bits = await workBits(c.db, [...wrows.values()]);
  const mm = await mediaMap(c.db, rows.map((r) => r.mediaId).filter((x): x is string => !!x));
  const names = await authorNames(c.db, rows.map((r) => r.authorId));
  const out: BluenaItemDto[] = [];
  for (const r of rows) {
    const author = (r.authorId && names.get(r.authorId)) || '';
    if (r.workId) {
      const w = wrows.get(r.workId);
      const it = w ? workItem(c.mediaBase, w, bits.get(w.id), { id: r.id, source: 'collected', author, at: r.collectedAt, fromMessage: r.sourceMessageId }) : null;
      if (it) out.push(it);
    } else if (r.mediaId) {
      const m = mm.get(r.mediaId);
      if (m) out.push({ id: r.id, source: 'collected', kind: 'art', title: r.title, imageUrl: mediaUrl(c.mediaBase, m.storageKey), author, authorId: r.authorId, planet: 'moon', bytes: m.bytes, at: r.collectedAt.getTime(), fromMessage: r.sourceMessageId });
    }
  }
  return out;
}

async function bagFull(c: BluenaCtx, userId: string): Promise<boolean> {
  return (await storageStanding(c.db, { graceDays: c.graceDays }, userId, c.clock())).debtTenths > 0;
}
export async function savedCount(db: Db, userId: string): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(collects).where(eq(collects.userId, userId));
  return r?.n ?? 0;
}
async function listVersion(db: Db, userId: string): Promise<number> {
  const [r] = await db.select().from(collectLists).where(eq(collectLists.userId, userId)).limit(1);
  return r?.version ?? 1;
}

/** GET /v1/me/bluena: the whole shelf */
export async function loadShelf(c: BluenaCtx, userId: string): Promise<BluenaDto> {
  const made = await madeItems(c, userId, BLUENA_LIMITS.savedMax);
  const collected = await collectedItems(c, userId, BLUENA_LIMITS.savedMax);
  const shown = new Set([...made, ...collected].map((i) => i.id));
  const frows = await c.db.select().from(collectFolders).where(eq(collectFolders.userId, userId)).orderBy(asc(collectFolders.position), asc(collectFolders.id));
  const items = frows.length ? await c.db.select().from(collectFolderItems).where(inArray(collectFolderItems.folderId, frows.map((f) => f.id))).orderBy(asc(collectFolderItems.position), asc(collectFolderItems.id)) : [];
  const folders: BluenaFolderDto[] = frows.map((f) => ({
    id: f.id, title: f.title, position: f.position, version: f.version,
    items: items.filter((i) => i.folderId === f.id).map((i) => (i.workId ?? i.collectId) as string).filter((id) => shown.has(id)),
  }));
  return { made, collected, folders, listVersion: await listVersion(c.db, userId), bagFull: await bagFull(c, userId), savedCount: await savedCount(c.db, userId) };
}

// ---- keeping (collect) -------------------------------------------------------------------------------------------------------------

async function assertRoom(c: BluenaCtx, userId: string): Promise<void> {
  if ((await savedCount(c.db, userId)) >= BLUENA_LIMITS.savedMax) throw new CoreError('SAVED_LIMIT', 'The shelf holds the most it can');
  if (await bagFull(c, userId)) throw new CoreError('BAG_FULL', 'The bag is full');
}
async function itemOf(c: BluenaCtx, userId: string, collectId: string): Promise<BluenaItemDto> {
  const it = (await collectedItems(c, userId, BLUENA_LIMITS.savedMax)).find((i) => i.id === collectId);
  if (!it) throw new CoreError('INTERNAL', 'Kept item cannot be shown');
  return it;
}

/**
 * POST /v1/me/collects {messageId}: keep what a friend sent (a picture or a work card). A COPY under 'collected', idempotent (the second press changes nothing),
 * respects the room (8888 kept; an unpaid bag). The copy remembers its message: when the SENDER unsends it, the copy goes too (policy A, `deleteCopiesOfMessage`).
 */
export async function collectFromMessage(c: BluenaCtx, userId: string, messageId: string, key?: string): Promise<CollectResult> {
  const [m] = await c.db.select().from(messages).where(eq(messages.id, messageId)).limit(1);
  if (!m) throw notFound('Message not found');
  await accessThread(c.db, userId, m.threadId); // a member of that chat (not blocked), else the same 404
  if (m.deletedAt) throw notFound('Message not found');
  if (!m.senderId || m.senderId === userId) throw new CoreError('BAD_REQUEST', 'Only what a friend sent can be kept from a chat');
  const [again] = await c.db.select().from(collects).where(and(eq(collects.userId, userId), eq(collects.sourceMessageId, m.id))).limit(1);
  if (again) return { item: await itemOf(c, userId, again.id), already: true };
  let spec: { workId: string | null; mediaId: string | null; kind: 'art' | 'song' | 'voice' | 'image'; title: string; planet: string | null };
  if (m.kind === 'image' && m.mediaId) {
    const [md] = await c.db.select().from(media).where(and(eq(media.id, m.mediaId), eq(media.state, 'ready'))).limit(1);
    if (!md) throw new CoreError('BAD_REQUEST', 'The file is not available');
    spec = { workId: null, mediaId: md.id, kind: 'image', title: (m.text ?? '').slice(0, 40), planet: null };
  } else if (m.kind === 'work' && m.workId) {
    const [w] = await c.db.select().from(works).where(and(eq(works.id, m.workId), isNull(works.deletedAt))).limit(1);
    if (!w || !RELEASED.includes(w.kind as WorkKind)) throw new CoreError('BAD_REQUEST', 'The work is not available');
    const [same] = await c.db.select().from(collects).where(and(eq(collects.userId, userId), eq(collects.workId, w.id))).limit(1);
    if (same) return { item: await itemOf(c, userId, same.id), already: true }; // kept earlier from a planet: that copy stays its own
    spec = { workId: w.id, mediaId: null, kind: w.kind as 'art' | 'song' | 'voice', title: w.title, planet: planetOfKind[w.kind as WorkKind] };
  } else throw new CoreError('BAD_REQUEST', 'This message has nothing to keep');
  await assertRoom(c, userId);
  const id = uuidv7(c.clock().getTime());
  const [row] = await c.db.insert(collects).values({ id, userId, sourceMessageId: m.id, authorId: m.senderId, collectedAt: c.clock(), createKey: key ?? null, test: m.test, ...spec }).onConflictDoNothing().returning();
  const got = row ?? (await c.db.select().from(collects).where(and(eq(collects.userId, userId), eq(collects.sourceMessageId, m.id))).limit(1))[0];
  return { item: await itemOf(c, userId, got.id), already: !row };
}

/** POST /v1/me/collects {workId}: keep a friend's public work (not your own; not one for sale: that is a purchase) */
export async function collectWork(c: BluenaCtx, userId: string, workId: string, key?: string): Promise<CollectResult> {
  const [w] = await c.db.select().from(works).where(and(eq(works.id, workId), isNull(works.deletedAt))).limit(1);
  if (!w || !RELEASED.includes(w.kind as WorkKind) || !w.postedAt || w.takenBackAt || w.checkState === 'held') throw notFound('Work not found');
  if (w.ownerId === userId) throw new CoreError('OWN_WORK', 'This is your own work');
  const { owner, relation } = await loadOwner({ db: c.db, mediaBase: c.mediaBase, clock: c.clock }, userId, w.ownerId);
  assertMayEnter({ db: c.db, mediaBase: c.mediaBase, clock: c.clock }, owner, relation);
  const [same] = await c.db.select().from(collects).where(and(eq(collects.userId, userId), eq(collects.workId, w.id))).limit(1);
  if (same) return { item: await itemOf(c, userId, same.id), already: true };
  if (w.priceYen > 0) throw new CoreError('FOR_SALE', 'This work is for sale');
  await assertRoom(c, userId);
  const id = uuidv7(c.clock().getTime());
  const [row] = await c.db.insert(collects).values({ id, userId, workId: w.id, authorId: w.ownerId, kind: w.kind, title: w.title, planet: planetOfKind[w.kind as WorkKind], collectedAt: c.clock(), createKey: key ?? null, test: w.test }).onConflictDoNothing().returning();
  const got = row ?? (await c.db.select().from(collects).where(and(eq(collects.userId, userId), eq(collects.workId, w.id))).limit(1))[0];
  return { item: await itemOf(c, userId, got.id), already: !row };
}

/**
 * POLICY A (owner, 12/22): the sender unsends a message -> every copy derived from it goes, for every participant. Called by `deleteMessage` inside its transaction.
 * Their folder entries go with them (ON DELETE CASCADE) and the touched folders get a new version, so another device sees 「さいしんにしてね」.
 */
export async function deleteCopiesOfMessage(db: Db, messageId: string): Promise<number> {
  const gone = await db.select({ id: collects.id }).from(collects).where(eq(collects.sourceMessageId, messageId));
  if (!gone.length) return 0;
  const ids = gone.map((g) => g.id);
  const touched = await db.selectDistinct({ f: collectFolderItems.folderId }).from(collectFolderItems).where(inArray(collectFolderItems.collectId, ids));
  if (touched.length) await db.update(collectFolders).set({ version: sql`${collectFolders.version} + 1` }).where(inArray(collectFolders.id, touched.map((t) => t.f)));
  await db.delete(collects).where(inArray(collects.id, ids));
  return ids.length;
}

// ---- folders ----------------------------------------------------------------------------------------------------------------------

/** If-Match: absent = no check; present and different = 409 STALE_VERSION */
export function checkVersion(have: number, ifMatch: number | null): void {
  if (ifMatch !== null && ifMatch !== have) throw new CoreError('STALE_VERSION', 'Out of date: reload and try again');
}
async function bumpList(db: Db, userId: string, test: boolean): Promise<number> {
  const [r] = await db.insert(collectLists).values({ userId, version: 2, test }).onConflictDoUpdate({ target: collectLists.userId, set: { version: sql`${collectLists.version} + 1` } }).returning();
  return r.version;
}
async function ownFolder(db: Db, userId: string, id: string) {
  const [f] = await db.select().from(collectFolders).where(and(eq(collectFolders.id, id), eq(collectFolders.userId, userId))).for('update').limit(1);
  return f;
}
const dto = (f: typeof collectFolders.$inferSelect, items: string[] = []): BluenaFolderDto => ({ id: f.id, title: f.title, position: f.position, version: f.version, items });

/** POST /v1/me/collect-folders: a new folder lands right above the fixed rows (the bottom side of the user's rows), like the lab. `key` = Idempotency-Key. */
export async function createFolder(c: BluenaCtx, userId: string, title: string, key: string | undefined, ifMatch: number | null, test: boolean): Promise<{ folder: BluenaFolderDto; listVersion: number; created: boolean }> {
  return c.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    if (key) {
      const [dup] = await x.select().from(collectFolders).where(and(eq(collectFolders.userId, userId), eq(collectFolders.createKey, key))).limit(1);
      if (dup) return { folder: dto(dup), listVersion: await listVersion(x, userId), created: false };
    }
    await x.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'bluena:' + userId}))`);
    checkVersion(await listVersion(x, userId), ifMatch);
    const [cnt] = await x.select({ n: sql<number>`count(*)::int`, lo: sql<number | null>`min(${collectFolders.position})` }).from(collectFolders).where(eq(collectFolders.userId, userId));
    if ((cnt?.n ?? 0) >= BLUENA_LIMITS.folderMax) throw new CoreError('FOLDER_LIMIT', 'There are the most folders there can be');
    const now = c.clock();
    const [f] = await x.insert(collectFolders).values({ id: uuidv7(now.getTime()), userId, title, position: (cnt?.lo ?? 1) - 1, createKey: key ?? null, test, createdAt: now, updatedAt: now }).returning();
    return { folder: dto(f), listVersion: await bumpList(x, userId, test), created: true };
  });
}

export async function renameFolder(c: BluenaCtx, userId: string, id: string, title: string, ifMatch: number | null): Promise<BluenaFolderDto> {
  return c.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const f = await ownFolder(x, userId, id);
    if (!f) throw notFound('Folder not found');
    checkVersion(f.version, ifMatch);
    const [n] = await x.update(collectFolders).set({ title, version: f.version + 1, updatedAt: c.clock() }).where(eq(collectFolders.id, id)).returning();
    return dto(n, await folderItemIds(x, id));
  });
}

async function folderItemIds(db: Db, folderId: string): Promise<string[]> {
  return (await db.select().from(collectFolderItems).where(eq(collectFolderItems.folderId, folderId)).orderBy(asc(collectFolderItems.position), asc(collectFolderItems.id))).map((i) => (i.workId ?? i.collectId) as string);
}

/** DELETE /v1/me/collect-folders/:id: an EMPTY folder only (409 NOT_EMPTY); a folder that is already gone is fine */
export async function deleteFolder(c: BluenaCtx, userId: string, id: string, ifMatch: number | null, test: boolean): Promise<void> {
  await c.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const f = await ownFolder(x, userId, id);
    if (!f) return;
    checkVersion(f.version, ifMatch);
    const [n] = await x.select({ n: sql<number>`count(*)::int` }).from(collectFolderItems).where(eq(collectFolderItems.folderId, id));
    if ((n?.n ?? 0) > 0) throw new CoreError('NOT_EMPTY', 'Empty the folder first');
    await x.delete(collectFolders).where(eq(collectFolders.id, id));
    await bumpList(x, userId, test);
  });
}

/** PUT /v1/me/collect-folders/order {ids}: the folders in the order the member wants (bottom first); must be exactly their folders */
export async function reorderFolders(c: BluenaCtx, userId: string, ids: string[], ifMatch: number | null, test: boolean): Promise<{ listVersion: number }> {
  return c.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    await x.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'bluena:' + userId}))`);
    checkVersion(await listVersion(x, userId), ifMatch);
    const have = await x.select({ id: collectFolders.id }).from(collectFolders).where(eq(collectFolders.userId, userId));
    if (new Set(ids).size !== ids.length || ids.length !== have.length || !have.every((h) => ids.includes(h.id))) throw new CoreError('STALE_VERSION', 'The folders changed: reload and try again');
    for (let i = 0; i < ids.length; i++) await x.update(collectFolders).set({ position: i }).where(eq(collectFolders.id, ids[i]));
    return { listVersion: await bumpList(x, userId, test) };
  });
}

/** which kind of thing an id is for this member: their own live work, or one of their collects (never somebody else's) */
async function resolveItem(db: Db, userId: string, itemId: string): Promise<{ workId: string | null; collectId: string | null }> {
  const [w] = await db.select({ id: works.id }).from(works).where(and(eq(works.id, itemId), eq(works.ownerId, userId), isNull(works.deletedAt))).limit(1);
  if (w) return { workId: w.id, collectId: null };
  const [k] = await db.select({ id: collects.id }).from(collects).where(and(eq(collects.id, itemId), eq(collects.userId, userId))).limit(1);
  if (k) return { workId: null, collectId: k.id };
  throw notFound('Item not found');
}

/**
 * POST /v1/me/collect-folders/:id/items {itemId, at?}: COPY an item into a user folder (any content into any folder; no kind or planet check). A new entry goes to the
 * FRONT unless `at` says otherwise. Already in the folder = 200 `already` (a retry never duplicates). 409 FOLDER_FULL at 8888.
 */
export async function addToFolder(c: BluenaCtx, userId: string, folderId: string, itemId: string, at: number | undefined, ifMatch: number | null): Promise<{ folder: BluenaFolderDto; already: boolean }> {
  return c.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const f = await ownFolder(x, userId, folderId);
    if (!f) throw notFound('Folder not found');
    checkVersion(f.version, ifMatch);
    const ref = await resolveItem(x, userId, itemId);
    const cur = await x.select().from(collectFolderItems).where(eq(collectFolderItems.folderId, folderId)).orderBy(asc(collectFolderItems.position), asc(collectFolderItems.id));
    if (cur.some((i) => (i.workId ?? i.collectId) === itemId)) return { folder: dto(f, cur.map((i) => (i.workId ?? i.collectId) as string)), already: true };
    if (cur.length >= BLUENA_LIMITS.folderItemsMax) throw new CoreError('FOLDER_FULL', 'This folder is full');
    const now = c.clock();
    const idx = Math.max(0, Math.min(at ?? 0, cur.length));
    const test = f.test;
    if (idx === 0) {
      await x.insert(collectFolderItems).values({ id: uuidv7(now.getTime()), folderId, position: (cur[0]?.position ?? 1) - 1, addedAt: now, test, ...ref });
    } else {
      const ids = cur.map((i) => i.id);
      const newId = uuidv7(now.getTime());
      for (let i = 0; i < cur.length; i++) await x.update(collectFolderItems).set({ position: i < idx ? i : i + 1 }).where(eq(collectFolderItems.id, cur[i].id));
      void ids;
      await x.insert(collectFolderItems).values({ id: newId, folderId, position: idx, addedAt: now, test, ...ref });
    }
    const [n] = await x.update(collectFolders).set({ version: f.version + 1, updatedAt: now }).where(eq(collectFolders.id, folderId)).returning();
    return { folder: dto(n, await folderItemIds(x, folderId)), already: false };
  });
}

/** DELETE /v1/me/collect-folders/:id/items/:itemId: take the REFERENCE out (the work stays kept and stays in other folders); gone already = fine */
export async function removeFromFolder(c: BluenaCtx, userId: string, folderId: string, itemId: string, ifMatch: number | null): Promise<BluenaFolderDto> {
  return c.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const f = await ownFolder(x, userId, folderId);
    if (!f) throw notFound('Folder not found');
    checkVersion(f.version, ifMatch);
    const gone = await x.delete(collectFolderItems).where(and(eq(collectFolderItems.folderId, folderId), sql`(${collectFolderItems.workId} = ${itemId}::uuid OR ${collectFolderItems.collectId} = ${itemId}::uuid)`)).returning({ id: collectFolderItems.id });
    if (!gone.length) return dto(f, await folderItemIds(x, folderId));
    const [n] = await x.update(collectFolders).set({ version: f.version + 1, updatedAt: c.clock() }).where(eq(collectFolders.id, folderId)).returning();
    return dto(n, await folderItemIds(x, folderId));
  });
}

/** PUT /v1/me/collect-folders/:id/items/order {ids}: the entries in the member's order; must be exactly the entries now in the folder */
export async function reorderFolderItems(c: BluenaCtx, userId: string, folderId: string, ids: string[], ifMatch: number | null): Promise<BluenaFolderDto> {
  return c.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const f = await ownFolder(x, userId, folderId);
    if (!f) throw notFound('Folder not found');
    checkVersion(f.version, ifMatch);
    const cur = await x.select().from(collectFolderItems).where(eq(collectFolderItems.folderId, folderId));
    const key = (i: (typeof cur)[number]) => (i.workId ?? i.collectId) as string;
    if (new Set(ids).size !== ids.length || ids.length !== cur.length || !cur.every((i) => ids.includes(key(i)))) throw new CoreError('STALE_VERSION', 'The folder changed: reload and try again');
    for (const i of cur) await x.update(collectFolderItems).set({ position: ids.indexOf(key(i)) }).where(eq(collectFolderItems.id, i.id));
    const [n] = await x.update(collectFolders).set({ version: f.version + 1, updatedAt: c.clock() }).where(eq(collectFolders.id, folderId)).returning();
    return dto(n, await folderItemIds(x, folderId));
  });
}

/**
 * "Delete me" for Bluena (CORE-DESIGN §7 step 3): the member's folders, entries and kept copies go, and so does every copy others kept of what THEY made or sent
 * (their works are deleted by the account flow; their pictures vanish from collectors' shelves). Returns what was removed. The account flow calls it; nothing schedules it yet.
 */
export async function deleteUserBluena(db: Db, userId: string): Promise<{ folders: number; collects: number }> {
  return db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const fs = await x.delete(collectFolders).where(eq(collectFolders.userId, userId)).returning({ id: collectFolders.id }); // entries cascade
    await x.delete(collectLists).where(eq(collectLists.userId, userId));
    const cs = await x.delete(collects).where(sql`${collects.userId} = ${userId}::uuid OR ${collects.authorId} = ${userId}::uuid`).returning({ id: collects.id });
    return { folders: fs.length, collects: cs.length };
  });
}
