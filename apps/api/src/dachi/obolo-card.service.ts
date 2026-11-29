import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  DACHI_CARD_PENDING_MAX,
  DACHI_CARD_REFUSE_DAYS,
  DACHI_CARD_REQUESTS_PER_DAY,
  DACHI_CARD_TOKEN_RE,
  oboloCardOpen,
  type DachiView,
  type OboloCardAsk,
  type OboloCardPeek,
  type OboloCardPerson,
  type OboloCardView,
} from '@obolo/shared';
import { randomBytes } from 'node:crypto';
import { and, asc, count, eq, isNull, or } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { rateLimit } from '../common/rate-limit';
import { Database } from '../db/db';
import { dachiRequests, follows, userBlocks, users } from '../db/schema';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { PushService } from '../push/push.service';
import { CommsService } from '../comms/comms.service';

const DAY_MS = 86_400_000;
const gone = () => apiError(HttpStatus.NOT_FOUND, 'DACHI_CARD_GONE', 'This オボロカード does not open');
export const newCardToken = () => randomBytes(18).toString('base64url');

/** a request row as the rules read it */
export interface CardRequest {
  id: string;
  state: 'pending' | 'refused';
  answeredAt: Date | null;
}

/**
 * What 〔ダチになる〕 on someone's card does (pure, for the tests): `ask` = a new request (or a refused one asked again
 * after DACHI_CARD_REFUSE_DAYS), `sent` = it is already waiting, `later` = refused not long ago, `full` = the owner has
 * DACHI_CARD_PENDING_MAX waiting already.
 */
export function askDecision(o: { mine: boolean; dachi: boolean; blocked: boolean; existing: CardRequest | null; pending: number; now: number }): 'mine' | 'gone' | 'dachi' | 'sent' | 'later' | 'full' | 'ask' {
  if (o.mine) return 'mine';
  if (o.blocked) return 'gone';
  if (o.dachi) return 'dachi';
  if (o.existing?.state === 'pending') return 'sent';
  if (o.existing?.state === 'refused' && o.now - (o.existing.answeredAt?.getTime() ?? 0) < DACHI_CARD_REFUSE_DAYS * DAY_MS) return 'later';
  if (o.pending >= DACHI_CARD_PENDING_MAX) return 'full';
  return 'ask';
}

/**
 * オボロカード (client 2026-11-29, shared oboloCard.ts): one permanent card token per member (users.card_token) and the
 * requests made from it (dachi_requests). Opening a card and pressing 〔ダチになる〕 only asks; the owner's 〔ダチになる〕
 * makes them dachi (both ways, as the old 〔ダチの招待状〕 did), 〔ことわる〕 keeps the refusal for DACHI_CARD_REFUSE_DAYS,
 * the block is the comms block (user_blocks). No mana. The same for every age: both always press (M-R150 / M-R175).
 */
@Injectable()
export class OboloCardService {
  constructor(
    private readonly db: Database,
    @Inject(KV) private readonly kv: KvStore,
    private readonly push: PushService,
    private readonly comms: CommsService,
  ) {}

  // ── the database, kept small (stubbed in the tests) ──

  protected async person(id: string): Promise<(OboloCardPerson & { journeyDay: number; dachiAt: Date | null; cardToken: string | null }) | null> {
    const [u] = await this.db.read
      .select({ id: users.id, displayName: users.displayName, avatarUrl: users.avatarUrl, onboarding: users.onboardingJson, deletedAt: users.deletedAt, journeyDay: users.journeyDay, dachiAt: users.dachiAt, cardToken: users.cardToken })
      .from(users)
      .where(eq(users.id, id));
    if (!u || u.deletedAt) return null;
    const icon = (u.onboarding as Record<string, string> | null)?.['look.icon'] ?? null;
    return { id: u.id, displayName: u.displayName, pic: u.avatarUrl, icon, journeyDay: u.journeyDay, dachiAt: u.dachiAt, cardToken: u.cardToken };
  }
  protected async ownerOf(token: string): Promise<string | null> {
    const [u] = await this.db.read.select({ id: users.id }).from(users).where(and(eq(users.cardToken, token), isNull(users.deletedAt)));
    return u?.id ?? null;
  }
  protected async setToken(userId: string, token: string): Promise<void> {
    await this.db.write.update(users).set({ cardToken: token }).where(eq(users.id, userId));
  }
  protected async blocked(a: string, b: string): Promise<boolean> {
    const r = await this.db.read
      .select({ x: userBlocks.blockerId })
      .from(userBlocks)
      .where(or(and(eq(userBlocks.blockerId, a), eq(userBlocks.blockedId, b)), and(eq(userBlocks.blockerId, b), eq(userBlocks.blockedId, a))))
      .limit(1);
    return r.length > 0;
  }
  protected async areDachi(a: string, b: string): Promise<boolean> {
    const r = await this.db.read
      .select({ x: follows.followerId })
      .from(follows)
      .where(or(and(eq(follows.followerId, a), eq(follows.followeeId, b)), and(eq(follows.followerId, b), eq(follows.followeeId, a))));
    return r.length === 2;
  }
  protected async request(ownerId: string, requesterId: string): Promise<CardRequest | null> {
    const [r] = await this.db.read
      .select({ id: dachiRequests.id, state: dachiRequests.state, answeredAt: dachiRequests.answeredAt })
      .from(dachiRequests)
      .where(and(eq(dachiRequests.ownerId, ownerId), eq(dachiRequests.requesterId, requesterId)));
    return r ? { ...r, state: r.state === 'refused' ? 'refused' : 'pending' } : null;
  }
  protected async pendingCount(ownerId: string): Promise<number> {
    const [r] = await this.db.read
      .select({ n: count() })
      .from(dachiRequests)
      .where(and(eq(dachiRequests.ownerId, ownerId), eq(dachiRequests.state, 'pending')));
    return Number(r?.n ?? 0);
  }
  /** a new request, or a refused one asked again (one row per pair) */
  protected async putRequest(ownerId: string, requesterId: string): Promise<void> {
    await this.db.write
      .insert(dachiRequests)
      .values({ ownerId, requesterId, state: 'pending' })
      .onConflictDoUpdate({ target: [dachiRequests.ownerId, dachiRequests.requesterId], set: { state: 'pending', createdAt: new Date(), answeredAt: null } });
  }
  protected async pendingFor(ownerId: string): Promise<{ id: string; requesterId: string; createdAt: Date }[]> {
    return this.db.read
      .select({ id: dachiRequests.id, requesterId: dachiRequests.requesterId, createdAt: dachiRequests.createdAt })
      .from(dachiRequests)
      .where(and(eq(dachiRequests.ownerId, ownerId), eq(dachiRequests.state, 'pending')))
      .orderBy(asc(dachiRequests.createdAt))
      .limit(DACHI_CARD_PENDING_MAX);
  }
  protected async requestById(ownerId: string, id: string): Promise<{ id: string; requesterId: string; state: string } | null> {
    const [r] = await this.db.read
      .select({ id: dachiRequests.id, requesterId: dachiRequests.requesterId, state: dachiRequests.state })
      .from(dachiRequests)
      .where(and(eq(dachiRequests.id, id), eq(dachiRequests.ownerId, ownerId)));
    return r ?? null;
  }
  protected async refuseRow(id: string): Promise<void> {
    await this.db.write.update(dachiRequests).set({ state: 'refused', answeredAt: new Date() }).where(eq(dachiRequests.id, id));
  }
  protected async dropRow(id: string): Promise<void> {
    await this.db.write.delete(dachiRequests).where(eq(dachiRequests.id, id));
  }
  /** both ways, as every dachi is; a request the other way round goes too */
  protected async makeDachi(a: string, b: string): Promise<void> {
    await this.db.write.transaction(async (tx) => {
      await tx
        .insert(follows)
        .values([
          { followerId: a, followeeId: b },
          { followerId: b, followeeId: a },
        ])
        .onConflictDoNothing();
      await tx.delete(dachiRequests).where(or(and(eq(dachiRequests.ownerId, a), eq(dachiRequests.requesterId, b)), and(eq(dachiRequests.ownerId, b), eq(dachiRequests.requesterId, a))));
    });
  }
  protected notify(ownerId: string, name: string) {
    void this.push.notify(ownerId, { title: `🤝 ${name}が、オボロカードを開きました`, body: 'ダチになる？', url: '/earth', tag: `dachi-card-${ownerId}` }).catch(() => undefined);
  }

  private view = (p: OboloCardPerson): OboloCardPerson => ({ id: p.id, displayName: p.displayName, pic: p.pic, icon: p.icon ?? null });

  // ── the card ──

  /** GET /dachi/card: your card (its token made the first time); not before it opens on day 3 */
  async mine(userId: string): Promise<OboloCardView> {
    const me = await this.person(userId);
    if (!me) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'User not found');
    if (!oboloCardOpen(me)) throw apiError(HttpStatus.FORBIDDEN, 'DACHI_CARD_LATER', 'The オボロカード opens on day 3');
    let token = me.cardToken;
    if (!token) {
      token = newCardToken();
      await this.setToken(userId, token);
    }
    return { token, owner: this.view(me) };
  }

  /** 〔カードを作り直す〕: a new token now; the old one never opens again (requests already sent stay) */
  async renew(userId: string): Promise<OboloCardView> {
    const me = await this.person(userId);
    if (!me) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'User not found');
    if (!oboloCardOpen(me)) throw apiError(HttpStatus.FORBIDDEN, 'DACHI_CARD_LATER', 'The オボロカード opens on day 3');
    const token = newCardToken();
    await this.setToken(userId, token);
    return { token, owner: this.view(me) };
  }

  private async card(userId: string, token: string) {
    if (!DACHI_CARD_TOKEN_RE.test(token)) throw gone();
    const ownerId = await this.ownerOf(token);
    const owner = ownerId ? await this.person(ownerId) : null;
    if (!owner) throw gone();
    // a card between two who blocked one or the other never opens (as if it were not there)
    if (owner.id !== userId && (await this.blocked(owner.id, userId))) throw gone();
    return owner;
  }

  private async state(userId: string, owner: OboloCardPerson, now = Date.now()) {
    const mine = owner.id === userId;
    const [dachi, existing, pending] = mine ? [false, null, 0] : await Promise.all([this.areDachi(owner.id, userId), this.request(owner.id, userId), this.pendingCount(owner.id)]);
    return askDecision({ mine, dachi, blocked: false, existing, pending, now });
  }

  /** GET /dachi/card/:token: what the one who opened it sees */
  async peek(userId: string, token: string): Promise<OboloCardPeek> {
    const owner = await this.card(userId, token);
    const d = await this.state(userId, owner);
    return { owner: this.view(owner), state: d === 'ask' || d === 'full' ? 'open' : d === 'gone' ? 'later' : d };
  }

  /** 〔ダチになる〕 on someone's card: a request (nothing else happens until the owner answers) */
  async ask(userId: string, token: string): Promise<OboloCardPeek> {
    const owner = await this.card(userId, token);
    const d = await this.state(userId, owner);
    if (d === 'full') throw apiError(HttpStatus.CONFLICT, 'DACHI_CARD_FULL', 'Too many are waiting for this person now');
    if (d === 'ask') {
      await rateLimit(this.kv, `dachicard-ask:${userId}`, DACHI_CARD_REQUESTS_PER_DAY, 86_400);
      await this.putRequest(owner.id, userId);
      const me = await this.person(userId);
      if (me) this.notify(owner.id, me.displayName);
    }
    return { owner: this.view(owner), state: d === 'ask' ? 'sent' : d === 'gone' ? 'later' : (d as OboloCardPeek['state']) };
  }

  /** the owner's side: who pressed 〔ダチになる〕 on your card (oldest first) */
  async asks(userId: string): Promise<OboloCardAsk[]> {
    const out: OboloCardAsk[] = [];
    for (const r of await this.pendingFor(userId)) {
      const who = await this.person(r.requesterId);
      if (!who || (await this.blocked(userId, r.requesterId))) continue;
      out.push({ id: r.id, who: this.view(who), at: r.createdAt.toISOString() });
    }
    return out;
  }

  private async pending(userId: string, id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw gone();
    const r = await this.requestById(userId, id);
    if (!r || r.state !== 'pending') throw gone();
    return r;
  }

  /** the owner presses 〔ダチになる〕 too: now they are dachi */
  async yes(userId: string, id: string): Promise<DachiView> {
    const r = await this.pending(userId, id);
    const who = await this.person(r.requesterId);
    if (!who || (await this.blocked(userId, r.requesterId))) {
      await this.dropRow(r.id);
      throw gone();
    }
    await this.makeDachi(userId, r.requesterId);
    return { id: who.id, displayName: who.displayName, pic: who.pic };
  }

  /** 〔ことわる〕: they are not told; they can not ask again for DACHI_CARD_REFUSE_DAYS */
  async no(userId: string, id: string): Promise<void> {
    const r = await this.pending(userId, id);
    await this.refuseRow(r.id);
  }

  /** 〔ブロック〕: the comms block (user_blocks — mail, calls and the card stop both ways); the request goes */
  async block(userId: string, id: string): Promise<void> {
    const r = await this.pending(userId, id);
    await this.comms.block(userId, r.requesterId, true);
    await this.dropRow(r.id);
  }
}
