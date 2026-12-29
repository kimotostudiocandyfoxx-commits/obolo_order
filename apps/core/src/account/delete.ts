import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import type { Db } from '../db/db';
import { media, users } from '../db/schema';
import { CoreError } from '../errors';
import { removeFigure } from '../figure/service';
import { removeHead3d } from '../head3d/service';
import type { MediaBackend } from '../media/backend';
import { recordEvent } from '../obs/events';
import { uid } from '../chat/sql';

/**
 * ACCOUNT DELETION (stage 5C). Two steps, both idempotent:
 *  1. closeAccount: status 'deleted' + every session revoked, at once. From here the person cannot log in or be seen.
 *  2. purgeUser: the personal data goes (files in the bucket, profile, works, chat messages authored, friends, collected items, login identity,
 *     sessions, codes). The user ROW stays as an anonymous tombstone (no name, handle, birth, avatar, files): other tables point at it (an invite
 *     that was used, consent records, cost counters, messages' places in a chat), and an empty row identifies nobody.
 * What is kept on purpose (all without a name; listed in the privacy page): consent records (version, time, ticked boxes), figure / head job
 * counters and their yen cost, the mana ledger (accounting), reports that name the person, the used invite row.
 * Policy for chat: messages the person wrote become tombstones for everybody ("deleted"), like an unsend (UNSEND.md). Owner decision D3.
 */
export const DELETED_NAME = '退会したメンバー';

export interface PurgeDeps { db: Db; backend: MediaBackend; clock: () => Date }

/** step 1; returns false when the account was already closed */
export async function closeAccount(d: Pick<PurgeDeps, 'db' | 'clock'>, userId: string, why: 'self' | 'admin'): Promise<boolean> {
  const now = d.clock();
  const closed = await d.db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const r = await t.update(users).set({ status: 'deleted', deletedAt: now, updatedAt: now }).where(and(eq(users.id, userId), ne(users.status, 'deleted'))).returning({ id: users.id, test: users.test });
    if (!r.length) return null;
    await t.execute(sql`UPDATE sessions SET revoked_at = ${now.toISOString()}::timestamptz WHERE user_id = ${uid(userId)} AND revoked_at IS NULL`);
    return r[0];
  });
  if (closed) await recordEvent(d.db, { actorId: null, type: 'account.closed', ref: why, data: { t: now.getTime() }, test: closed.test });
  return !!closed;
}

/** removes the generated figure, its robe variants and the 3D head (files and fields); the consent records stay */
export async function removeFigureAndHead(d: PurgeDeps, userId: string): Promise<void> {
  await removeFigure(d, userId);
  await removeHead3d(d, userId);
  const [u] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  const done = u?.robeFigure?.done ?? {};
  const keys = Object.values(done);
  for (const k of keys) await d.backend.remove(k).catch(() => undefined);
  if (u?.robeFigure) {
    if (keys.length) await d.db.update(media).set({ state: 'deleted' }).where(and(eq(media.ownerId, userId), inArray(media.storageKey, keys)));
    // the money already spent stays counted (it feeds the repaint budget); the variants are gone
    await d.db.update(users).set({ robeFigure: { v: 0, done: {}, yen: u.robeFigure.yen ?? 0 } }).where(eq(users.id, userId));
  }
  await d.db.execute(sql`DELETE FROM head_assets WHERE user_id = ${uid(userId)}`);
}

/** POST /v1/me/figure/delete: the member removes the generated figure and 3D head but keeps the account. Refuses while a job is still running. */
export async function deleteMyFigure(d: PurgeDeps, userId: string): Promise<{ hadFigure: boolean }> {
  const now = d.clock();
  const since = new Date(now.getTime() - 30 * 60_000).toISOString(); // a job older than 30 minutes is dead (crashed): it does not block
  const live = (await d.db.execute(sql`SELECT (EXISTS (SELECT 1 FROM figure_jobs WHERE user_id = ${uid(userId)} AND state = 'generating' AND created_at > ${since}::timestamptz)
      OR EXISTS (SELECT 1 FROM head3d_jobs WHERE user_id = ${uid(userId)} AND state IN ('queued', 'running') AND created_at > ${since}::timestamptz)) AS live`)) as unknown as { rows?: { live: boolean }[] };
  if (live.rows?.[0]?.live) throw new CoreError('STATE_CONFLICT', 'A figure is being made right now', undefined, { field: 'figure', reason: 'job_running' });
  const [before] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  const had = !!(before?.figureKey || before?.head3d || Object.keys(before?.robeFigure?.done ?? {}).length);
  await removeFigureAndHead(d, userId);
  // a face avatar without a figure would show nothing: the member picks again next time they edit the profile (the consent record stays as history)
  await d.db.update(users).set({ ...(before?.avatarKind === 'face' ? { avatarKind: null, avatarId: null, glassesId: null, glassesWear: null, earsId: null, avatarLook: null, avatarRobe: null } : {}), updatedAt: now }).where(eq(users.id, userId));
  await recordEvent(d.db, { actorId: userId, type: 'account.figure_deleted', data: { t: now.getTime() }, test: before?.test ?? false });
  return { hadFigure: had };
}

/** step 2 for one closed account. Returns true when the purge finished (false: a file could not be removed yet; the sweep tries again). */
export async function purgeUser(d: PurgeDeps, userId: string): Promise<boolean> {
  const [u] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u || u.status !== 'deleted') return false;
  const now = d.clock();
  const nowIso = now.toISOString();
  await removeFigureAndHead(d, userId);

  // every file the person ever uploaded (images, voices, models, covers)
  const files = await d.db.select({ id: media.id, key: media.storageKey }).from(media).where(and(eq(media.ownerId, userId), ne(media.state, 'deleted')));
  let failed = 0;
  for (const f of files) {
    try {
      await d.backend.remove(f.key);
      await d.db.update(media).set({ state: 'deleted', meta: {} }).where(eq(media.id, f.id));
    } catch {
      failed++;
    }
  }
  if (failed) return false;

  const U = uid(userId);
  await d.db.transaction(async (tx) => {
    const x = (q: ReturnType<typeof sql>) => (tx as unknown as Db).execute(q);
    // chat: what they wrote becomes a tombstone for everybody; copies others kept of it go (UNSEND policy A); they leave every chat; the others' lists refresh
    await x(sql`DELETE FROM collects WHERE source_message_id IN (SELECT id FROM messages WHERE sender_id = ${U})`);
    await x(sql`UPDATE messages SET deleted_at = coalesce(deleted_at, ${nowIso}::timestamptz), text = NULL, media_id = NULL, work_id = NULL, seconds = NULL, meta = '{}'::jsonb WHERE sender_id = ${U} AND (deleted_at IS NULL OR text IS NOT NULL OR media_id IS NOT NULL OR work_id IS NOT NULL OR meta <> '{}'::jsonb)`);
    await x(sql`UPDATE thread_members SET rev = nextval('chat_rev_seq') WHERE user_id <> ${U} AND thread_id IN (SELECT thread_id FROM thread_members WHERE user_id = ${U})`);
    await x(sql`UPDATE thread_members SET left_at = coalesce(left_at, ${nowIso}::timestamptz), unread_count = 0 WHERE user_id = ${U}`);
    // people
    await x(sql`DELETE FROM friendships WHERE user_id = ${U} OR friend_id = ${U}`);
    await x(sql`DELETE FROM blocks WHERE blocker_id = ${U} OR blocked_id = ${U}`);
    await x(sql`DELETE FROM friend_codes WHERE owner_id = ${U}`);
    // what they made and kept
    await x(sql`UPDATE work_versions SET payload = '{}'::jsonb, media_refs = '[]'::jsonb, origin = '{}'::jsonb WHERE work_id IN (SELECT id FROM works WHERE owner_id = ${U})`);
    await x(sql`DELETE FROM collects WHERE work_id IN (SELECT id FROM works WHERE owner_id = ${U}) OR user_id = ${U}`);
    await x(sql`UPDATE collects SET author_id = NULL WHERE author_id = ${U}`);
    await x(sql`DELETE FROM collect_folder_items WHERE work_id IN (SELECT id FROM works WHERE owner_id = ${U})`);
    await x(sql`DELETE FROM collect_folders WHERE user_id = ${U}`);
    await x(sql`DELETE FROM collect_lists WHERE user_id = ${U}`);
    await x(sql`DELETE FROM saturn_seen WHERE user_id = ${U} OR work_id IN (SELECT id FROM works WHERE owner_id = ${U})`);
    await x(sql`DELETE FROM saturn_oshi_genres WHERE user_id = ${U}`);
    await x(sql`DELETE FROM member_oshi WHERE user_id = ${U} OR oshi_id = ${U}`);
    await x(sql`DELETE FROM placements WHERE user_id = ${U}`);
    await x(sql`DELETE FROM placement_state WHERE user_id = ${U}`);
    await x(sql`UPDATE works SET deleted_at = coalesce(deleted_at, ${nowIso}::timestamptz), title = '', cover_media_id = NULL, tags = '{}'::text[], category_id = NULL, pinned = false WHERE owner_id = ${U}`);
    await x(sql`DELETE FROM plazas WHERE user_id = ${U}`);
    // login: identity (the address hash), the codes sent to that address, sessions, member codes, recovery requests
    await x(sql`DELETE FROM login_codes WHERE email_hash IN (SELECT identifier_hash FROM auth_identities WHERE user_id = ${U} AND kind = 'email')`);
    await x(sql`DELETE FROM auth_identities WHERE user_id = ${U}`);
    await x(sql`DELETE FROM sessions WHERE user_id = ${U}`);
    await x(sql`DELETE FROM account_codes WHERE user_id = ${U}`);
    await x(sql`DELETE FROM email_recoveries WHERE user_id = ${U}`);
    // safety records: the person's own reports lose their link to them (the report stays for the admin)
    await x(sql`UPDATE reports SET reporter_id = NULL WHERE reporter_id = ${U}`);
    await x(sql`DELETE FROM events WHERE actor_id = ${U} AND type NOT LIKE 'account.%'`);
    // the row itself: anonymous
    await x(sql`UPDATE users SET display_name = ${DELETED_NAME}, handle = NULL, handle_changed_at = NULL, birth_year = NULL, birth_month = NULL, friends_only = false, member_color = NULL, robe_style = NULL,
      avatar_kind = NULL, avatar_id = NULL, glasses_id = NULL, glasses_wear = NULL, ears_id = NULL, avatar_look = NULL, avatar_robe = NULL, planet_avatar_kind = NULL, planet_avatar_id = NULL, guardian_consent_at = NULL, profile_completed_at = NULL,
      current_head_version = NULL, last_seen_at = NULL, purged_at = ${nowIso}::timestamptz, updated_at = ${nowIso}::timestamptz WHERE id = ${U}`);
  });
  await recordEvent(d.db, { actorId: null, type: 'account.purged', data: { t: now.getTime() }, test: u.test });
  return true;
}

/** the sweep: every closed account whose purge is not finished (or that got a late file from a job that was running at closing). Returns how many it finished. */
export async function purgePending(d: PurgeDeps, limit = 25): Promise<{ done: number; waiting: number }> {
  const todo = await d.db.select({ id: users.id }).from(users).where(and(eq(users.status, 'deleted'), sql`(${users.purgedAt} IS NULL OR ${users.figureKey} IS NOT NULL OR ${users.head3d} IS NOT NULL)`)).limit(limit);
  let done = 0;
  for (const t of todo) if (await purgeUser(d, t.id).catch(() => false)) done++;
  return { done, waiting: todo.length - done };
}
