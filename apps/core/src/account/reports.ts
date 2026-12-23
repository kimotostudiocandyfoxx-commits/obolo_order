import { sql } from 'drizzle-orm';
import { CHAT_LIMITS, REPORT_REASONS } from '@obolo/core-types';
import { z } from 'zod';
import { blockUser } from '../chat/moderation';
import { rows, uid } from '../chat/sql';
import type { UserRow } from '../auth/users';
import type { Db } from '../db/db';
import { reports } from '../db/schema-chat';
import { CoreError, notFound } from '../errors';
import { uuidv7 } from '../ids';
import { recordEvent } from '../obs/events';

export const WorkReportBody = z
  .object({ workId: z.guid(), reason: z.enum(REPORT_REASONS), detail: z.string().trim().max(CHAT_LIMITS.detailMax).optional(), alsoBlock: z.boolean().optional() })
  .strict();

/**
 * POST /v1/reports/work: report a work the viewer can see (posted, not taken back, not held, not their own). The answer never says who owns it or
 * whether anything was done; the reporter is stored for the daily limit only and is never shown to anybody (not the owner, not the admin list).
 * The same viewer reporting the same work again within a day gets the first report back (no pile-up).
 */
export async function createWorkReport(ctx: { db: Db; clock: () => Date; mediaBase: string }, viewer: UserRow, body: z.infer<typeof WorkReportBody>): Promise<{ id: string; blocked: boolean }> {
  const now = ctx.clock();
  const day = new Date(now.getTime() - 86_400_000).toISOString();
  const [recent] = await rows<{ n: string }>(ctx.db, sql`SELECT count(*)::text AS n FROM reports WHERE reporter_id = ${uid(viewer.id)} AND created_at > ${day}::timestamptz`);
  if (Number(recent?.n ?? 0) >= CHAT_LIMITS.reportsPerDay) throw new CoreError('RATE_LIMITED', `Too many reports: at most ${CHAT_LIMITS.reportsPerDay} per day`);
  const workId = body.workId.toLowerCase();
  const [w] = await rows<{ id: string; owner_id: string }>(
    ctx.db,
    sql`SELECT w.id, w.owner_id FROM works w JOIN users o ON o.id = w.owner_id AND o.status = 'active'
        WHERE w.id = ${uid(workId)} AND w.deleted_at IS NULL AND w.posted_at IS NOT NULL AND w.taken_back_at IS NULL AND w.check_state <> 'held'`,
  );
  if (!w) throw notFound('Work not found');
  if (w.owner_id === viewer.id) throw new CoreError('BAD_REQUEST', 'You cannot report your own work');
  const [dup] = await rows<{ id: string }>(ctx.db, sql`SELECT id FROM reports WHERE reporter_id = ${uid(viewer.id)} AND work_id = ${uid(workId)} AND created_at > ${day}::timestamptz LIMIT 1`);
  let id = dup?.id;
  if (!id) {
    id = uuidv7(now.getTime());
    await ctx.db.insert(reports).values({ id, reporterId: viewer.id, targetUserId: w.owner_id, workId, reason: body.reason, detail: body.detail || null, test: viewer.test, createdAt: now });
    await recordEvent(ctx.db, { actorId: viewer.id, type: 'chat.report', ref: id, data: { reason: body.reason, kind: 'work' }, test: viewer.test });
  }
  let blocked = false;
  if (body.alsoBlock) {
    await blockUser({ db: ctx.db, clock: ctx.clock, mediaBase: ctx.mediaBase }, viewer, w.owner_id);
    blocked = true;
  }
  return { id, blocked };
}
