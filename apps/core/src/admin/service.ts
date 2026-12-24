import { randomUUID } from 'node:crypto';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { invites } from '../db/schema';
import type { Db } from '../db/db';
import { users, works } from '../db/schema';
import { reports } from '../db/schema-chat';
import { adminAudit } from '../db/schema-account';
import { accounts, ledgerEntries, ledgerTxs, manaCharges, manaHolds, manaLots } from '../db/schema-money';
import { expiryTotals } from '../money/expiry';
import { manaHistoryPage, balancesOf, totalOf } from '../money/mana';
import { spendableOf } from '../money/lots';
import { heldTotal } from '../money/wallet';
import { rows, uid } from '../chat/sql';
import { deleteCopiesOfMessage } from '../bluena/service';
import { CoreError, notFound } from '../errors';
import { messages } from '../db/schema-chat';
import { revokeAllSessions } from '../account/sessions';
import { mintInvites } from '../auth/invites';

const JST_MS = 9 * 3_600_000;
/** the start (UTC instant) of "today" in Japan, the owner's day */
export const startOfJstDay = (now: Date): Date => new Date(Math.floor((now.getTime() + JST_MS) / 86_400_000) * 86_400_000 - JST_MS);

/** counts only: no names, no e-mail, no ids */
export async function stats(db: Db, now: Date) {
  const today = startOfJstDay(now).toISOString();
  const nowIso = now.toISOString();
  const [r] = await rows<Record<string, string>>(
    db,
    sql`SELECT
      (SELECT count(*) FROM users WHERE status = 'active' AND kind <> 'npc')::text AS members,
      (SELECT count(*) FROM users WHERE status = 'active' AND kind <> 'npc' AND created_at >= ${today}::timestamptz)::text AS signed_up_today,
      (SELECT count(*) FROM users WHERE status = 'suspended')::text AS suspended,
      (SELECT count(*) FROM users WHERE status = 'deleted' AND purged_at IS NULL)::text AS deletion_pending,
      (SELECT count(*) FROM invites WHERE used_at IS NULL AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ${nowIso}::timestamptz))::text AS invites_open,
      (SELECT count(*) FROM invites WHERE used_at IS NOT NULL)::text AS invites_used,
      (SELECT count(*) FROM reports WHERE state = 'open')::text AS reports_open,
      (SELECT count(*) FROM email_recoveries WHERE state = 'verified')::text AS recoveries_waiting`,
  );
  const n = (k: string) => Number(r?.[k] ?? 0);
  const mana = await manaStats(db, now);
  return { mana, members: n('members'), signedUpToday: n('signed_up_today'), suspended: n('suspended'), deletionPending: n('deletion_pending'), invitesOpen: n('invites_open'), invitesUsed: n('invites_used'), reportsOpen: n('reports_open'), recoveriesWaiting: n('recoveries_waiting') };
}

/** mana totals for the operator: sums only, no member, no e-mail */
export async function manaStats(db: Db, now: Date) {
  const bySource = await rows<{ reason: string; n: string }>(
    db,
    sql`SELECT t.reason, sum(e.delta)::text AS n FROM ledger_entries e JOIN accounts a ON a.id = e.account_id JOIN ledger_txs t ON t.id = e.tx_id
        WHERE a.user_id IS NOT NULL AND a.type IN ('mana_monthly','mana_gem','mana_gift','mana_operator') AND t.reason IN ('invite_gift','operator_grant','gem_purchase','monthly_grant','test_grant','order_refund') GROUP BY t.reason`,
  );
  const issued: Record<string, number> = { invite_gift: 0, operator_grant: 0, gem_purchase: 0, monthly_grant: 0 };
  for (const r of bySource) if (r.reason in issued) issued[r.reason] = Number(r.n);
  const [sink] = await rows<{ spent: string; expired: string }>(
    db,
    sql`SELECT coalesce(sum(e.delta) FILTER (WHERE t.reason NOT IN ('expire','expiry_reset')), 0)::text AS spent, coalesce(sum(e.delta) FILTER (WHERE t.reason IN ('expire','expiry_reset')), 0)::text AS expired
        FROM ledger_entries e JOIN accounts a ON a.id = e.account_id JOIN ledger_txs t ON t.id = e.tx_id WHERE a.type = 'platform_mana_sink'`,
  );
  const [absorbed] = await db.select({ micro: sql<string>`coalesce(sum(${manaCharges.absorbedMicroYen}), 0)::text` }).from(manaCharges);
  const [held] = await db.select({ b: accounts.balance }).from(accounts).where(sql`${accounts.type} = 'platform_mana_hold'`).limit(1);
  const ex = await expiryTotals(db, now);
  return {
    /** tenths of mana put into members' hands, by source */
    issuedTenths: { invite: issued.invite_gift, operator: issued.operator_grant, purchase: issued.gem_purchase, monthly: issued.monthly_grant },
    spentTenths: Number(sink?.spent ?? 0),
    expiredTenths: ex.expiredTenths,
    expiringIn30dTenths: ex.expiringIn30dTenths,
    heldTenths: held?.b ?? 0,
    absorbedYen: Math.round(Number(absorbed?.micro ?? 0) / 10_000) / 100,
  };
}

/** one member's mana for the operator: balances (by bucket), what is held, the lots with their dates, every ledger row and every charge. Read-only. */
export async function memberMana(db: Db, userId: string, now: Date, o: { limit: number; offset: number }) {
  const [u] = await db.select({ id: users.id, name: users.displayName, status: users.status }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw notFound('Account not found');
  const [bal, held, spendable, lots, hist, charges, holds] = await Promise.all([
    balancesOf(db, userId), heldTotal(db, userId), spendableOf(db, userId, now),
    db.select().from(manaLots).where(eq(manaLots.userId, userId)).orderBy(desc(manaLots.issuedAt)),
    manaHistoryPage(db, userId, { limit: o.limit, offset: o.offset, operator: true }),
    db.select().from(manaCharges).where(eq(manaCharges.userId, userId)).orderBy(desc(manaCharges.createdAt)).limit(200),
    db.select({ n: sql<number>`count(*)::int` }).from(manaHolds).where(sql`${manaHolds.userId} = ${userId} AND ${manaHolds.state} = 'held'`),
  ]);
  return {
    userId, displayName: u.name, status: u.status,
    balances: { operator: bal.operator, monthly: bal.monthly, gift: bal.gift, gem: bal.gem, total: totalOf(bal), spendable, held, openHolds: holds[0]?.n ?? 0 },
    lots: lots.map((l) => ({ id: l.id, bucket: l.bucket, kind: l.kind, source: l.source, issuedAt: l.issuedAt.toISOString(), expiresAt: l.expiresAt.toISOString(), amountTenths: l.amountTenths, remainingTenths: l.remainingTenths, expiredTenths: l.expiredTenths, note: l.note, expired: l.expiresAt <= now })),
    rows: hist.items.map((h) => ({ at: h.at.toISOString(), reason: h.reason, purpose: h.purpose ?? null, deltaTenths: h.delta, balanceAfterTenths: h.balanceAfter, returnedTenths: h.returned ?? 0, capped: !!h.capped, buckets: h.buckets ?? {}, note: h.note ?? null, txId: h.txId })),
    total: hist.total, hasMore: hist.hasMore,
    charges: charges.map((c) => ({ at: c.createdAt.toISOString(), purpose: c.purpose, costYen: c.costMicroYen / 1e6, feeBps: c.feeBps, marginBps: c.marginBps, uncappedTenths: c.uncappedTenths, chargedTenths: c.chargedTenths, capped: c.capped, absorbedYen: c.absorbedMicroYen / 1e6 })),
  };
}

// --- invites ----------------------------------------------------------------------------------------------------------------------
export type InviteStatus = 'open' | 'used' | 'expired' | 'revoked';
export const inviteStatus = (i: { usedAt: Date | null; revokedAt: Date | null; expiresAt: Date | null }, now: Date): InviteStatus =>
  i.usedAt ? 'used' : i.revokedAt ? 'revoked' : i.expiresAt && i.expiresAt <= now ? 'expired' : 'open';

/** status only: never a code, and not who used it */
export async function listInvites(db: Db, now: Date, o: { state?: InviteStatus; limit: number }) {
  const rs = await db.select().from(invites).orderBy(desc(invites.createdAt)).limit(1000);
  return rs
    .map((i) => ({ id: i.id, status: inviteStatus(i, now), note: i.note, manaTenths: i.manaTenths, funding: i.funding, createdAt: i.createdAt.toISOString(), expiresAt: i.expiresAt?.toISOString() ?? null, usedAt: i.usedAt?.toISOString() ?? null }))
    .filter((i) => !o.state || i.status === o.state)
    .slice(0, o.limit);
}

/** operator-issued FUNDED invites (stage 6A): each carries `manaTenths` into the new member's gift bucket when claimed (0 = a plain invite). Codes are returned once. */
export async function createInvites(db: Db, o: { pepper: string; count: number; days?: number; note?: string; now: Date; test: boolean; manaTenths?: number; mintedBy?: string }): Promise<string[]> {
  return mintInvites(db, { pepper: o.pepper, count: o.count, now: o.now, expiresInDays: o.days, note: o.note, test: o.test, manaTenths: o.manaTenths ?? 0, funding: 'operator', mintedBy: o.mintedBy ?? 'admin-api' });
}

export async function revokeInvite(db: Db, id: string, now: Date): Promise<void> {
  const [i] = await db.select().from(invites).where(eq(invites.id, id)).limit(1);
  if (!i) throw notFound('Invite not found');
  if (i.usedAt) throw new CoreError('STATE_CONFLICT', 'That invite was already used');
  await db.update(invites).set({ revokedAt: i.revokedAt ?? now, expiresAt: now }).where(and(eq(invites.id, id), isNull(invites.usedAt)));
}

// --- reports ----------------------------------------------------------------------------------------------------------------------
/** the open reports with what the admin needs to judge them. The reporter is NOT in this list, on purpose. */
export async function listReports(db: Db, o: { state: string; limit: number }) {
  const where = o.state === 'all' ? sql`TRUE` : sql`r.state = ${o.state}`;
  const rs = await rows<{
    id: string; reason: string; detail: string | null; state: string; created_at: string | Date; target_user_id: string | null; message_id: string | null; work_id: string | null;
    u_name: string | null; u_status: string | null; m_text: string | null; m_kind: string | null; m_deleted: Date | null; w_title: string | null; w_kind: string | null; w_check: string | null; w_deleted: Date | null; n_target: string;
  }>(
    db,
    sql`SELECT r.id, r.reason, r.detail, r.state, r.created_at, r.target_user_id, r.message_id, r.work_id,
        u.display_name AS u_name, u.status AS u_status, m.text AS m_text, m.kind AS m_kind, m.deleted_at AS m_deleted,
        w.title AS w_title, w.kind AS w_kind, w.check_state AS w_check, w.deleted_at AS w_deleted,
        (SELECT count(*) FROM reports x WHERE x.target_user_id IS NOT DISTINCT FROM r.target_user_id AND r.target_user_id IS NOT NULL)::text AS n_target
      FROM reports r LEFT JOIN users u ON u.id = r.target_user_id LEFT JOIN messages m ON m.id = r.message_id LEFT JOIN works w ON w.id = r.work_id
      WHERE ${where} ORDER BY r.created_at DESC LIMIT ${o.limit}`,
  );
  return rs.map((r) => ({
    id: r.id,
    kind: r.work_id ? 'work' : r.message_id ? 'message' : 'user',
    reason: r.reason,
    detail: r.detail,
    state: r.state,
    createdAt: new Date(r.created_at).toISOString(),
    target: r.target_user_id ? { userId: r.target_user_id, displayName: r.u_name, status: r.u_status } : null,
    message: r.message_id ? { id: r.message_id, kind: r.m_kind, text: r.m_text ? r.m_text.slice(0, 300) : null, hidden: r.m_deleted != null } : null,
    work: r.work_id ? { id: r.work_id, kind: r.w_kind, title: r.w_title, hidden: r.w_check === 'held' || r.w_deleted != null } : null,
    reportsAboutThisPerson: Number(r.n_target),
  }));
}

export async function setReportState(db: Db, id: string, state: 'reviewed' | 'actioned' | 'dismissed', now: Date): Promise<void> {
  const r = await db.update(reports).set({ state, resolvedAt: now }).where(eq(reports.id, id)).returning({ id: reports.id });
  if (!r.length) throw notFound('Report not found');
}

/** hides a chat message for everybody: the same tombstone the sender's own unsend makes (UNSEND.md), copies others kept go, chats refresh */
export async function hideMessage(db: Db, id: string, now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const [m] = await x.select().from(messages).where(eq(messages.id, id)).limit(1);
    if (!m) throw notFound('Message not found');
    await x.update(messages).set({ deletedAt: m.deletedAt ?? now, text: null, mediaId: null, workId: null, seconds: null, meta: {} }).where(eq(messages.id, id));
    await deleteCopiesOfMessage(x, id);
    await x.execute(sql`UPDATE thread_members SET rev = nextval('chat_rev_seq') WHERE thread_id = ${uid(m.threadId)} AND left_at IS NULL`);
  });
}

/** hides / shows a work for everybody but its owner's own list: check_state 'held' is the existing "held" state (a held work answers 404 to others) */
export async function holdWork(db: Db, id: string, hold: boolean): Promise<void> {
  const r = await db.update(works).set({ checkState: hold ? 'held' : 'unchecked' }).where(and(eq(works.id, id), isNull(works.deletedAt))).returning({ id: works.id });
  if (!r.length) throw notFound('Work not found');
}

// --- accounts ---------------------------------------------------------------------------------------------------------------------
export async function setSuspended(db: Db, id: string, suspend: boolean, now: Date): Promise<void> {
  const [u] = await db.select({ status: users.status }).from(users).where(eq(users.id, id)).limit(1);
  if (!u) throw notFound('Account not found');
  if (u.status === 'deleted') throw new CoreError('STATE_CONFLICT', 'That account was deleted');
  if (suspend) {
    await db.update(users).set({ status: 'suspended', suspendedAt: now, updatedAt: now }).where(eq(users.id, id));
    await revokeAllSessions(db, id, now);
  } else {
    await db.update(users).set({ status: 'active', suspendedAt: null, updatedAt: now }).where(and(eq(users.id, id), eq(users.status, 'suspended')));
  }
}

export async function recentAudit(db: Db, limit: number) {
  const rs = await db.select().from(adminAudit).where(sql`${adminAudit.action} <> 'auth_failed'`).orderBy(desc(adminAudit.at)).limit(limit);
  return rs.map((a) => ({ id: a.id, at: a.at.toISOString(), action: a.action, targetType: a.targetType, targetId: a.targetId, detail: a.detail }));
}
