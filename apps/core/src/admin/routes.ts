import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { closeAccount, purgePending, purgeUser, type PurgeDeps } from '../account/delete';
import { hmac, normalizeEmail } from '../auth/native';
import { inviteLink } from '../auth/invites';
import { authIdentities, users } from '../db/schema';
import { CoreError, notFound } from '../errors';
import type { MediaBackend } from '../media/backend';
import { adminGate, audit, type AdminDeps } from './guard';
import { grantMana } from '../money/mana';
import { sweepAll } from '../money/expiry';
import { decideRecovery, listRecoveries } from './recovery';
import { createInvites, holdWork, memberMana, hideMessage, listInvites, listReports, recentAudit, revokeInvite, setReportState, setSuspended, stats, type InviteStatus } from './service';

const Id = z.guid().transform((s) => s.toLowerCase());
const Limit = z.coerce.number().int().min(1).max(200).default(50);

/**
 * /v1/admin/*: the owner's small control panel. Protected ONLY by the admin token (header x-admin-token, Secret Manager obolo-core-admin-token);
 * without ADMIN_TOKEN every route here is a 404. It shows counts, statuses and reported content; never an e-mail address, a login code or an invite code
 * after it was minted, and never who reported. Every action writes an audit row. The Cloud Run job (mintCli) still works as before and is not needed for these.
 */
export function registerAdminRoutes(app: FastifyInstance, d: AdminDeps & { backend: MediaBackend }): void {
  const gate = async (req: import('fastify').FastifyRequest) => adminGate(d, req);
  const purgeDeps: PurgeDeps = { db: d.db, backend: d.backend, clock: d.clock };
  const test = d.cfg.CORE_ENV === 'test';

  app.get('/v1/admin/stats', async (req) => {
    await gate(req);
    return stats(d.db, d.clock());
  });
  app.get('/v1/admin/audit', async (req) => {
    await gate(req);
    return { items: await recentAudit(d.db, Limit.parse((req.query as { limit?: string }).limit)) };
  });

  // invites: mint (codes shown ONCE, here), list (status only), revoke
  app.post('/v1/admin/invites', async (req, reply) => {
    const { ipHash } = await gate(req);
    if (!d.cfg.AUTH_PEPPER) throw new CoreError('FEATURE_DISABLED', 'Invites need the login secret');
    const b = z.object({ count: z.number().int().min(1).max(100), days: z.number().int().min(1).max(365).optional(), note: z.string().trim().max(200).optional(), /** whole mana (steps of 0.1) each invite carries; default INVITE_GIFT_MANA (88); 0 = a plain invite */ mana: z.number().min(0).max(10_000).multipleOf(0.1).optional() }).strict().parse(req.body);
    const manaTenths = Math.round((b.mana ?? d.cfg.INVITE_GIFT_MANA) * 10);
    const days = b.days ?? d.cfg.INVITE_LINK_DAYS;
    const codes = await createInvites(d.db, { pepper: d.cfg.AUTH_PEPPER, count: b.count, days, note: b.note, now: d.clock(), test, manaTenths });
    await audit(d, ipHash, 'invites.mint', undefined, { count: b.count, days, manaTenths });
    // `links` = ready to paste (one per line); `codes` stay for the old code-based sign-up. Shown ONCE: only their HMAC is kept.
    return reply.status(201).send({ codes, links: codes.map((c) => inviteLink(d.cfg.INVITE_LINK_BASE, c)) });
  });
  app.get('/v1/admin/invites', async (req) => {
    await gate(req);
    const q = z.object({ state: z.enum(['open', 'used', 'expired', 'revoked']).optional(), limit: Limit.optional() }).parse(req.query);
    return { items: await listInvites(d.db, d.clock(), { state: q.state as InviteStatus | undefined, limit: q.limit ?? 50 }) };
  });
  app.post('/v1/admin/invites/:id/revoke', async (req) => {
    const { ipHash } = await gate(req);
    const { id } = z.object({ id: Id }).parse(req.params);
    await revokeInvite(d.db, id, d.clock());
    await audit(d, ipHash, 'invites.revoke', { type: 'invite', id });
    return { ok: true };
  });

  // free mana from the operator (compensation, a thank-you): the `operator` bucket, one grant per Idempotency-Key (stage 6A)
  app.post('/v1/admin/mana/grant', async (req, reply) => {
    const { ipHash } = await gate(req);
    const key = z.string().min(8).max(100).regex(/^[A-Za-z0-9:_.-]+$/).parse(req.headers['idempotency-key']);
    const b = z.object({ userId: Id, mana: z.number().min(0.1).max(1000).multipleOf(0.1), /** required: it shows in the operator's ledger view (never to the member) */ note: z.string().trim().min(1).max(200) }).strict().parse(req.body);
    const [u] = await d.db.select({ id: users.id }).from(users).where(eq(users.id, b.userId)).limit(1);
    if (!u) throw notFound('Member not found');
    const tenths = Math.round(b.mana * 10);
    await grantMana(d.db, { test, now: d.clock(), monthlyBuysWorks: true, expiryMonths: d.cfg.EXPIRY_MONTHS }, { userId: b.userId, bucket: 'operator', tenths, reason: 'operator_grant', key: `admin-grant:${key}`, refType: 'admin', refId: key, meta: { note: b.note } });
    await audit(d, ipHash, 'mana.grant', { type: 'user', id: b.userId }, { tenths, note: b.note });
    return reply.status(201).send({ ok: true, tenths });
  });

  // one member's mana (read-only; every look is an audit row): balances by bucket, held, lots with dates, ledger rows, charges
  app.get('/v1/admin/accounts/:id/mana', async (req) => {
    const { ipHash } = await gate(req);
    const { id } = z.object({ id: Id }).parse(req.params);
    const q = z.object({ limit: Limit.optional(), offset: z.coerce.number().int().min(0).max(100_000).default(0) }).parse(req.query);
    const r = await memberMana(d.db, id, d.clock(), { limit: q.limit ?? 100, offset: q.offset });
    await audit(d, ipHash, 'mana.view', { type: 'user', id }, { rows: r.rows.length, offset: q.offset });
    return r;
  });
  // the expiry sweep, by hand: mana past its date is taken out of the balances (idempotent; nothing schedules it yet)
  app.post('/v1/admin/mana/sweep', async (req) => {
    const { ipHash } = await gate(req);
    const r = await sweepAll(d.db, { test, now: d.clock(), monthlyBuysWorks: true, expiryMonths: d.cfg.EXPIRY_MONTHS }, 500);
    await audit(d, ipHash, 'mana.sweep', undefined, r);
    return r;
  });

  // reports
  app.get('/v1/admin/reports', async (req) => {
    await gate(req);
    const q = z.object({ state: z.enum(['open', 'reviewed', 'actioned', 'dismissed', 'all']).default('open'), limit: Limit.optional() }).parse(req.query);
    return { items: await listReports(d.db, { state: q.state, limit: q.limit ?? 50 }) };
  });
  app.post('/v1/admin/reports/:id', async (req) => {
    const { ipHash } = await gate(req);
    const { id } = z.object({ id: Id }).parse(req.params);
    const b = z.object({ state: z.enum(['reviewed', 'actioned', 'dismissed']) }).strict().parse(req.body);
    await setReportState(d.db, id, b.state, d.clock());
    await audit(d, ipHash, 'reports.mark', { type: 'report', id }, { state: b.state });
    return { ok: true };
  });
  app.post('/v1/admin/messages/:id/hide', async (req) => {
    const { ipHash } = await gate(req);
    const { id } = z.object({ id: Id }).parse(req.params);
    await hideMessage(d.db, id, d.clock());
    await audit(d, ipHash, 'messages.hide', { type: 'message', id });
    return { ok: true };
  });
  for (const hold of [true, false]) {
    app.post(`/v1/admin/works/:id/${hold ? 'hide' : 'unhide'}`, async (req) => {
      const { ipHash } = await gate(req);
      const { id } = z.object({ id: Id }).parse(req.params);
      await holdWork(d.db, id, hold);
      await audit(d, ipHash, hold ? 'works.hide' : 'works.unhide', { type: 'work', id });
      return { ok: true };
    });
  }

  // accounts: find by e-mail (the admin types the address the member told them), suspend / restore, delete
  app.post('/v1/admin/accounts/lookup', async (req) => {
    const { ipHash } = await gate(req);
    const b = z.object({ email: z.string().max(320) }).strict().parse(req.body);
    const email = normalizeEmail(b.email);
    if (!email) throw new CoreError('BAD_REQUEST', 'Invalid e-mail address');
    const [r] = await d.db.select({ id: users.id, name: users.displayName, status: users.status, createdAt: users.createdAt, hint: authIdentities.emailHint }).from(authIdentities).innerJoin(users, eq(users.id, authIdentities.userId)).where(and(eq(authIdentities.kind, 'email'), eq(authIdentities.identifierHash, hmac(d, 'email', email)))).limit(1);
    await audit(d, ipHash, 'accounts.lookup', r ? { type: 'user', id: r.id } : undefined, { found: !!r });
    if (!r) throw notFound('Account not found');
    return { id: r.id, displayName: r.name, status: r.status, createdAt: r.createdAt.toISOString(), emailHint: r.hint };
  });
  for (const suspend of [true, false]) {
    app.post(`/v1/admin/accounts/:id/${suspend ? 'suspend' : 'unsuspend'}`, async (req) => {
      const { ipHash } = await gate(req);
      const { id } = z.object({ id: Id }).parse(req.params);
      const b = z.object({ note: z.string().trim().max(200).optional() }).strict().parse(req.body ?? {});
      await setSuspended(d.db, id, suspend, d.clock());
      await audit(d, ipHash, suspend ? 'accounts.suspend' : 'accounts.unsuspend', { type: 'user', id }, { note: b.note ?? null });
      return { ok: true };
    });
  }
  app.post('/v1/admin/accounts/:id/delete', async (req) => {
    const { ipHash } = await gate(req);
    const { id } = z.object({ id: Id }).parse(req.params);
    const [u] = await d.db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1);
    if (!u) throw notFound('Account not found');
    await closeAccount(d, id, 'admin');
    const purged = await purgeUser(purgeDeps, id).catch(() => false);
    await audit(d, ipHash, 'accounts.delete', { type: 'user', id }, { purged });
    return { ok: true, purged };
  });
  app.post('/v1/admin/purge', async (req) => {
    const { ipHash } = await gate(req);
    const r = await purgePending(purgeDeps);
    await audit(d, ipHash, 'accounts.purge_sweep', undefined, r);
    return r;
  });

  // lost e-mail recovery
  app.get('/v1/admin/recoveries', async (req) => {
    await gate(req);
    const q = z.object({ state: z.enum(['verified', 'all']).default('verified') }).parse(req.query);
    return { items: await listRecoveries(d.db, q.state) };
  });
  for (const approve of [true, false]) {
    app.post(`/v1/admin/recoveries/:id/${approve ? 'approve' : 'reject'}`, async (req) => {
      const { ipHash } = await gate(req);
      const { id } = z.object({ id: Id }).parse(req.params);
      const r = await decideRecovery(d.db, id, approve, d.clock());
      await audit(d, ipHash, approve ? 'recoveries.approve' : 'recoveries.reject', { type: 'user', id: r.userId });
      return { ok: true };
    });
  }
}
