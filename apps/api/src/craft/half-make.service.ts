import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { createPictureProvider, moderateText, type BackgroundRemover, type ImageProvider, type LlmProvider } from '@obolo/ai';
import {
  HALF_CRAFT_GOODS_KIND,
  HALF_GAME_MODE_JA,
  HALF_GAME_WORLD_JA,
  HALF_MAKE_MANA,
  HALF_MAKE_STEP,
  halfCraftPrompt,
  halfCraftTitle,
  halfCraftWhat,
  spellFrom,
  type HalfCraftMakeBody,
  type HalfCraftView,
  type HalfGameMakeBody,
  type HalfGameView,
  type HalfMakeWhat,
} from '@obolo/shared';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { games, goods } from '../db/schema';
import { HalfService } from '../half/half.service';
import { CUTOUT_MODEL, LLM } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { PlanetWorksService } from '../planets/planet-works.service';
import { costScope } from '../wallet/cost-scope';
import { LedgerService } from '../wallet/ledger.service';
import { goodsFacts } from './craft.store';
import { GameService } from './game.service';

/** the confirm id each making is kept under (once per member: the tutorial makes each exactly once, M-R502) */
const HALF_GAME_CONFIRM = 'half-game';
/** FLUX.2 [klein] 4B on Runware (the script: 「FLUX.2 klein ＋背景の切り抜き」, ≈ ¥0.19 a picture) */
const HALF_CRAFT_MODEL = 'runware:400@4';

const theme: Record<HalfGameView['world'], HalfGameView['colors']> = {
  forest: { bg: '#10261a', accent: '#9be37a', good: '#fff2a8' },
  sea: { bg: '#061a33', accent: '#5ad1ff', good: '#c8f7ff' },
  sky: { bg: '#2a5ea8', accent: '#ffffff', good: '#ffe58a' },
  space: { bg: '#0b0a24', accent: '#c7a6ff', good: '#fff1b0' },
};

/**
 * 半月編 H5 (story P06 HALF-S008 / HALF-S009; shared halfMake.ts): the 中級 game and craft, made in the story's chat.
 *
 * Both are paid like the other makings (M-R502): the member's 〔使う〕 carries a confirm of the server's own quote
 * (HALF_MAKE_MANA), charged through the ledger before anything is made and given back when the making fails. There is
 * no remake — each is made exactly once (asked again, the same work comes back with `again`, nothing charged). Only on
 * its own step of the eight (the member born, the step before learned, its 88 minutes over: HalfService's state).
 */
@Injectable()
export class HalfMakeService {
  private readonly log = new Logger('HalfMake');
  private painter: ImageProvider | null = null;

  constructor(
    private readonly db: Database,
    private readonly half: HalfService,
    private readonly ledger: LedgerService,
    private readonly gamesSvc: GameService,
    private readonly media: MediaService,
    @Inject(LLM) private readonly modLlm: LlmProvider,
    @Optional() @Inject(CONFIG) private readonly cfg?: AppConfig,
    @Optional() @Inject(CUTOUT_MODEL) private readonly cutModel?: BackgroundRemover | null,
    @Optional() private readonly works?: PlanetWorksService,
  ) {}

  /** its own step of the eight now (409 HALF_NOT_OPEN otherwise) */
  protected async onItsStep(userId: string, what: HalfMakeWhat): Promise<void> {
    const s = await this.half.get(userId);
    const n = HALF_MAKE_STEP[what];
    if (!s.rank) throw apiError(HttpStatus.FORBIDDEN, 'ORDER_REQUIRED', 'Obolo Order only');
    if (!s.born || s.step !== n - 1 || s.nextAt) throw apiError(HttpStatus.CONFLICT, 'HALF_NOT_OPEN', `Half step ${n} is not open`);
  }

  protected async madeGame(userId: string) {
    const [row] = await this.db.write
      .select()
      .from(games)
      .where(and(eq(games.userId, userId), isNull(games.deletedAt), sql`${games.versionsJson} @> ${JSON.stringify([{ confirmId: HALF_GAME_CONFIRM }])}::jsonb`))
      .orderBy(desc(games.createdAt))
      .limit(1);
    return row ?? null;
  }

  protected async madeCraft(userId: string) {
    const [row] = await this.db.write
      .select()
      .from(goods)
      // a 中級 craft is the one goods item with no art behind it (every other goods is printed on one of the member's arts)
      .where(and(eq(goods.userId, userId), isNull(goods.deletedAt), eq(goods.kind, HALF_CRAFT_GOODS_KIND), isNull(goods.rootId)))
      .orderBy(desc(goods.createdAt))
      .limit(1);
    return row ?? null;
  }

  protected gameView(row: typeof games.$inferSelect, b: Pick<HalfGameMakeBody, 'world' | 'mode'>, again: boolean): HalfGameView {
    const v = (row.versionsJson as { title?: string; howTo?: string }[])[row.active ?? 0] ?? {};
    return { gameId: row.id, title: v.title ?? row.title, howTo: v.howTo ?? '', world: b.world, mode: b.mode, colors: theme[b.world], again };
  }

  /** HALF-S008: the rhythm game kept in Bluena (its looks from the two answers); the story plays the member's songs */
  async game(userId: string, b: HalfGameMakeBody): Promise<HalfGameView> {
    const before = await this.madeGame(userId);
    if (before) return this.gameView(before, b, true);
    await this.onItsStep(userId, 'game');
    const said = `${HALF_GAME_WORLD_JA[b.world]}で、${HALF_GAME_MODE_JA[b.mode]}リズムゲーム`;
    const fee = await this.ledger.charge(this.db, userId, 'gameTrial', undefined, { confirm: b.confirm, required: true, spell: null, price: HALF_MAKE_MANA.game });
    if (fee.repeat) {
      const again = await this.madeGame(userId);
      if (again) return this.gameView(again, b, true);
    }
    try {
      const row = await this.gamesSvc.makeHalfRhythm(userId, spellFrom('game', said), said, { confirmId: HALF_GAME_CONFIRM, price: HALF_MAKE_MANA.game });
      return this.gameView(row, b, false);
    } catch (e) {
      await fee.refund();
      throw e;
    }
  }

  protected paint(): ImageProvider | null {
    if (this.painter) return this.painter;
    const key = this.cfg?.LOOK_RUNWARE_KEY;
    if (!key) return null;
    this.painter = createPictureProvider(HALF_CRAFT_MODEL, { runwareKey: key }, 768);
    return this.painter;
  }

  /** HALF-S009: one item, painted and cut out (no background), kept as goods in Bluena; the shelf is POST goods/:id/fly */
  async craft(userId: string, b: HalfCraftMakeBody, origin: string): Promise<HalfCraftView> {
    const before = await this.madeCraft(userId);
    if (before) return { goodsId: before.id, title: before.title, url: before.artUrl, again: true };
    await this.onItsStep(userId, 'craft');
    const painter = this.paint();
    if (!painter || !this.cutModel) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'MAKER_OFF', 'いまは作れないみたい');
    const words = [b.said, b.animal].filter(Boolean).join('、');
    if (words && (await moderateText(words, this.modLlm)).flagged) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'MODERATION', 'その言葉は使えません');
    const what = halfCraftWhat(b.said, userId.charCodeAt(0));
    const animal = b.animal?.trim() || null;
    const fee = await this.ledger.charge(this.db, userId, 'jacketArt', undefined, { confirm: b.confirm, required: true, spell: null, price: HALF_MAKE_MANA.craft });
    if (fee.repeat) {
      const again = await this.madeCraft(userId);
      if (again) return { goodsId: again.id, title: again.title, url: again.artUrl, again: true };
    }
    try {
      costScope.tag({ kind: 'jacketArt', job: `half-craft:${userId}`, paid: true });
      const img = await painter.generate(halfCraftPrompt({ what, animal }), userId.charCodeAt(1));
      const cut = await this.cutModel.remove(img);
      const m = await this.media.storeImage(userId, 'image', 'image/png', cut.data, origin);
      const title = halfCraftTitle(what, animal);
      const [row] = await this.db.write.insert(goods).values({ userId, kind: HALF_CRAFT_GOODS_KIND, rootId: null, artUrl: m.url, title }).returning();
      await this.works?.tag('goods', row.id, goodsFacts(row, null));
      return { goodsId: row.id, title, url: m.url, again: false };
    } catch (e) {
      this.log.warn(`half craft of ${userId.slice(0, 8)}… failed: ${String(e)}`);
      await fee.refund();
      throw e instanceof Error && 'getStatus' in e ? e : apiError(HttpStatus.BAD_GATEWAY, 'MAKE_FAILED', 'うまく作れなかった');
    }
  }
}
