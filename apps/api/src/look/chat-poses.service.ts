import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { chatPosePrompt, type GeneratedImage, type ImageProvider } from '@obolo/ai';
import {
  CHAT_POSE_STYLES,
  CHAT_STYLE_KEY,
  chatPoseRedo,
  chatStyleKind,
  chatStyleRepaintMana,
  chatStyleDefaultOf,
  chatStyleStateOf,
  isChatFreeStyle,
  isChatStyleChoice,
  type ChatStyleChoice,
  type ChatStyleState,
  CHAT_POSE_ASK_MAX,
  CHAT_POSE_TRIES,
  CHAT_POSES_KEY,
  chatPoseRecordOf,
  chatPoseSetOf,
  chatPosesToMake,
  isChatPoseStyle,
  type ChatPoseId,
  type ChatPoseLevel,
  type ChatPoseRecord,
  type ChatPoseSet,
  type ChatPoseStyle,
} from '@obolo/shared';
import { eq, sql } from 'drizzle-orm';
import { Database } from '../db/db';
import { users } from '../db/schema';
import { apiError } from '../common/errors';
import type { JobPayloads, JobQueue } from '../infra/queue';
import { MARS_RIDER_IMAGES, PLANET_CHIBI_IMAGES, QUEUE } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { AppConfig, CONFIG } from '../config';
import { greenKeyCut } from './mv-poses';
import { LedgerService } from '../wallet/ledger.service';
import { livePrices } from '../wallet/price-book';
import { costScope } from '../wallet/cost-scope';

/**
 * client 2026-12-13 — the chat's 演出 styles 神々しい / バトル漫画, bought like a sticker set (アニメ is free): a member's
 * three poses for a style (L1 everyday stand, L2 big reaction, L3 special move) are painted from their look when they buy
 * it (POST /me/chat-style/buy, MakeKind chatStyleDivine / chatStyleManga by the one price rule), and again after a new look
 * by 〔ポーズを描きなおす〕 at the paintings' cost only (POST /me/chat-style/repaint; a pose that gave up on the paid look
 * is tried again free). Everyone in a chat sees each member in the style THAT member chose: POST /me/chat-poses answers each
 * one's style and stored poses — a viewer never pays and never starts a painting.
 * 神々しい on Sunburst (MARS_RIDER_IMAGES), バトル漫画 on Seedream 5.0 Flash (PLANET_CHIBI_IMAGES), both on flat green cut by
 * the green key. Each pose is painted at most CHAT_POSE_TRIES times, counted before the painting; one that failed every try
 * is given up (the chat shows their stand; a free retry). Kept in users.onboarding_json[CHAT_POSES_KEY] for the look worn,
 * the choice in [CHAT_STYLE_KEY]. The people one may ask about: themself, their dachi, the members of a group they share.
 */
@Injectable()
export class ChatPosesService {
  private readonly log = new Logger('ChatPoses');
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Inject(QUEUE) private readonly queue: JobQueue,
    @Optional() private readonly ledger?: LedgerService,
    @Optional() @Inject(MARS_RIDER_IMAGES) private readonly sunburst?: ImageProvider,
    @Optional() @Inject(PLANET_CHIBI_IMAGES) private readonly flash?: ImageProvider,
    @Optional() @Inject(CONFIG) private readonly cfg?: AppConfig,
  ) {
    this.queue.register('look.chatposes', (p) => this.make(p));
  }

  /** a member's state with the default that applies to them (筆 where it is on, else アニメ) */
  private stateOf(json: Record<string, unknown> | null | undefined) {
    return chatStyleStateOf(json, chatStyleDefaultOf(json, this.cfg?.CHAT_BRUSH === 'on'));
  }

  private painter(s: ChatPoseStyle): ImageProvider | undefined {
    return s === 'divine' ? this.sunburst : this.flash;
  }

  /** the ids among `ids` the asker may see in a chat: themself, their dachi, the members of a group they are in */
  protected async reachable(me: string, ids: string[]): Promise<string[]> {
    if (!ids.length) return [];
    const list = sql.join(
      ids.map((i) => sql`${i}`),
      sql`, `,
    );
    const res = await this.db.write.execute<{ id: string }>(sql`SELECT u.id FROM users u WHERE u.id IN (${list}) AND u.deleted_at IS NULL AND u.suspended_at IS NULL AND (
      u.id = ${me}
      OR ((SELECT count(*) FROM follows f WHERE (f.follower_id = ${me} AND f.followee_id = u.id) OR (f.follower_id = u.id AND f.followee_id = ${me})) = 2
          AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = ${me} AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = ${me})))
      OR EXISTS (SELECT 1 FROM dachi_group_members a JOIN dachi_group_members o ON a.group_id = o.group_id
                 WHERE a.user_id = ${me} AND o.user_id = u.id AND a.left_at IS NULL AND o.left_at IS NULL))`);
    return res.rows.map((r) => r.id);
  }

  protected async rows(ids: string[]) {
    if (!ids.length) return [];
    const list = sql.join(
      ids.map((i) => sql`${i}`),
      sql`, `,
    );
    const res = await this.db.write.execute<{ id: string; avatar_url: string | null; onboarding_json: Record<string, unknown> | null }>(
      sql`SELECT id, avatar_url, onboarding_json FROM users WHERE id IN (${list})`,
    );
    return res.rows;
  }

  /**
   * POST /me/chat-poses: each id's chosen style and its poses made so far, for the people the asker may see (unknown or
   * unreachable ids are left out; アニメ has no poses). Never paints: the poses are painted only by their own buyer.
   */
  async ask(me: string, ids: unknown): Promise<{ people: Record<string, { style: ChatStyleChoice; poses: ChatPoseSet }> }> {
    const want = Array.isArray(ids) ? [...new Set(ids.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length < 80))].slice(0, CHAT_POSE_ASK_MAX) : [];
    const ok = await this.reachable(me, want);
    const out: Record<string, { style: ChatStyleChoice; poses: ChatPoseSet }> = {};
    for (const u of await this.rows(ok)) {
      const { style } = this.stateOf(u.onboarding_json);
      out[u.id] = { style, poses: isChatFreeStyle(style) ? {} : chatPoseSetOf(chatPoseRecordOf(u.onboarding_json), u.avatar_url, style) };
    }
    return { people: out };
  }

  /** GET /me/chat-style: the choice, what is bought, the poses of each bought style, what a redo would be, the prices */
  async state(me: string) {
    const u = await this.row(me);
    const j = (u?.onboardingJson ?? null) as Record<string, unknown> | null;
    const st = this.stateOf(j);
    const r = chatPoseRecordOf(j);
    const prices = await livePrices().catch(() => null);
    const out = {
      ...st,
      poses: {} as Partial<Record<ChatPoseStyle, ChatPoseSet>>,
      painting: {} as Partial<Record<ChatPoseStyle, boolean>>,
      redo: {} as Partial<Record<ChatPoseStyle, 'none' | 'retry' | 'repaint'>>,
      price: {} as Record<ChatPoseStyle, { buy: number; repaint: number }>,
    };
    for (const s of CHAT_POSE_STYLES) {
      out.price[s] = { buy: prices?.[chatStyleKind(s)] ?? 0, repaint: chatStyleRepaintMana(s) };
      if (!st.owned.includes(s)) continue;
      out.poses[s] = chatPoseSetOf(r, u?.avatarUrl, s);
      out.painting[s] = !!u?.avatarUrl && chatPosesToMake(r, u.avatarUrl, s).length > 0;
      out.redo[s] = chatPoseRedo(r, u?.avatarUrl, s);
    }
    return out;
  }

  private async saveState(userId: string, change: (s: ChatStyleState) => ChatStyleState): Promise<void> {
    await this.db.write.transaction(async (tx) => {
      const [u] = await tx.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).for('update');
      const next = change(this.stateOf(u?.j as Record<string, unknown> | null));
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${CHAT_STYLE_KEY}]::text[], to_jsonb(${JSON.stringify(next)}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
  }

  /** PUT /me/chat-style: wear 筆 / アニメ (free) or a style bought */
  async choose(me: string, style: unknown) {
    if (!isChatStyleChoice(style)) throw apiError(HttpStatus.BAD_REQUEST, 'BAD_STYLE', 'style must be live, brush, anime, divine or manga');
    const u = await this.row(me);
    const st = this.stateOf((u?.onboardingJson ?? null) as Record<string, unknown> | null);
    if (!isChatFreeStyle(style) && !st.owned.includes(style)) throw apiError(HttpStatus.PAYMENT_REQUIRED, 'NOT_OWNED', 'This style is not bought yet');
    await this.saveState(me, (x) => ({ ...x, style }));
    return this.state(me);
  }

  /** mark the style paid on the look worn (its tries and give-ups cleared) and queue its painting */
  private async paintPaid(me: string, look: string, style: ChatPoseStyle, origin: string) {
    await this.save(me, look, (x) => ({
      ...x,
      paid: [...new Set([...(x.paid ?? []), style])],
      tries: Object.fromEntries(Object.entries(x.tries ?? {}).filter(([k]) => !k.startsWith(`${style}-`))),
      failed: (x.failed ?? []).filter((k) => !k.startsWith(`${style}-`)),
    }));
    await this.enqueue(me, origin, look, style);
  }

  /** POST /me/chat-style/buy: the style's price (its poses painted from the look worn), bought once, worn at once */
  async buy(me: string, style: unknown, origin: string) {
    if (!isChatPoseStyle(style)) throw apiError(HttpStatus.BAD_REQUEST, 'BAD_STYLE', 'style must be divine or manga');
    if (!this.painter(style) || !this.ledger) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'NO_PAINTER', 'Not available now');
    const u = await this.row(me);
    if (!u?.avatarUrl) throw apiError(HttpStatus.CONFLICT, 'NO_LOOK', 'Make your look first');
    const st = this.stateOf((u.onboardingJson ?? null) as Record<string, unknown> | null);
    if (st.owned.includes(style)) throw apiError(HttpStatus.CONFLICT, 'OWNED', 'Already bought');
    const fee = await this.ledger.charge(this.db, me, chatStyleKind(style), style);
    if (fee.repeat) return this.state(me);
    try {
      await this.saveState(me, (x) => ({ style, owned: [...new Set([...x.owned, style])] }));
      await this.paintPaid(me, u.avatarUrl, style, origin);
    } catch (e) {
      await fee.refund().catch(() => undefined);
      throw e;
    }
    return this.state(me);
  }

  /**
   * POST /me/chat-style/repaint: the poses again — free when a pose gave up on the look they were paid for, the paintings'
   * cost only (chatStyleRepaintMana) after a new look; nothing to do: 409
   */
  async repaint(me: string, style: unknown, origin: string) {
    if (!isChatPoseStyle(style)) throw apiError(HttpStatus.BAD_REQUEST, 'BAD_STYLE', 'style must be divine or manga');
    if (!this.painter(style) || !this.ledger) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'NO_PAINTER', 'Not available now');
    const u = await this.row(me);
    if (!u?.avatarUrl) throw apiError(HttpStatus.CONFLICT, 'NO_LOOK', 'Make your look first');
    const j = (u.onboardingJson ?? null) as Record<string, unknown> | null;
    if (!this.stateOf(j).owned.includes(style)) throw apiError(HttpStatus.PAYMENT_REQUIRED, 'NOT_OWNED', 'This style is not bought yet');
    const redo = chatPoseRedo(chatPoseRecordOf(j), u.avatarUrl, style);
    if (redo === 'none') throw apiError(HttpStatus.CONFLICT, 'NOTHING_TO_DO', 'The poses are already there');
    if (redo === 'retry') {
      await this.paintPaid(me, u.avatarUrl, style, origin);
      return this.state(me);
    }
    const fee = await this.ledger.charge(this.db, me, chatStyleKind(style), `${style}:repaint`, { price: chatStyleRepaintMana(style) });
    if (fee.repeat) return this.state(me);
    try {
      await this.paintPaid(me, u.avatarUrl, style, origin);
    } catch (e) {
      await fee.refund().catch(() => undefined);
      throw e;
    }
    return this.state(me);
  }

  async enqueue(userId: string, origin: string, look: string, style: ChatPoseStyle): Promise<void> {
    await this.queue.enqueue('look.chatposes', { userId, origin, look, style }, { dedupeKey: `chatposes-${userId}-${style}-${look}` }).catch(() => undefined);
  }

  private async row(userId: string) {
    const [u] = await this.db.write.select({ avatarUrl: users.avatarUrl, onboardingJson: users.onboardingJson }).from(users).where(eq(users.id, userId));
    return u ?? null;
  }

  private async record(userId: string, look: string): Promise<ChatPoseRecord> {
    const u = await this.row(userId);
    const r = chatPoseRecordOf(u?.onboardingJson as Record<string, unknown> | null);
    return r && r.of === look ? r : { of: look, poses: {}, tries: {}, failed: [], paid: [] };
  }

  /** change the record in one locked read-modify-write of its key only (two poses finishing together both stay) */
  protected async save(userId: string, look: string, change: (r: ChatPoseRecord) => ChatPoseRecord): Promise<void> {
    await this.db.write.transaction(async (tx) => {
      const [u] = await tx.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).for('update');
      const cur = chatPoseRecordOf(u?.j as Record<string, unknown> | null);
      const next = change(cur && cur.of === look ? cur : { of: look, poses: {}, tries: {}, failed: [], paid: [] });
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${CHAT_POSES_KEY}]::text[], to_jsonb(${JSON.stringify(next)}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
  }

  private async lookPicture(userId: string, url: string): Promise<GeneratedImage | null> {
    const data = await this.media.bytesByUrl(userId, url);
    if (!data) return null;
    return { data, mime: data[0] === 0x89 ? 'image/png' : data[0] === 0xff ? 'image/jpeg' : 'image/webp' };
  }

  async make(p: JobPayloads['look.chatposes']): Promise<void> {
    const painter = this.painter(p.style);
    if (!painter) return;
    const u = await this.row(p.userId);
    if (!u || u.avatarUrl !== p.look) return;
    const todo = chatPosesToMake(await this.record(p.userId, p.look), p.look, p.style);
    if (!todo.length) return;
    // bought (or repainted): the paintings are that making's costs, never a small cost taken again
    costScope.tag({ kind: chatStyleKind(p.style), job: `chatposes:${p.userId}:${p.style}:${p.look}`, paid: true });
    // the full-length standing picture of the look when made, else the look itself
    const j = (u.onboardingJson ?? {}) as Record<string, string>;
    const src = await this.lookPicture(p.userId, j['look.standee.of'] === p.look && j['look.standee'] ? j['look.standee'] : p.look);
    if (!src) return;
    await Promise.all(todo.map((id) => this.one(p, id, src, painter)));
  }

  private async one(p: JobPayloads['look.chatposes'], id: ChatPoseId, src: GeneratedImage, painter: ImageProvider): Promise<void> {
    const level = Number(id.split('-')[1]) as ChatPoseLevel;
    for (;;) {
      const r = await this.record(p.userId, p.look);
      const n = r.tries?.[id] ?? 0;
      if (r.poses[id] || r.failed?.includes(id)) return;
      if (n >= CHAT_POSE_TRIES) {
        await this.save(p.userId, p.look, (x) => ({ ...x, failed: [...new Set([...(x.failed ?? []), id])] }));
        this.log.warn(`chat pose ${id} of ${p.userId}: every try failed — the chat shows their stand`);
        return;
      }
      // counted before the painting: a crash or a queue retry never paints more than CHAT_POSE_TRIES
      await this.save(p.userId, p.look, (x) => ({ ...x, tries: { ...(x.tries ?? {}), [id]: n + 1 } }));
      try {
        const img = await painter.generate(chatPosePrompt(p.style, level), n, [src]);
        const cut = await greenKeyCut(img.data);
        if (!cut) {
          this.log.warn(`chat pose ${id} of ${p.userId}: the green key found no clean figure (${n + 1}/${CHAT_POSE_TRIES})`);
          continue;
        }
        const m = await this.media.storeImage(p.userId, 'avatar', 'image/webp', cut.png, p.origin);
        const now = await this.row(p.userId);
        if (now?.avatarUrl !== p.look) {
          await this.media.removeByUrl(p.userId, m.url).catch(() => undefined);
          return;
        }
        await this.save(p.userId, p.look, (x) => ({ ...x, poses: { ...x.poses, [id]: m.url } }));
        return;
      } catch (e) {
        this.log.warn(`chat pose ${id} of ${p.userId} failed (${n + 1}/${CHAT_POSE_TRIES}): ${String(e)}`);
      }
    }
  }
}
