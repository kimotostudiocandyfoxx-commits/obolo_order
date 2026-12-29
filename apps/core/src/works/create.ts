import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { cleanVoiceText, DEFAULT_VOICE_GENRE, voiceTextOf, isPlanetOpen, kindRules, kindsOfPlanet, MY_PLAZA_CAP, planetOfKind, type MediaKind, type PlanetId, type SaturnGenreId, type WorkCreateBody, type WorkKind } from '@obolo/core-types';
import type { z } from 'zod';
import { media, works, workVersions } from '../db/schema';
import { CoreError } from '../errors';
import { uuidv7 } from '../ids';
import type { MoneyConfig } from '../money/context';
import type { Q } from '../money/ledger';
import { assertMayMake } from '../money/storage';

type WorkRow = typeof works.$inferSelect;
type CreateBody = z.infer<typeof WorkCreateBody>;

/** which file kind each work kind takes as its main file (only the released kinds; the others are paused, DECISIONS #4) */
const MAIN_MEDIA: Partial<Record<WorkKind, { kind: MediaKind; role: string }>> = { art: { kind: 'image', role: 'main' }, song: { kind: 'audio', role: 'audio' }, voice: { kind: 'audio', role: 'audio' } };

/** a kind of a FLAGGED planet (voice -> Saturn) is open only while the server has switched that planet on (`open` = openPlanetsOf(cfg)) */
function assertReleased(kind: WorkKind, open: readonly PlanetId[] = []): void {
  if (!isPlanetOpen(planetOfKind[kind], open) || !MAIN_MEDIA[kind]) throw new CoreError('PLANET_NOT_OPEN', 'This kind of work is not open yet');
}

/**
 * The safety check of a new work (tags/safety, CORE-DESIGN §2). M2 has no checker yet: every work passes (`ok`). The seam is here so that a
 * later checker (moderation) can mark a work `held` without changing the callers.
 */
export const checkNewWork = (_w: { title: string; tags: string[]; kind?: WorkKind; genre?: SaturnGenreId | null; transcript?: string | null }): 'ok' | 'held' => 'ok';
// MODERATION GAP (voice, Saturn Phase 1): there is no speech-to-text, so the audio itself is never machine-checked (`transcript` is always absent, like song lyrics today:
// only the title and tags are seen). The safety net is the human one: report (-> the voice is held back from the Saturn feed while a report is open, saturn/feed.ts),
// block, admin review, and the genre rule text for ぐち. A transcript-based check plugs in here (return 'held') without changing any caller.

/**
 * The extra rules of a voice (kindRules.voice, SATURN-DESIGN D19): at most 60 s, at most 2 MB, one of the accepted audio types, read from the probed file (the core never converts).
 * A file that is too long is refused here, so the same upload can still be used for a song.
 */
function assertVoiceFits(main: { bytes: number; mime: string; meta: unknown }): number {
  const r = kindRules.voice!;
  const sec = (main.meta as { seconds?: unknown }).seconds;
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) throw new CoreError('BAD_MEDIA_PRESET', 'seconds: the length of the voice is unknown', undefined, { field: 'seconds', reason: 'unknown' });
  if (sec > r.maxSeconds!) throw new CoreError('BAD_MEDIA_PRESET', `seconds: a voice is at most ${r.maxSeconds} seconds`, undefined, { field: 'seconds', reason: 'voice_too_long' });
  if (main.bytes > r.maxBytes!) throw new CoreError('FILE_TOO_LARGE', 'A voice file is at most 2 MB', undefined, { field: 'bytes', reason: 'voice_too_large' });
  if (!r.mimes!.includes(main.mime)) throw new CoreError('BAD_MEDIA_PRESET', `mime: a voice must be ${r.mimes!.join(' or ')}`, undefined, { field: 'mime', reason: 'voice_mime' });
  return sec;
}

async function readyMedia(q: Q, ownerId: string, id: string, kind: MediaKind) {
  const [m] = await q.select().from(media).where(and(eq(media.id, id), eq(media.ownerId, ownerId))).limit(1);
  if (!m || m.state !== 'ready' || m.kind !== kind) throw new CoreError('BAD_REQUEST', 'A finished upload of the right kind is needed');
  return m;
}

/**
 * POST /v1/works: ONE row per work (DECISIONS #1). The planet is not stored: it comes from the kind (art -> Jupiter, song -> Mercury). The work
 * is private (Bluena) until it is posted; `post: true` posts it in the same call. `createKey` (Idempotency-Key) makes a retry return the same work.
 */
export async function createWork(q: Q, m: MoneyConfig, o: { ownerId: string; body: CreateBody; createKey?: string; now: Date; open?: readonly PlanetId[] }): Promise<{ work: WorkRow; created: boolean }> {
  const b = o.body;
  assertReleased(b.kind, o.open);
  if (b.genre && b.kind !== 'voice') throw new CoreError('BAD_REQUEST', 'Only a voice has a genre', undefined, { field: 'genre', reason: 'voice_only' });
  if (b.text !== undefined && b.kind !== 'voice') throw new CoreError('BAD_REQUEST', 'Only a voice has a text', undefined, { field: 'text', reason: 'voice_only' });
  const genre: SaturnGenreId | null = b.kind === 'voice' ? (b.genre ?? DEFAULT_VOICE_GENRE) : null;
  return q.transaction(async (tx) => {
    if (o.createKey) {
      const [dup] = await tx.select().from(works).where(and(eq(works.ownerId, o.ownerId), eq(works.createKey, o.createKey))).limit(1);
      if (dup) {
        if (dup.title !== b.title || dup.kind !== b.kind) throw new CoreError('IDEMPOTENCY_CONFLICT', 'This idempotency key was used for a different work');
        return { work: dup, created: false };
      }
    }
    await assertMayMake(tx, m, o.ownerId, o.now);
    const spec = MAIN_MEDIA[b.kind]!;
    const main = await readyMedia(tx, o.ownerId, b.mediaId, spec.kind);
    const cover = b.coverMediaId ? await readyMedia(tx, o.ownerId, b.coverMediaId, 'image') : null;
    const voiceSec = b.kind === 'voice' ? assertVoiceFits(main) : 0;
    const sec = b.kind === 'voice' ? voiceSec : b.payload.sec ?? (typeof (main.meta as { seconds?: unknown }).seconds === 'number' ? ((main.meta as { seconds: number }).seconds) : 0);
    const payload = b.kind === 'voice' ? { sec, text: voiceTextOf(cleanVoiceText(b.text), genre!) } : b.kind === 'song' ? { sec, hl: b.payload.hl ?? { start: 0, len: Math.max(1, Math.min(12, Math.floor(sec) || 12)) }, ...(b.payload.lyrics ? { lyrics: b.payload.lyrics } : {}) } : {};
    const id = uuidv7(o.now.getTime());
    const check = checkNewWork({ title: b.title, tags: b.tags, kind: b.kind, genre });
    const [work] = await tx
      .insert(works)
      .values({
        id, ownerId: o.ownerId, kind: b.kind, title: b.title, coverMediaId: cover?.id ?? null, currentVersion: 1, tags: b.tags, categoryId: b.categoryId ?? null, genre,
        checkState: check, test: m.test, createdAt: o.now, createKey: o.createKey ?? null,
      })
      .onConflictDoNothing()
      .returning();
    if (!work) {
      // the same createKey won a race in another request
      const [dup] = await tx.select().from(works).where(and(eq(works.ownerId, o.ownerId), eq(works.createKey, o.createKey ?? ''))).limit(1);
      if (!dup) throw new Error('work vanished');
      return { work: dup, created: false };
    }
    await tx.insert(workVersions).values({
      workId: id, version: 1, test: m.test, createdAt: o.now,
      mediaRefs: [{ role: spec.role, mediaId: main.id }, ...(cover ? [{ role: 'cover', mediaId: cover.id }] : [])],
      payload, origin: b.makingJobId ? { makingJobId: b.makingJobId } : {},
    });
    if (b.post) return { work: await postWork(tx, { ownerId: o.ownerId, workId: id, price: b.price, now: o.now, open: o.open }), created: true };
    return { work, created: true };
  });
}

async function ownedWorkForUpdate(q: Q, ownerId: string, workId: string): Promise<WorkRow> {
  const [w] = await q.select().from(works).where(and(eq(works.id, workId), eq(works.ownerId, ownerId), isNull(works.deletedAt))).for('update').limit(1);
  if (!w) throw new CoreError('NOT_FOUND', 'Work not found');
  return w;
}

/**
 * POST /v1/works/:id/post ("星へ飛ばす"): sets `posted_at` ONCE. No planet parameter. A work that was posted before (still flying, past its 88 hours,
 * or taken back) can never be posted again (DECISIONS #2, #9): the author makes a new work. The price (0 or 8) is set here and can only become
 * free later. A My-○○ whose inside is already full of pinned works (88) cannot take another (`PLAZA_FULL`): otherwise the oldest unpinned one
 * leaves the My-○○'s view and stays in Bluena (read side).
 */
export async function postWork(q: Q, o: { ownerId: string; workId: string; price: 0 | 8; now: Date; open?: readonly PlanetId[] }): Promise<WorkRow> {
  return q.transaction(async (tx) => {
    const w = await ownedWorkForUpdate(tx, o.ownerId, o.workId);
    const kind = w.kind as WorkKind;
    assertReleased(kind, o.open);
    if (w.postedAt) throw new CoreError('ALREADY_POSTED', 'This work was already posted and cannot be posted again');
    if (w.checkState === 'held') throw new CoreError('BAD_REQUEST', 'This work is held by the check');
    const planet = planetOfKind[kind];
    const [pinned] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(works)
      .where(and(eq(works.ownerId, o.ownerId), sql`${works.kind} in (${sql.join(kindsOfPlanet(planet).map((k) => sql`${k}`), sql`, `)})`, isNotNull(works.postedAt), isNull(works.takenBackAt), isNull(works.deletedAt), eq(works.pinned, true)));
    if ((pinned?.n ?? 0) >= MY_PLAZA_CAP) throw new CoreError('PLAZA_FULL', 'This place is full of pinned works');
    const [posted] = await tx.update(works).set({ postedAt: o.now, priceYen: o.price }).where(eq(works.id, w.id)).returning();
    return posted;
  });
}

/**
 * PATCH /v1/works/:id/genre: the author of a VOICE changes its genre (a wrong pick is fixable; the voice is not re-posted and keeps its place and its 88 h, SATURN-GENRES §5-6).
 * Someone else's work, a deleted one or a work that is not a voice is a plain 404 / 400.
 */
export async function setWorkGenre(q: Q, o: { ownerId: string; workId: string; genre: SaturnGenreId; open?: readonly PlanetId[] }): Promise<WorkRow> {
  return q.transaction(async (tx) => {
    const w = await ownedWorkForUpdate(tx, o.ownerId, o.workId);
    if (w.kind !== 'voice') throw new CoreError('BAD_REQUEST', 'Only a voice has a genre', undefined, { field: 'genre', reason: 'voice_only' });
    assertReleased('voice', o.open);
    const [r] = await tx.update(works).set({ genre: o.genre }).where(eq(works.id, w.id)).returning();
    return r;
  });
}

/** POST /v1/works/:id/unpost ("月へもどす"): hides it from the My-○○. `posted_at` stays, so it can never be flown again. Doing it twice is fine. */
export async function unpostWork(q: Q, o: { ownerId: string; workId: string; now: Date }): Promise<WorkRow> {
  return q.transaction(async (tx) => {
    const w = await ownedWorkForUpdate(tx, o.ownerId, o.workId);
    if (!w.postedAt) throw new CoreError('STATE_CONFLICT', 'This work was never posted');
    if (w.takenBackAt) return w;
    const [r] = await tx.update(works).set({ takenBackAt: o.now }).where(eq(works.id, w.id)).returning();
    return r;
  });
}

export type MyWorksState = 'private' | 'posted' | 'back' | 'all';
/** the author's own works (Bluena): private = never posted; posted = posted and not taken back; back = taken back */
export async function listOwnWorks(q: Q, o: { ownerId: string; state: MyWorksState; offset: number; limit: number }): Promise<WorkRow[]> {
  const base = [eq(works.ownerId, o.ownerId), isNull(works.deletedAt)];
  const f = o.state === 'private' ? [isNull(works.postedAt)] : o.state === 'posted' ? [isNotNull(works.postedAt), isNull(works.takenBackAt)] : o.state === 'back' ? [isNotNull(works.takenBackAt)] : [];
  return q.select().from(works).where(and(...base, ...f)).orderBy(desc(works.createdAt), desc(works.id)).limit(o.limit).offset(o.offset);
}

/**
 * DELETE /v1/works/:id (the author deletes one of their works): the row is soft-deleted (`deleted_at`), so it leaves the planet, the My-○○ rings, the Bluena
 * 'made' row and every collector's folders at read time (COLLECT-FOLDERS §4). The files of the work stop counting as stored bytes (media state `deleted`) unless
 * another live work or a chat message still points at them. Doing it twice is fine (`deleted: false` the second time). Someone else's work is a plain 404.
 */
export async function deleteOwnWork(q: Q, o: { ownerId: string; workId: string; now: Date }): Promise<{ deleted: boolean }> {
  return q.transaction(async (tx) => {
    const [w] = await tx.select().from(works).where(and(eq(works.id, o.workId), eq(works.ownerId, o.ownerId))).for('update').limit(1);
    if (!w) throw new CoreError('NOT_FOUND', 'Work not found');
    if (w.deletedAt) return { deleted: false };
    await tx.update(works).set({ deletedAt: o.now, pinned: false }).where(eq(works.id, w.id));
    const vs = await tx.select().from(workVersions).where(eq(workVersions.workId, w.id));
    const ids = new Set<string>();
    for (const v of vs) for (const r of v.mediaRefs) ids.add(r.mediaId);
    if (w.coverMediaId) ids.add(w.coverMediaId);
    for (const id of ids) {
      const used = await tx.execute(sql`
        SELECT 1 FROM work_versions v JOIN works x ON x.id = v.work_id
         WHERE x.deleted_at IS NULL AND x.id <> ${w.id}::uuid AND (x.cover_media_id = ${id}::uuid OR v.media_refs @> ${JSON.stringify([{ mediaId: id }])}::jsonb)
        UNION ALL SELECT 1 FROM messages WHERE media_id = ${id}::uuid AND deleted_at IS NULL LIMIT 1`);
      if ((used as unknown as { rows: unknown[] }).rows.length === 0) await tx.update(media).set({ state: 'deleted' }).where(and(eq(media.id, id), eq(media.ownerId, o.ownerId)));
    }
    return { deleted: true };
  });
}
