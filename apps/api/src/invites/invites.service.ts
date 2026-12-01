import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { externalLink } from '@obolo/shared';
import { idempotencyKey, LedgerError } from '@obolo/ledger';
import {
  canInvite,
  cleanReading,
  hasKanji,
  INVITE_GIFT_MANA,
  validBirthYear,
  type CreatedInvite,
  type InviteGiftPaid,
  type InviteGiftPay,
  type InviteView,
  type Locale,
  type MyInviteView,
} from '@obolo/shared';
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
import { BillingService } from '../billing/billing.service';
import { isTester } from '../users/tester';

/** PLACEHOLDER (P-INV-1): how many invitations a member may send per 30 days. */
export const INVITES_PER_MONTH = 100; // client 2026-11-24: no limit on invitations; 100 per 30 days only stops spam

type InviteRow = typeof invites.$inferSelect;

const toView = (i: InviteRow): InviteView => ({
  code: i.code,
  inviterName: i.inviterName,
  inviterMessage: i.message ?? null,
  status: i.status === 'pending' && i.expiresAt < new Date() ? 'expired' : (i.status as InviteView['status']),
  expiresAt: i.expiresAt.toISOString(),
});

/** M-R355: an unused invitation the inviter may take back (pending, expired, or a Stripe gift still unpaid) */
const cancellable = (i: InviteRow) => i.status === 'pending' || i.status === 'awaiting_payment';

const toMine = (r: InviteRow): MyInviteView => ({
  ...toView(r),
  email: r.email,
  createdAt: r.createdAt.toISOString(),
  voice: !!r.voiceUrl,
  gift: (r.giftPaid as InviteGiftPaid | null) ?? null,
  cancellable: cancellable(r),
});

/** the 88 mana given back when a paid, unused invitation is cancelled (once per invitation) */
const refundKey = (inviteId: string) => `invite-refund:${inviteId}`;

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
    private readonly billing: BillingService,
  ) {
    // the checkout webhook hands a paid gift over here (BillingService.webhook, kind invite_gift)
    billing.onInviteGiftPaid((p) => this.settleGift(p.inviteId, p.userId, p.sessionId));
  }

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
    return rows.map(toMine);
  }

  /**
   * A member invites someone (M-R355, client 2026-11-29): only from the day after the Eclipse (shared canInvite), and
   * the invitation is a gift of 88 yen that becomes the friend's first mana gem: 88 of the inviter's mana (usable at
   * once) or a one-time Stripe payment (usable once paid: the confirm or the checkout webhook, whichever is first).
   */
  async createByMember(
    userId: string,
    email: string,
    message?: string,
    voice?: { mediaId: string; seconds: number | null },
    pay?: InviteGiftPay,
  ): Promise<CreatedInvite> {
    const [me] = await this.db.write.select().from(users).where(eq(users.id, userId));
    if (!me) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'User not found');
    const gate = { orderedAt: me.orderedAt, subscriptionStatus: me.subscriptionStatus, tester: isTester(me), journeyDay: me.journeyDay, story: me.onboardingJson as Record<string, string> | null };
    if (!canInvite(gate)) throw apiError(HttpStatus.FORBIDDEN, 'INVITE_NOT_YET', '招待状は、エクリプスを受けた次の日から贈れます');
    if (!pay) throw apiError(HttpStatus.BAD_REQUEST, 'PAY_REQUIRED', '88円か、88マナかを選んでください');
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
    await this.notMember(email);
    const values = this.values(email, me.displayName, me.id, message, note);

    if (pay === 'mana') {
      // the 88 mana leaves the inviter's wallet in the same transaction that makes the invitation usable
      const { row, balance } = await this.db.write.transaction(async (tx) => {
        const [row] = await tx.insert(invites).values({ ...values, giftPaid: 'mana' }).returning();
        try {
          const l = await this.ledger.applyMana(tx, { userId, delta: -INVITE_GIFT_MANA, reason: 'invite_gift', idempotencyKey: `invite-gift:${row.id}`, refType: 'invite', refId: row.id });
          return { row, balance: l.balanceAfter };
        } catch (e) {
          if (e instanceof LedgerError) throw apiError(HttpStatus.PAYMENT_REQUIRED, 'NO_MANA', 'マナが88に足りません。88円で贈ることもできます');
          throw e;
        }
      });
      await this.sendMail(row, me.locale as Locale);
      return { invite: toMine(row), checkout: null, manaBalance: balance };
    }

    // 88 yen by Stripe: not usable (awaiting_payment, no email yet) until the payment succeeds
    const [row] = await this.db.write.insert(invites).values({ ...values, status: 'awaiting_payment' }).returning();
    const c = await this.billing.inviteGiftCheckout(userId, row.id).catch(async (e: unknown) => {
      await this.db.write.delete(invites).where(and(eq(invites.id, row.id), eq(invites.status, 'awaiting_payment')));
      throw e;
    });
    if (c.mode === 'demo') {
      // no Stripe key (demo): usable at once, no charge, and so no mana back if it is cancelled
      const settled = await this.settleGift(row.id, userId, `demo:${row.id}`, 'demo');
      return { invite: settled ?? toMine(row), checkout: null };
    }
    const [withSession] = await this.db.write.update(invites).set({ giftSessionId: c.sessionId }).where(eq(invites.id, row.id)).returning();
    return { invite: toMine(withSession ?? row), checkout: c };
  }

  /** M-R355: the inviter's page saw Embedded Checkout complete (NOT_PAID while Stripe is still taking it) */
  async confirmGift(userId: string, sessionId: string): Promise<MyInviteView> {
    const s = await this.billing.inviteGiftSession(userId, sessionId);
    const v = await this.settleGift(s.inviteId, userId, s.sessionId);
    if (!v) throw apiError(HttpStatus.NOT_FOUND, 'INVITE_NOT_FOUND', 'Invitation not found');
    return v;
  }

  /**
   * M-R355: a paid gift makes the invitation usable (its days start now) and the email goes out. Called by the confirm
   * and the checkout webhook, in any order and any number of times: only the first call (status awaiting_payment)
   * changes anything. A payment that arrives after the inviter cancelled the unpaid invitation is not lost: the 88
   * comes back as mana (once, the same key as a cancel).
   */
  async settleGift(inviteId: string, userId: string, sessionId: string, paid: InviteGiftPaid = 'stripe'): Promise<MyInviteView | null> {
    const r = await this.db.write.transaction(async (tx) => {
      const [inv] = await tx.select().from(invites).where(eq(invites.id, inviteId)).for('update');
      if (!inv || inv.inviterUserId !== userId) return { inv: null, now: false };
      if (inv.status === 'awaiting_payment') {
        const [row] = await tx
          .update(invites)
          .set({ status: 'pending', giftPaid: paid, giftSessionId: sessionId, expiresAt: new Date(Date.now() + this.cfg.INVITE_TTL_DAYS * 86400_000) })
          .where(eq(invites.id, inv.id))
          .returning();
        return { inv: row, now: true };
      }
      if (inv.status === 'cancelled' && !inv.giftPaid && paid === 'stripe') {
        const [row] = await tx.update(invites).set({ giftPaid: paid, giftSessionId: sessionId }).where(eq(invites.id, inv.id)).returning();
        await this.ledger.applyMana(tx, { userId, delta: INVITE_GIFT_MANA, reason: 'refund', idempotencyKey: refundKey(inv.id), refType: 'invite', refId: inv.id });
        return { inv: row, now: false };
      }
      return { inv, now: false };
    });
    if (!r.inv) return null;
    if (r.now) {
      this.log.log(`invite gift ${paid} ${r.inv.id} ${sessionId}`);
      const [me] = await this.db.write.select({ locale: users.locale }).from(users).where(eq(users.id, userId));
      await this.sendMail(r.inv, (me?.locale as Locale) ?? 'ja');
    }
    return toMine(r.inv);
  }

  /**
   * M-R355: the inviter takes back an unused invitation (pending, expired, or still unpaid). A paid gift (Stripe or
   * mana) gives the 88 back as mana, never as money; an invitation of before (no gift) or a demo one gives nothing
   * back. Nothing is ever refunded automatically.
   */
  async cancel(userId: string, code: string): Promise<{ invite: MyInviteView; manaBack: number }> {
    return this.db.write.transaction(async (tx) => {
      const [inv] = await tx.select().from(invites).where(eq(invites.code, code)).for('update');
      if (!inv || inv.inviterUserId !== userId) throw apiError(HttpStatus.NOT_FOUND, 'INVITE_NOT_FOUND', 'Invitation not found');
      if (!cancellable(inv)) throw apiError(HttpStatus.CONFLICT, 'INVITE_NOT_CANCELLABLE', 'この招待状は、もう取り消せません');
      const [row] = await tx.update(invites).set({ status: 'cancelled', cancelledAt: new Date() }).where(eq(invites.id, inv.id)).returning();
      const back = inv.status === 'pending' && (inv.giftPaid === 'stripe' || inv.giftPaid === 'mana');
      if (back) await this.ledger.applyMana(tx, { userId, delta: INVITE_GIFT_MANA, reason: 'refund', idempotencyKey: refundKey(inv.id), refType: 'invite', refId: inv.id });
      return { invite: toMine(row), manaBack: back ? INVITE_GIFT_MANA : 0 };
    });
  }

  /** Operator-issued invitation (bootstraps the first members): no gift, the starter gem is given as before. */
  async createByAdmin(email: string, inviterName: string, message?: string): Promise<MyInviteView> {
    await this.notMember(email);
    const [row] = await this.db.write.insert(invites).values(this.values(email, inviterName, null, message)).returning();
    await this.sendMail(row, 'ja');
    return toMine(row);
  }

  private async notMember(email: string) {
    const [member] = await this.db.write.select({ id: users.id }).from(users).where(eq(users.email, email));
    if (member) throw apiError(HttpStatus.CONFLICT, 'ALREADY_MEMBER', 'This person is already a member');
  }

  private values(email: string, inviterName: string, inviterUserId: string | null, message?: string, voice?: { mediaId: string; url: string; seconds: number | null }) {
    return {
      code: randomBytes(12).toString('base64url'),
      email,
      inviterName,
      inviterUserId,
      message: message?.trim() || null,
      voiceMediaId: voice?.mediaId ?? null,
      voiceUrl: voice?.url ?? null,
      voiceSeconds: voice?.seconds ?? null,
      expiresAt: new Date(Date.now() + this.cfg.INVITE_TTL_DAYS * 86400_000),
    };
  }

  private async sendMail(row: InviteRow, locale: Locale) {
    if (!this.cfg.WEB_ORIGIN) return;
    // LINE opens it in the phone's browser, not its own (client 2026-12-01, shared externalBrowser)
    const url = externalLink(`${this.cfg.WEB_ORIGIN.replace(/\/$/, '')}/invite/${row.code}`);
    const subject = locale === 'ja' ? '招待信号を受信しました — OBOLO ORDER' : 'An invitation signal has arrived — OBOLO ORDER';
    const text =
      locale === 'ja'
        ? `${row.inviterName} から OBOLO ORDER 本部への招待が届いています。\n\n${url}\n\nこのリンクは${this.cfg.INVITE_TTL_DAYS}日間有効です。`
        : `${row.inviterName} has invited you to OBOLO ORDER headquarters.\n\n${url}\n\nThis link is valid for ${this.cfg.INVITE_TTL_DAYS} days.`;
    await this.email.send(row.email, subject, text).catch((e) => this.log.warn(`invite email failed: ${String(e)}`));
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
      // M-R355: the inviter's 88 yen is not paid yet
      if (inv.status === 'awaiting_payment') throw apiError(HttpStatus.CONFLICT, 'INVITE_NOT_READY', 'この招待状は、まだ届いていません');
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
          // M-R355: when the inviter paid the gift (88 yen or 88 mana) it IS this gem — the row points at the
          // invitation; invitations of before (no gift) give the same gem as always
          ...(inv.giftPaid ? { refType: 'invite_gift', refId: inv.id } : {}),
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
