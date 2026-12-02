import { Body, Controller, Headers, HttpCode, Inject, Ip, Post, Req } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import type { Request } from 'express';
import { z } from 'zod';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { invites, users, wallets } from '../db/schema';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { assertAdmin } from './admin.guard';

const Body_ = z.object({
  /** the inviter's name as the invitations carry it (invites.inviter_name) */
  name: z.string().trim().min(1).max(40),
  /** their picture: a path on the web app (WEB_ORIGIN), e.g. /testers/kimoto-inviter.webp */
  picture: z.string().regex(/^\/[\w./-]+\.(webp|png|jpg)$/),
});

/**
 * Client 2026-12-02 (「テスターを紹介したダチが存在しないから、ダチとのチャット画面にならない」): an invitation issued by the
 * operators carries the inviter's NAME only (POST /admin/invites, issue-invite.yml: 「木元 駿之介」) — no account behind it,
 * so day 2's dachi talk had nobody to open. POST /admin/stand-in-inviter makes (once) a stand-in account with that name
 * and the picture as its look, and points every invitation under that name with no inviter account — and the members
 * who accepted them — at it; their 〔ダチ〕 then works as with a real inviter (befriendInviter, GET /me/inviter).
 * The stand-in never logs in (its e-mail is on .invalid). Admin token only; run by .github/workflows/stand-in-inviter.yml.
 */
@Controller('admin')
export class AdminStandInInviterController {
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Inject(CONFIG) private readonly cfg: AppConfig,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  @Post('stand-in-inviter')
  @HttpCode(200)
  async make(@Headers('x-admin-token') token: string | undefined, @Ip() ip: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `admin:${ip}`, 30, 600);
    assertAdmin(this.cfg, token);
    const b = parseBody(Body_, body);
    const email = `stand-in-${createHash('sha256').update(b.name).digest('hex').slice(0, 12)}@obolo.invalid`;
    let [u] = await this.db.write.select().from(users).where(eq(users.email, email));
    if (!u) {
      [u] = await this.db.write
        .insert(users)
        .values({ email, handle: `order_${randomBytes(3).toString('hex')}`, displayName: b.name, locale: 'ja', journeyDay: 12, onboardingJson: { 'stand-in': 'inviter' } })
        .returning();
      await this.db.write.insert(wallets).values({ userId: u.id }).onConflictDoNothing();
    }
    // the picture as the look (and its standing picture: the plaza shows it full length)
    const web = (this.cfg.WEB_ORIGIN ?? 'https://www.obolo.life').replace(/\/$/, '');
    const r = await fetch(`${web}${b.picture}`);
    if (!r.ok) return { ok: false, error: `picture ${r.status}` };
    const mime = b.picture.endsWith('.png') ? 'image/png' : b.picture.endsWith('.jpg') ? 'image/jpeg' : 'image/webp';
    const m = await this.media.storeImage(u.id, 'avatar', mime, Buffer.from(await r.arrayBuffer()), `${req.protocol}://${req.get('host')}`);
    const j = { ...((u.onboardingJson ?? {}) as Record<string, string>), 'look.standee': m.url, 'look.standee.of': m.url, 'look.icon': m.url };
    await this.db.write.update(users).set({ avatarUrl: m.url, onboardingJson: j, updatedAt: new Date() }).where(eq(users.id, u.id));
    const inv = await this.db.write
      .update(invites)
      .set({ inviterUserId: u.id })
      .where(and(eq(invites.inviterName, b.name), isNull(invites.inviterUserId)))
      .returning({ id: invites.id });
    const members = await this.db.write
      .update(users)
      .set({ invitedByUserId: u.id })
      .where(and(eq(users.invitedByName, b.name), isNull(users.invitedByUserId)))
      .returning({ id: users.id });
    return { ok: true, id: u.id, picture: m.url, invites: inv.length, members: members.length };
  }
}
