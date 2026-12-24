import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { CoreError } from '../errors';
import { requireViewer } from './guard';
import { createMemberInvite, inviteLink, listMemberInvites, revokeMemberInvite } from './invites';

/**
 * Member-issued invite links (INVITE_MEMBER_ENABLED, OFF by default; with it off these routes do not exist = 404).
 *   POST /v1/me/invites               makes ONE plain link (no mana), only when none is open and the member's quota is not spent -> 201 {id, link, expiresAt}
 *   GET  /v1/me/invites               {items:[{id,state,createdAt,expiresAt,usedAt,link?}], remaining, canMake}  (the link only while it is open, only to its owner)
 *   POST /v1/me/invites/:id/revoke    an unused link stops working
 */
export function registerMemberInviteRoutes(app: FastifyInstance, d: { cfg: Pick<CoreConfig, 'INVITE_MEMBER_ENABLED' | 'INVITE_MEMBER_MAX' | 'INVITE_LINK_BASE' | 'INVITE_LINK_DAYS' | 'AUTH_PEPPER' | 'AUTH_SIGNUP_ENABLED' | 'CORE_ENV'>; db: Db; clock: () => Date; authed: (req: FastifyRequest) => Promise<void> }): void {
  if (!d.cfg.INVITE_MEMBER_ENABLED || !d.cfg.AUTH_PEPPER) return;
  const pepper = d.cfg.AUTH_PEPPER;
  const pre = { preHandler: d.authed };
  const me = (req: FastifyRequest) => { const v = requireViewer(req); return { id: v.id, test: v.row.test }; };
  const open = () => { if (!d.cfg.AUTH_SIGNUP_ENABLED) throw new CoreError('FEATURE_DISABLED', 'Sign-up is closed'); };
  const dto = (items: Awaited<ReturnType<typeof listMemberInvites>>['items']) => items.map(({ code, ...i }) => ({ ...i, ...(code ? { link: inviteLink(d.cfg.INVITE_LINK_BASE, code) } : {}) }));

  app.post('/v1/me/invites', pre, async (req, reply) => {
    open();
    const v = me(req);
    const r = await createMemberInvite(d.db, { pepper, inviterId: v.id, now: d.clock(), days: d.cfg.INVITE_LINK_DAYS, max: d.cfg.INVITE_MEMBER_MAX, test: v.test });
    return reply.status(201).send({ id: r.id, link: inviteLink(d.cfg.INVITE_LINK_BASE, r.code), expiresAt: r.expiresAt.toISOString() });
  });
  app.get('/v1/me/invites', pre, async (req) => {
    const l = await listMemberInvites(d.db, { pepper, inviterId: me(req).id, now: d.clock(), max: d.cfg.INVITE_MEMBER_MAX });
    return { items: dto(l.items), remaining: l.remaining, canMake: l.canMake && d.cfg.AUTH_SIGNUP_ENABLED };
  });
  app.post('/v1/me/invites/:id/revoke', pre, async (req) => {
    const { id } = z.object({ id: z.guid().transform((s) => s.toLowerCase()) }).parse(req.params);
    await revokeMemberInvite(d.db, { inviterId: me(req).id, id, now: d.clock() });
    return { ok: true };
  });
}
