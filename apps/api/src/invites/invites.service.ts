import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { idempotencyKey } from '@obolo/ledger';
import { cleanReading, hasKanji, validBirthYear, type InviteView, type Locale, type MyInviteView } from '@obolo/shared';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { AuthService } from '../auth/auth.service';
import { AppConfig, CONFIG } from '../config';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { invites, users, wallets } from '../db/schema';
import type { EmailSender } from '../infra/email';
import { EMAIL } from '../infra/tokens';
import { birthYearRequired, toMe } from '../users/users.service';
import { LedgerService } from '../wallet/ledger.service';
import { MediaService } from '../media/media.service';

/** PLACEHOLDER (P-INV-1): how many invitations a member may send per 30 days. */
export const INVITES_PER_MONTH = 100; // client 2026-11-24: no limit on invitations; 100 per 30 days only stops spam

const toView = (i: typeof invites.$inferSelect): InviteView => ({
  code: i.code,
  inviterName: i.inviterName,
  inviterMessage: i.message ?? null,
  status: i.status === 'pending' && i.expiresAt < new Date() ? 'expired' : (i.status as InviteView['status']),
  expiresAt: i.expiresAt.toISOString(),
});

@Injectable()
export class InvitesService {
  private readonly log = new Logger('Invites');
  constructor(
    @Inject(CONFIG) private readonly cfg: AppConfig,
    @Inject(EMAIL) private readonly email: EmailSender,
    private readonly db: Database,
    private readonly ledger: LedgerService,
    private readonly auth: AuthService,
    private readonly media: MediaService,
  ) {}

  async get(code: string): Promise<InviteView> {
    const [i] = await this.db.read.select().from(invites).where(eq(invites.code, code));
    if (!i) throw apiError(HttpStatus.NOT_FOUND, 'INVITE_NOT_FOUND', 'Invitation not found');
    return toView(i);
  }

  async listMine(userId: string): Promise<MyInviteView[]> {
    const rows = await this.db.read
      .select()
      .from(invites)
      .where(eq(invites.inviterUserId, userId))
      .orderBy(desc(invites.createdAt))
      .limit(50);
    return rows.map((r) => ({ ...toView(r), email: r.email, createdAt: r.createdAt.toISOString(), voice: !!r.voiceUrl }));
  }

  /** A member invites someone. */
  async createByMember(userId: string, email: string, message?: string, voice?: { mediaId: string; seconds: number | null }) {
    const [me] = await this.db.write.select().from(users).where(eq(users.id, userId));
    if (!me) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'User not found');
    const since = new Date(Date.now() - 30 * 86400_000);
    const [{ n }] = await this.db.write
      .select({ n: sql<number>`count(*)::int` })
      .from(invites)
      .where(and(eq(invites.inviterUserId, userId), gte(invites.createdAt, since)));
    if (n >= INVITES_PER_MONTH) throw apiError(HttpStatus.TOO_MANY_REQUESTS, 'INVITE_LIMIT', 'Invitation limit reached');
    // the voice note (M-R212): one of your own recordings; it plays in their {inviter} thread on Saturn
    let note: { mediaId: string; url: string; seconds: number | null } | undefined;
    if (voice) {
      const m = await this.media.getOwned(userId, voice.mediaId, 'voice');
      if (!m) throw apiError(HttpStatus.NOT_FOUND, 'MEDIA_NOT_FOUND', 'Recording not found');
      note = { mediaId: m.id, url: m.url, seconds: voice.seconds };
    }
    return this.create(email, me.displayName, me.id, me.locale as Locale, message, note);
  }

  /** Operator-issued invitation (bootstraps the first members). */
  createByAdmin(email: string, inviterName: string, message?: string) {
    return this.create(email, inviterName, null, 'ja', message);
  }

  private async create(email: string, inviterName: string, inviterUserId: string | null, locale: Locale, message?: string, voice?: { mediaId: string; url: string; seconds: number | null }) {
    const [member] = await this.db.write.select({ id: users.id }).from(users).where(eq(users.email, email));
    if (member) throw apiError(HttpStatus.CONFLICT, 'ALREADY_MEMBER', 'This person is already a member');
    const code = randomBytes(12).toString('base64url');
    const [row] = await this.db.write
      .insert(invites)
      .values({
        code,
        email,
        inviterName,
        inviterUserId,
        message: message?.trim() || null,
        voiceMediaId: voice?.mediaId ?? null,
        voiceUrl: voice?.url ?? null,
        voiceSeconds: voice?.seconds ?? null,
        expiresAt: new Date(Date.now() + this.cfg.INVITE_TTL_DAYS * 86400_000),
      })
      .returning();
    if (this.cfg.WEB_ORIGIN) {
      const url = `${this.cfg.WEB_ORIGIN.replace(/\/$/, '')}/invite/${code}`;
      const subject = locale === 'ja' ? '招待信号を受信しました — OBOLO ORDER' : 'An invitation signal has arrived — OBOLO ORDER';
      const text =
        locale === 'ja'
          ? `${inviterName} から OBOLO ORDER 本部への招待が届いています。\n\n${url}\n\nこのリンクは${this.cfg.INVITE_TTL_DAYS}日間有効です。`
          : `${inviterName} has invited you to OBOLO ORDER headquarters.\n\n${url}\n\nThis link is valid for ${this.cfg.INVITE_TTL_DAYS} days.`;
      await this.email.send(email, subject, text).catch((e) => this.log.warn(`invite email failed: ${String(e)}`));
    }
    return { ...toView(row), email: row.email, createdAt: row.createdAt.toISOString(), voice: !!row.voiceUrl };
  }

  /** Visitor tells OBOLON their name → the account is created and a session issued. */
  async accept(code: string, displayName: string, birthYear?: number | null, nameReading?: string | null) {
    // client 2026-11-27: no account is made without the year they were born (asked before day 1: the start screen, the
    // seal) — refused before the invitation is touched, so it can be accepted again with the year
    if (!validBirthYear(birthYear)) throw birthYearRequired();
    // M-R350: a 呼び名 with kanji is told with its reading (katakana) — the voices read it
    const reading = cleanReading(displayName, nameReading);
    if (hasKanji(displayName) && !reading) throw apiError(HttpStatus.BAD_REQUEST, 'NAME_READING_REQUIRED', '漢字の名前は、読み方（カタカナ）も入れてね');
    const created = await this.db.write.transaction(async (tx) => {
      const [inv] = await tx.select().from(invites).where(eq(invites.code, code)).for('update');
      if (!inv) throw apiError(HttpStatus.NOT_FOUND, 'INVITE_NOT_FOUND', 'Invitation not found');
      if (inv.status === 'accepted') throw apiError(HttpStatus.CONFLICT, 'INVITE_USED', 'Invitation already used');
      if (inv.status !== 'pending' || inv.expiresAt < new Date()) {
        throw apiError(HttpStatus.GONE, 'INVITE_EXPIRED', 'Invitation expired');
      }
      const [existing] = await tx.select({ id: users.id }).from(users).where(eq(users.email, inv.email));
      if (existing) throw apiError(HttpStatus.CONFLICT, 'ALREADY_MEMBER', 'Already a member — log in on Earth');

      const handle = `order_${randomBytes(3).toString('hex')}`;
      const [u] = await tx
        .insert(users)
        .values({
          email: inv.email,
          handle,
          displayName,
          nameReading: reading,
          locale: 'ja',
          invitedByUserId: inv.inviterUserId,
          invitedByName: inv.inviterName,
          invitedByMessage: inv.message,
          journeyDay: 1,
          // the same field and form as PATCH /me and POST /me/consent keep it in (set once)
          onboardingJson: { birthYear: String(birthYear) },
        })
        .returning();
      await tx.insert(wallets).values({ userId: u.id });
      if (this.cfg.STARTER_GEM_MANA > 0) {
        // the mana gem, the inviter's gift: the first journey's making, each once more (story M-R132)
        await this.ledger.applyMana(tx, {
          userId: u.id,
          delta: this.cfg.STARTER_GEM_MANA,
          reason: 'starter_gem',
          idempotencyKey: idempotencyKey('signup-grant', u.id, 'v1'),
        });
      }
      await tx
        .update(invites)
        .set({ status: 'accepted', acceptedUserId: u.id, acceptedAt: new Date() })
        .where(eq(invites.id, inv.id));
      return u;
    });
    this.log.log(`invite accepted → user ${created.id}`);
    return { token: await this.auth.createSession(created.id), user: toMe(created), isNew: true };
  }
}
