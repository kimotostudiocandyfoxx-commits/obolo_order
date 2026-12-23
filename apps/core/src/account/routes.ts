import type { FastifyInstance, FastifyRequest } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { emailHint } from './emailHint';
import { allow, badCode, bearerOf, consumeCode, issueCode, requireFresh, type AccountDeps } from './codes';
import { closeAccount, deleteMyFigure, purgeUser } from './delete';
import { createWorkReport, WorkReportBody } from './reports';
import { listSessions, revokeAllSessions, revokeSessionById } from './sessions';
import { requireViewer } from '../auth/guard';
import { emailChangeMail, reauthMail } from '../auth/mail';
import { hmac, normalizeEmail, sessionHash } from '../auth/native';
import { authIdentities, sessions } from '../db/schema';
import { CoreError, notFound } from '../errors';
import type { MediaBackend } from '../media/backend';
import { recordEvent } from '../obs/events';

export interface AccountRouteDeps extends AccountDeps {
  backend: MediaBackend;
  authed: (req: FastifyRequest) => Promise<void>;
}

const EmailBody = z.object({ email: z.string().max(320) }).strict();
const EmailCodeBody = z.object({ email: z.string().max(320), code: z.string().max(12) }).strict();
const NewEmailBody = z.object({ newEmail: z.string().max(320) }).strict();
const NewEmailCodeBody = z.object({ newEmail: z.string().max(320), code: z.string().max(12) }).strict();
const DeleteBody = z.object({ confirm: z.literal(true) }).strict();

/**
 * Stage 5C member routes: my account, sessions, re-confirmation, change of login address, delete figure, delete account, report a work.
 * Re-confirmation and the address change need the e-mail login (AUTH_NATIVE_ENABLED); everything else works for any logged-in member.
 */
export function registerAccountRoutes(app: FastifyInstance, d: AccountRouteDeps): void {
  const pre = { preHandler: d.authed };
  const native = () => {
    if (!d.cfg.AUTH_NATIVE_ENABLED) throw new CoreError('FEATURE_DISABLED', 'Sign-in is not open yet');
  };
  const purgeDeps = { db: d.db, backend: d.backend, clock: d.clock };
  const sendMail = (m: Parameters<AccountDeps['mail']['send']>[0]) => void d.mail.send(m).catch((e) => d.onMailError?.(e));

  // --- my account ---------------------------------------------------------------------------------------------------------------
  app.get('/v1/me/account', pre, async (req) => {
    const me = requireViewer(req).row;
    const [ident] = await d.db.select({ hint: authIdentities.emailHint }).from(authIdentities).where(and(eq(authIdentities.userId, me.id), eq(authIdentities.kind, 'email'))).limit(1);
    return { emailHint: ident?.hint ?? null, createdAt: me.createdAt.toISOString(), hasFigure: !!(me.figureKey || me.head3d), canConfirm: d.cfg.AUTH_NATIVE_ENABLED };
  });

  // --- sessions -----------------------------------------------------------------------------------------------------------------
  app.get('/v1/me/sessions', pre, async (req) => ({ items: await listSessions(d.db, requireViewer(req).id, d.clock(), bearerOf(req)) }));
  app.delete('/v1/me/sessions/:id', pre, async (req, reply) => {
    const { id } = z.object({ id: z.string().regex(/^[0-9a-f]{16}$/) }).parse(req.params);
    if (!(await revokeSessionById(d.db, requireViewer(req).id, id, d.clock()))) throw notFound('Session not found');
    return reply.status(204).send();
  });
  app.post('/v1/me/sessions/revoke-others', pre, async (req) => ({ revoked: await revokeAllSessions(d.db, requireViewer(req).id, d.clock(), bearerOf(req)) }));
  app.post('/v1/me/logout-all', pre, async (req) => ({ revoked: await revokeAllSessions(d.db, requireViewer(req).id, d.clock()) }));

  // --- re-confirm: the member types their own address, gets a code, and is "fresh" for 10 minutes ---------------------------------
  // The same answer whether or not the typed address is theirs (nothing to probe). The address is never stored: only compared by hash.
  app.post('/v1/me/reauth/request', pre, async (req) => {
    native();
    const me = requireViewer(req).row;
    const b = EmailBody.safeParse(req.body);
    const email = b.success ? normalizeEmail(b.data.email) : null;
    if (!email) throw new CoreError('BAD_REQUEST', 'Invalid e-mail address', undefined, { field: 'email', reason: 'invalid' });
    await allow(d, 'account.reauth_req', me.id, me.test, 5);
    const eh = hmac(d, 'email', email);
    const [own] = await d.db.select({ id: authIdentities.id }).from(authIdentities).where(and(eq(authIdentities.userId, me.id), eq(authIdentities.kind, 'email'), eq(authIdentities.identifierHash, eh))).limit(1);
    if (own) {
      const code = await issueCode(d, { userId: me.id, purpose: 'reauth', targetHash: eh, targetHint: null, test: me.test });
      sendMail(reauthMail(email, code, Math.round(d.cfg.AUTH_CODE_TTL_SECONDS / 60)));
    }
    return { ok: true };
  });
  app.post('/v1/me/reauth/verify', pre, async (req) => {
    native();
    const me = requireViewer(req).row;
    const b = EmailCodeBody.safeParse(req.body);
    const email = b.success ? normalizeEmail(b.data.email) : null;
    const token = bearerOf(req);
    if (!b.success || !email || !token) throw badCode();
    await allow(d, 'account.reauth_try', me.id, me.test, 20);
    if (!(await consumeCode(d, { userId: me.id, purpose: 'reauth', targetHash: hmac(d, 'email', email), code: b.data.code }))) throw badCode();
    await d.db.update(sessions).set({ reauthAt: d.clock() }).where(and(eq(sessions.tokenHash, sessionHash(token)), eq(sessions.userId, me.id)));
    return { ok: true, validForSeconds: 600 };
  });

  // --- change the login address (code goes to the NEW address) ----------------------------------------------------------------------
  app.post('/v1/me/email/change/request', pre, async (req) => {
    native();
    const me = requireViewer(req).row;
    const b = NewEmailBody.safeParse(req.body);
    const email = b.success ? normalizeEmail(b.data.newEmail) : null;
    if (!email) throw new CoreError('BAD_REQUEST', 'Invalid e-mail address', undefined, { field: 'email', reason: 'invalid' });
    await requireFresh(d, req, me.id);
    await allow(d, 'account.email_req', me.id, me.test, 5);
    const nh = hmac(d, 'email', email);
    const [taken] = await d.db.select({ id: authIdentities.id }).from(authIdentities).where(and(eq(authIdentities.kind, 'email'), eq(authIdentities.identifierHash, nh))).limit(1);
    // an address that already has an account gets no mail and the same answer (no probing of who is a member)
    if (!taken) {
      const code = await issueCode(d, { userId: me.id, purpose: 'email_change', targetHash: nh, targetHint: emailHint(email), test: me.test });
      sendMail(emailChangeMail(email, code, Math.round(d.cfg.AUTH_CODE_TTL_SECONDS / 60)));
    }
    return { ok: true };
  });
  app.post('/v1/me/email/change/verify', pre, async (req) => {
    native();
    const me = requireViewer(req).row;
    const b = NewEmailCodeBody.safeParse(req.body);
    const email = b.success ? normalizeEmail(b.data.newEmail) : null;
    if (!b.success || !email) throw badCode();
    await requireFresh(d, req, me.id);
    await allow(d, 'account.email_try', me.id, me.test, 20);
    const nh = hmac(d, 'email', email);
    if (!(await consumeCode(d, { userId: me.id, purpose: 'email_change', targetHash: nh, code: b.data.code }))) throw badCode();
    const now = d.clock();
    try {
      await d.db.transaction(async (tx) => {
        const r = await tx.update(authIdentities).set({ identifierHash: nh, emailHint: emailHint(email) }).where(and(eq(authIdentities.userId, me.id), eq(authIdentities.kind, 'email'))).returning({ id: authIdentities.id });
        if (!r.length) throw new CoreError('NOT_FOUND', 'No e-mail login on this account');
      });
    } catch (e) {
      if (e instanceof CoreError) throw e;
      throw new CoreError('STATE_CONFLICT', 'That address cannot be used', undefined, { field: 'email', reason: 'taken' });
    }
    // the other devices ask for the new address next time; this one stays
    const revoked = await revokeAllSessions(d.db, me.id, now, bearerOf(req));
    await recordEvent(d.db, { actorId: me.id, type: 'account.email_changed', data: { t: now.getTime() }, test: me.test });
    return { ok: true, emailHint: emailHint(email), otherSessionsEnded: revoked };
  });

  // --- delete only the generated figure and 3D head (the account stays) --------------------------------------------------------------
  app.post('/v1/me/figure/delete', pre, async (req) => {
    const me = requireViewer(req).row;
    z.object({}).strict().parse(req.body ?? {});
    return { ok: true, ...(await deleteMyFigure(purgeDeps, me.id)) };
  });

  // --- delete the account (needs a login or an address re-confirmation within 10 minutes) -------------------------------------------
  app.post('/v1/me/delete', pre, async (req) => {
    const me = requireViewer(req).row;
    DeleteBody.parse(req.body);
    await requireFresh(d, req, me.id);
    await allow(d, 'account.delete_try', me.id, me.test, 5);
    await closeAccount(d, me.id, 'self');
    // the purge runs now; if a file could not be removed the sweep (admin job) finishes it and `purged` is false
    const purged = await purgeUser(purgeDeps, me.id).catch(() => false);
    return { ok: true, purged };
  });

  // --- report a work (messages and people: POST /v1/reports) ------------------------------------------------------------------------
  app.post('/v1/reports/work', pre, async (req, reply) => {
    const b = WorkReportBody.parse(req.body);
    return reply.status(201).send(await createWorkReport({ db: d.db, clock: d.clock, mediaBase: d.cfg.MEDIA_PUBLIC_BASE }, requireViewer(req).row, b));
  });
}
